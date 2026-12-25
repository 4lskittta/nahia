import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { formatRelativeDate, ulaanbaatarToday } from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/EmptyState";
import { NewEventForm, DeleteEventButton } from "./EventAdmin";

const t = getDictionary();

// Admin manages events and sees RSVP counts (Ирнэ / Ирэхгүй).
export default async function AdminEventsPage() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const today = ulaanbaatarToday();

  const [{ data: events }, { data: rsvps }] = await Promise.all([
    supabase
      .from("events")
      .select("id, title, body, event_date")
      .order("event_date", { ascending: false })
      .limit(30),
    supabase.from("event_rsvps").select("event_id, status"),
  ]);

  const counts = new Map<string, { yes: number; no: number }>();
  for (const r of (rsvps ?? []) as { event_id: string; status: "yes" | "no" }[]) {
    const c = counts.get(r.event_id) ?? { yes: 0, no: 0 };
    c[r.status]++;
    counts.set(r.event_id, c);
  }

  const items = (events ?? []) as {
    id: string;
    title: string;
    body: string | null;
    event_date: string;
  }[];

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.events.title} backHref="/admin" />
      <main className="mx-auto w-full max-w-md space-y-5 p-4 pb-24">
        <NewEventForm />

        {items.length === 0 ? (
          <EmptyState icon="calendar" text={t.events.empty} />
        ) : (
          <ul className="space-y-2">
            {items.map((e) => {
              const c = counts.get(e.id) ?? { yes: 0, no: 0 };
              const isPast = e.event_date < today;
              return (
                <li
                  key={e.id}
                  className={[
                    "rounded-2xl border border-stone-200 bg-white p-4 shadow-sm",
                    isPast ? "opacity-70" : "",
                  ].join(" ")}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-semibold">{e.title}</h3>
                    <span className="shrink-0 text-xs font-semibold text-brand-600">
                      {formatRelativeDate(e.event_date)}
                    </span>
                  </div>
                  {e.body && (
                    <p className="mt-1 whitespace-pre-wrap text-sm text-stone-600">
                      {e.body}
                    </p>
                  )}
                  <div className="mt-2 flex items-center justify-between text-sm">
                    <span>
                      <span className="font-semibold text-emerald-600">
                        {c.yes} {t.events.goingCount}
                      </span>
                      <span className="ml-2 text-stone-500">
                        {c.no} {t.events.notGoingCount}
                      </span>
                    </span>
                    <DeleteEventButton id={e.id} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
