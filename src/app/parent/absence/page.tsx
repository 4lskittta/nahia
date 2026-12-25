import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { ulaanbaatarToday } from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/EmptyState";
import { AbsenceForm } from "./AbsenceForm";
import { NoticeRow } from "./NoticeRow";
import type { AbsenceReason } from "@/types/models";

const t = getDictionary();

// Чөлөө: the parent tells the school BEFORE the day, instead of messaging the
// teacher on Facebook. Teachers see it on the room view and get a push.
export default async function AbsenceNoticePage() {
  const profile = await requireProfile();
  if (profile.role !== "parent") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const today = ulaanbaatarToday();
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000)
    .toISOString()
    .slice(0, 10);

  const [{ data: children }, { data: notices }] = await Promise.all([
    supabase
      .from("children")
      .select("id, full_name")
      .eq("active", true)
      .order("full_name"),
    // Only today onwards — past notices are history, and attendance tells that story.
    supabase
      .from("absence_notices")
      .select("id, child_id, date, reason, note, children(full_name)")
      .gte("date", today)
      .order("date"),
  ]);

  const kids = ((children ?? []) as { id: string; full_name: string }[]).map(
    (c) => ({ id: c.id, name: c.full_name }),
  );
  const noticeRows = (notices ?? []) as unknown as {
    id: string;
    child_id: string;
    date: string;
    reason: AbsenceReason;
    note: string | null;
    children: { full_name: string } | null;
  }[];

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.absence.title} backHref="/parent" />
      <main className="mx-auto w-full max-w-md space-y-6 p-4 pb-24">
        <p className="text-sm text-stone-600">{t.absence.hint}</p>

        {kids.length === 0 ? (
          <EmptyState icon="children" text={t.absence.noChildren} />
        ) : (
          <AbsenceForm kids={kids} today={today} tomorrow={tomorrow} />
        )}

        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-stone-500">
            {t.absence.upcoming}
          </h2>
          {noticeRows.length === 0 ? (
            <p className="text-sm text-stone-400">{t.absence.empty}</p>
          ) : (
            <ul className="space-y-2">
              {noticeRows.map((n) => (
                <NoticeRow
                  key={n.id}
                  id={n.id}
                  date={n.date}
                  reason={n.reason}
                  note={n.note}
                  childName={n.children?.full_name ?? ""}
                  showChildName={kids.length > 1}
                />
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
