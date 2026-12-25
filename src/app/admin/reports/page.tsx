import Link from "next/link";
import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { formatDate, ulaanbaatarToday } from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/EmptyState";
import { ReportActions } from "./ReportActions";
import type { AttendanceStatus } from "@/types/models";

const t = getDictionary();

/** First day and exclusive end of a 'YYYY-MM' month, plus its neighbours. */
function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 1));
  const prev = new Date(Date.UTC(y, m - 2, 1));
  return {
    from: iso(start),
    toExclusive: iso(end),
    prev: iso(prev).slice(0, 7),
    next: iso(end).slice(0, 7),
  };
}

// The monthly attendance report — the thing the director hands upward, and the
// reason a kindergarten keeps paying after the free month. Built entirely from
// attendance_records, so no schema change was needed.
export default async function AttendanceReport({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { month: monthParam } = await searchParams; // Next 16: async.
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

  const today = ulaanbaatarToday();
  const thisMonth = today.slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(monthParam ?? "")
    ? (monthParam as string)
    : thisMonth;
  const { from, toExclusive, prev, next } = monthRange(month);

  const supabase = await createClient();
  // Admin RLS covers the whole kindergarten for all of these. Messages are
  // deliberately absent: messages_select is participant-only, so not even the
  // director can read a teacher↔parent conversation — by design.
  const [
    { data: classes },
    { data: children },
    { data: records },
    { data: activities },
    { data: announcements },
    { data: links },
  ] = await Promise.all([
      supabase.from("classes").select("id, name").order("name"),
      // No active filter here on purpose: a child who left in March still
      // belongs in March's report. They are dropped below if they have no
      // attendance in the period, so past leavers do not clutter later months.
      supabase
        .from("children")
        .select("id, full_name, class_id, active")
        .order("full_name"),
      supabase
        .from("attendance_records")
        .select("child_id, status")
        .gte("date", from)
        .lt("date", toExclusive),
      supabase
        .from("activities")
        .select("id, photo_paths, batch_id")
        .gte("created_at", from)
        .lt("created_at", toExclusive),
      supabase
        .from("announcements")
        .select("id")
        .gte("created_at", from)
        .lt("created_at", toExclusive),
      supabase.from("parent_child_links").select("child_id"),
    ]);

  const classList = (classes ?? []) as { id: string; name: string }[];
  const childList = (children ?? []) as {
    id: string;
    full_name: string;
    class_id: string;
    active: boolean;
  }[];
  const rows = (records ?? []) as {
    child_id: string;
    status: AttendanceStatus;
  }[];

  // child_id -> { present, absent }
  const tally = new Map<string, { present: number; absent: number }>();
  for (const r of rows) {
    const cur = tally.get(r.child_id) ?? { present: 0, absent: 0 };
    if (r.status === "present") cur.present++;
    else cur.absent++;
    tally.set(r.child_id, cur);
  }

  const sections = classList.map((cls) => {
    const kids = childList
      .filter((c) => c.class_id === cls.id && (c.active || tally.has(c.id)))
      .map((c) => {
        const { present, absent } = tally.get(c.id) ?? { present: 0, absent: 0 };
        const marked = present + absent;
        return {
          id: c.id,
          name: c.full_name,
          present,
          absent,
          marked,
          rate: marked > 0 ? Math.round((present / marked) * 100) : null,
        };
      });
    const present = kids.reduce((n, k) => n + k.present, 0);
    const absent = kids.reduce((n, k) => n + k.absent, 0);
    const marked = present + absent;
    return {
      cls,
      kids,
      total: {
        present,
        absent,
        marked,
        rate: marked > 0 ? Math.round((present / marked) * 100) : null,
      },
    };
  });

  const grandMarked = rows.length;

  // ---- Monthly summary: what the director actually shows upward ----
  const presentTotal = rows.filter((r) => r.status === "present").length;
  const attendanceRate =
    grandMarked > 0 ? Math.round((presentTotal / grandMarked) * 100) : null;

  // One teacher post fans out to a row per child, so count batches, not rows.
  const activityRows = (activities ?? []) as {
    id: string;
    photo_paths: string[] | null;
    batch_id: string;
  }[];
  const postCount = new Set(activityRows.map((a) => a.batch_id)).size;
  const photoCount = new Set(
    activityRows.flatMap((a) => a.photo_paths ?? []),
  ).size;
  const announcementCount = ((announcements ?? []) as { id: string }[]).length;

  const linkedChildIds = new Set(
    ((links ?? []) as { child_id: string }[]).map((l) => l.child_id),
  );
  const activeKids = childList.filter((c) => c.active);
  const joinedCount = activeKids.filter((c) => linkedChildIds.has(c.id)).length;

  // CSV mirrors what is on screen, one row per child.
  const csv = [
    [t.entities.class, t.report.child, t.report.present, t.report.absent, t.report.rate]
      .join(","),
    ...sections.flatMap((s) =>
      s.kids.map((k) =>
        [
          `"${s.cls.name}"`,
          `"${k.name}"`,
          k.present,
          k.absent,
          k.rate === null ? "" : `${k.rate}%`,
        ].join(","),
      ),
    ),
  ].join("\n");

  return (
    <div className="min-h-dvh">
      <AppHeader
        title={t.report.title}
        subtitle={month.replace("-", ".")}
        backHref="/admin"
      />
      <main className="mx-auto w-full max-w-md space-y-5 p-4 pb-24">
        <p className="no-print text-sm text-stone-600">{t.report.hint}</p>

        {/* Month navigation */}
        <div className="no-print flex items-center justify-between gap-2">
          <Link
            href={`/admin/reports?month=${prev}`}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-300 bg-white text-lg active:bg-stone-50"
          >
            ←
          </Link>
          <span className="font-semibold">{month.replace("-", ".")}</span>
          <Link
            href={`/admin/reports?month=${next}`}
            aria-disabled={next > thisMonth}
            className={[
              "flex h-11 w-11 items-center justify-center rounded-xl border border-stone-300 bg-white text-lg active:bg-stone-50",
              next > thisMonth ? "pointer-events-none opacity-40" : "",
            ].join(" ")}
          >
            →
          </Link>
        </div>

        {grandMarked === 0 ? (
          <EmptyState icon="list" text={t.report.empty} />
        ) : (
          <>
            {/* The month in five numbers — the renewal argument. */}
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-stone-500">
                {t.report.summary}
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <SummaryTile
                  value={attendanceRate === null ? "—" : `${attendanceRate}%`}
                  label={t.report.attendanceRate}
                />
                <SummaryTile
                  value={`${joinedCount}/${activeKids.length}`}
                  label={t.report.parentsJoined}
                />
                <SummaryTile value={postCount} label={t.report.activities} />
                <SummaryTile value={photoCount} label={t.report.photos} />
              </div>
              {announcementCount > 0 && (
                <SummaryTile
                  value={announcementCount}
                  label={t.report.announcements}
                />
              )}
              <p className="no-print text-xs text-stone-400">
                {t.report.privacyNote}
              </p>
            </section>

            <ReportActions csv={csv} filename={`irts-${month}.csv`} />

            {sections
              .filter((s) => s.kids.length > 0)
              .map((s) => (
                <section key={s.cls.id} className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-semibold">{s.cls.name}</h2>
                    <span className="text-sm text-stone-500">
                      {s.total.rate === null ? "—" : `${s.total.rate}%`}
                    </span>
                  </div>
                  <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
                    <table className="w-full text-sm">
                      <thead className="bg-stone-50 text-xs text-stone-500">
                        <tr>
                          <th className="p-2 text-left font-medium">
                            {t.report.child}
                          </th>
                          <th className="p-2 text-right font-medium">
                            {t.report.present}
                          </th>
                          <th className="p-2 text-right font-medium">
                            {t.report.absent}
                          </th>
                          <th className="p-2 text-right font-medium">%</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.kids.map((k) => (
                          <tr key={k.id} className="border-t border-stone-100">
                            <td className="p-2">{k.name}</td>
                            <td className="p-2 text-right text-emerald-700">
                              {k.present}
                            </td>
                            <td className="p-2 text-right text-red-600">
                              {k.absent}
                            </td>
                            <td className="p-2 text-right font-medium">
                              {k.rate === null ? "—" : `${k.rate}%`}
                            </td>
                          </tr>
                        ))}
                        <tr className="border-t-2 border-stone-200 bg-stone-50 font-semibold">
                          <td className="p-2">{t.report.total}</td>
                          <td className="p-2 text-right">{s.total.present}</td>
                          <td className="p-2 text-right">{s.total.absent}</td>
                          <td className="p-2 text-right">
                            {s.total.rate === null ? "—" : `${s.total.rate}%`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}

            <p className="text-center text-xs text-stone-400">
              {t.report.generatedOn}: {formatDate(today)}
            </p>
          </>
        )}
      </main>
    </div>
  );
}

function SummaryTile({
  value,
  label,
}: {
  value: string | number;
  label: string;
}) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white px-3 py-3 text-center shadow-sm">
      <div className="text-xl font-bold leading-none text-brand-600">
        {value}
      </div>
      <div className="mt-1 text-xs font-medium text-stone-500">{label}</div>
    </div>
  );
}
