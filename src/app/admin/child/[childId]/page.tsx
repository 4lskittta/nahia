import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import {
  formatRelativeDate,
  formatDate,
  ulaanbaatarDaysAgo,
  ulaanbaatarToday,
} from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import { Avatar } from "@/components/Avatar";
import type { AbsenceReason, AttendanceStatus } from "@/types/models";

const t = getDictionary();

// The director could read a child's records in the database but had nowhere to
// see them: the admin list showed a name and a class, and nothing else.
export default async function AdminChildDetail({
  params,
}: {
  params: Promise<{ childId: string }>;
}) {
  const { childId } = await params; // Next 16: params is async.
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const today = ulaanbaatarToday();
  const monthAgo = ulaanbaatarDaysAgo(30);

  const [{ data: child }, { data: attendance }, { data: notices }, { data: links }, { data: acts }] =
    await Promise.all([
      supabase
        .from("children")
        .select(
          "id, full_name, photo_consent, active, birthday, allergies, medical_notes, emergency_phone, classes(name)",
        )
        .eq("id", childId)
        .maybeSingle(),
      supabase
        .from("attendance_records")
        .select("date, status")
        .eq("child_id", childId)
        .gte("date", monthAgo)
        .order("date", { ascending: false }),
      supabase
        .from("absence_notices")
        .select("id, date, reason, note")
        .eq("child_id", childId)
        .gte("date", monthAgo)
        .order("date", { ascending: false }),
      supabase
        .from("parent_child_links")
        .select("id, parent:profiles!parent_child_links_parent_id_fkey(full_name, phone)")
        .eq("child_id", childId),
      supabase
        .from("activities")
        .select("id")
        .eq("child_id", childId)
        .gte("created_at", monthAgo),
    ]);

  if (!child) redirect("/admin");
  const kid = child as unknown as {
    id: string;
    full_name: string;
    photo_consent: boolean;
    active: boolean;
    birthday: string | null;
    allergies: string | null;
    medical_notes: string | null;
    emergency_phone: string | null;
    classes: { name: string } | null;
  };

  const att = (attendance ?? []) as { date: string; status: AttendanceStatus }[];
  const present = att.filter((a) => a.status === "present").length;
  const rate = att.length > 0 ? Math.round((present / att.length) * 100) : null;

  const noticeRows = (notices ?? []) as {
    id: string;
    date: string;
    reason: AbsenceReason;
    note: string | null;
  }[];
  const parents = ((links ?? []) as unknown as {
    id: string;
    parent: { full_name: string; phone: string | null } | null;
  }[]).map((l) => l.parent);

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.admin.childDetail} backHref="/admin" />
      <main className="mx-auto w-full max-w-md space-y-6 p-4 pb-24">
        {/* Who */}
        <div className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4">
          <Avatar name={kid.full_name} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-bold">{kid.full_name}</div>
            <div className="text-sm text-stone-500">
              {kid.classes?.name ?? "—"}
              {kid.birthday && ` · ${formatDate(kid.birthday)}`}
            </div>
          </div>
          {!kid.active && (
            <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-600">
              {t.admin.archivedBadge}
            </span>
          )}
        </div>

        {/* Safety info the teachers rely on */}
        <Section title={t.childInfo.title}>
          <Row label={t.childInfo.allergies} value={kid.allergies} warn />
          <Row label={t.childInfo.medicalNotes} value={kid.medical_notes} />
          <Row label={t.childInfo.emergencyPhone} value={kid.emergency_phone} />
          <Row
            label={t.admin.photoConsent}
            value={kid.photo_consent ? "✓" : "✗"}
          />
        </Section>

        {/* Attendance */}
        <Section title={t.admin.last30}>
          {att.length === 0 ? (
            <Empty text={t.attendance.noRecords} />
          ) : (
            <>
              <div className="flex items-baseline justify-between rounded-xl bg-stone-50 px-3 py-2">
                <span className="text-sm text-stone-600">
                  {present}/{att.length} {t.attendance.present.toLowerCase()}
                </span>
                <span className="font-bold text-brand-600">{rate}%</span>
              </div>
              <ul className="space-y-1">
                {att.slice(0, 10).map((a) => (
                  <li
                    key={a.date}
                    className="flex items-center justify-between rounded-lg px-3 py-1.5 text-sm"
                  >
                    <span className="text-stone-600">
                      {formatRelativeDate(a.date)}
                    </span>
                    <span
                      className={
                        a.status === "present"
                          ? "font-medium text-emerald-600"
                          : "font-medium text-red-600"
                      }
                    >
                      {a.status === "present"
                        ? t.attendance.present
                        : t.attendance.absent}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Section>

        {/* Чөлөө — the director could read these but had nowhere to see them */}
        <Section title={t.admin.absenceSection}>
          {noticeRows.length === 0 ? (
            <Empty text={t.admin.absenceEmpty} />
          ) : (
            <ul className="space-y-2">
              {noticeRows.map((n) => (
                <li
                  key={n.id}
                  className="rounded-xl border border-stone-200 bg-white px-3 py-2"
                >
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-semibold">
                      {formatRelativeDate(n.date)}
                      {n.date >= today && (
                        <span className="ml-2 text-xs font-normal text-brand-600">
                          ●
                        </span>
                      )}
                    </span>
                    <span className="text-sm text-stone-600">
                      {t.absence.reasons[n.reason]}
                    </span>
                  </div>
                  {n.note && (
                    <div className="text-xs text-stone-500">{n.note}</div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>

        {/* Parents */}
        <Section title={t.admin.linkedParents}>
          {parents.length === 0 ? (
            <Empty text={t.admin.noLinkedParents} />
          ) : (
            <ul className="space-y-1">
              {parents.map((p, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-2 text-sm"
                >
                  <span>{p?.full_name ?? "—"}</span>
                  {p?.phone && (
                    <span className="text-stone-500">{p.phone}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>

        <p className="text-center text-xs text-stone-400">
          {t.admin.recentActivity}: {(acts ?? []).length} {t.admin.activityCount}
        </p>
      </main>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold text-stone-500">{title}</h2>
      {children}
    </section>
  );
}

function Row({
  label,
  value,
  warn,
}: {
  label: string;
  value: string | null;
  warn?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg px-3 py-1.5 text-sm">
      <span className="shrink-0 text-stone-500">{label}</span>
      <span
        className={[
          "text-right",
          value && warn ? "font-semibold text-amber-700" : "text-stone-800",
          value ? "" : "text-stone-400",
        ].join(" ")}
      >
        {value || t.admin.noInfo}
      </span>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="px-3 py-2 text-sm text-stone-400">{text}</p>;
}
