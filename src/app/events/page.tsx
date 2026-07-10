import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { ulaanbaatarToday } from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/EmptyState";
import { EventCard, type EventItem } from "./EventCard";

const t = getDictionary();

// Shared events view (teachers + parents; admins manage at /admin/events).
export default async function EventsPage() {
  const profile = await requireProfile();
  if (profile.role === "admin") redirect("/admin/events");

  const supabase = await createClient();
  const today = ulaanbaatarToday();

  const [{ data: events }, { data: rsvps }] = await Promise.all([
    supabase
      .from("events")
      .select("id, title, body, event_date")
      .order("event_date")
      .gte("event_date", new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10)),
    supabase.from("event_rsvps").select("event_id, status").eq("profile_id", profile.id),
  ]);

  const myStatus = new Map(
    ((rsvps ?? []) as { event_id: string; status: "yes" | "no" }[]).map((r) => [
      r.event_id,
      r.status,
    ]),
  );

  const items: EventItem[] = ((events ?? []) as {
    id: string;
    title: string;
    body: string | null;
    event_date: string;
  }[]).map((e) => ({
    id: e.id,
    title: e.title,
    body: e.body,
    date: e.event_date,
    myStatus: myStatus.get(e.id) ?? null,
    isPast: e.event_date < today,
  }));

  const upcoming = items.filter((e) => !e.isPast);
  const past = items.filter((e) => e.isPast).reverse();

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.events.title} backHref={roleHome(profile.role)} />
      <main className="mx-auto w-full max-w-md space-y-6 p-4 pb-24">
        {items.length === 0 ? (
          <EmptyState emoji="📅" text={t.events.empty} />
        ) : (
          <>
            {upcoming.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-sm font-semibold text-stone-500">
                  {t.events.upcoming}
                </h2>
                {upcoming.map((e) => (
                  <EventCard key={e.id} item={e} />
                ))}
              </section>
            )}
            {past.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-sm font-semibold text-stone-500">
                  {t.events.past}
                </h2>
                {past.map((e) => (
                  <EventCard key={e.id} item={e} />
                ))}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
