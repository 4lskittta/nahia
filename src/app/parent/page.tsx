import Link from "next/link";
import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { formatRelativeDate, ulaanbaatarToday } from "@/lib/date";
import { CLASS_BUCKET, INCIDENT_BUCKET, thumbPath } from "@/lib/photos";
import { AppHeader } from "@/components/AppHeader";
import { PushManager } from "@/components/PushManager";
import { AnnouncementCard } from "@/components/AnnouncementCard";
import { EmptyState } from "@/components/EmptyState";
import { AlertList, type Alert } from "./AlertList";
import { TimelineCard, type TimelineItem } from "./TimelineCard";
import type { ActivityType } from "@/types/models";

const t = getDictionary();

// Parent home = their child's day, Brightwheel-style: alerts on top, then a
// chronological timeline of everything their child(ren)'s teachers logged.
export default async function ParentDashboard() {
  const profile = await requireProfile();
  if (profile.role !== "parent") redirect(roleHome(profile.role));

  const supabase = await createClient();

  const today = ulaanbaatarToday();
  const monthAgo = new Date(Date.now() - 30 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const [
    { data: children },
    { data: notifs },
    { data: unreadCount },
    { data: activities },
    { data: receipts },
    { data: announcements },
    { data: attendance },
  ] = await Promise.all([
    supabase.from("children").select("id, full_name, birthday, classes(name)").order("full_name"),
    supabase
      .from("notifications")
      .select("id, type, event_date, children(full_name)")
      .is("read_at", null)
      .order("created_at", { ascending: false }),
    supabase.rpc("count_unread_messages"),
    supabase
      .from("activities")
      .select("id, type, note, photo_paths, template_label, created_at, children(full_name)")
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("read_receipts")
      .select("target_id, target_type")
      .in("target_type", ["incident", "announcement"]),
    supabase
      .from("announcements")
      .select("id, title, body, created_at")
      .order("created_at", { ascending: false })
      .limit(5),
    // Last 30 days of this parent's children's attendance (hero card stats).
    supabase
      .from("attendance_records")
      .select("child_id, date, status")
      .gte("date", monthAgo),
  ]);
  const unread = Number(unreadCount ?? 0);

  const kids = (children ?? []) as unknown as {
    id: string;
    full_name: string;
    birthday: string | null;
    classes: { name: string } | null;
  }[];
  const birthdayKids = kids.filter((k) => k.birthday?.slice(5) === today.slice(5));

  // Per child: today's status + last-30-days present rate.
  const attRows = (attendance ?? []) as {
    child_id: string;
    date: string;
    status: "present" | "absent";
  }[];
  function childStats(childId: string) {
    const mine = attRows.filter((r) => r.child_id === childId);
    const todayStatus = mine.find((r) => r.date === today)?.status ?? null;
    const present = mine.filter((r) => r.status === "present").length;
    const rate = mine.length > 0 ? Math.round((present / mine.length) * 100) : null;
    return { todayStatus, rate };
  }

  const alerts: Alert[] = ((notifs ?? []) as unknown as {
    id: string;
    type: "attendance_absent" | "incident";
    event_date: string;
    children: { full_name: string } | null;
  }[]).map((n) => ({
    id: n.id,
    type: n.type,
    date: n.event_date,
    childName: n.children?.full_name ?? "",
  }));

  const receiptRows = (receipts ?? []) as {
    target_id: string;
    target_type: string;
  }[];
  const seenSet = new Set(
    receiptRows.filter((r) => r.target_type === "incident").map((r) => r.target_id),
  );
  const seenAnnouncements = new Set(
    receiptRows
      .filter((r) => r.target_type === "announcement")
      .map((r) => r.target_id),
  );

  const announcementItems = ((announcements ?? []) as {
    id: string;
    title: string;
    body: string | null;
    created_at: string;
  }[]).map((a) => ({
    id: a.id,
    title: a.title,
    body: a.body,
    date: a.created_at.slice(0, 10),
    seen: seenAnnouncements.has(a.id),
  }));

  // Sign photo URLs (dedupe shared class photos across siblings' rows).
  const rows = (activities ?? []) as unknown as {
    id: string;
    type: ActivityType;
    note: string | null;
    photo_paths: string[];
    template_label: string | null;
    created_at: string;
    children: { full_name: string } | null;
  }[];

  const urlCache = new Map<string, string | null>();
  async function sign(type: ActivityType, path: string) {
    if (urlCache.has(path)) return urlCache.get(path)!;
    const bucket = type === "incident" ? INCIDENT_BUCKET : CLASS_BUCKET;
    const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
    const url = data?.signedUrl ?? null;
    urlCache.set(path, url);
    return url;
  }

  // Timeline shows tiny thumbs; the full image is fetched only when tapped.
  // Older photos without a thumb fall back to the full image.
  async function signPair(type: ActivityType, path: string) {
    const [full, thumb] = await Promise.all([
      sign(type, path),
      sign(type, thumbPath(path)),
    ]);
    if (!full) return null;
    return { thumb: thumb ?? full, full };
  }

  const items: (TimelineItem & { date: string })[] = await Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      type: r.type,
      childName: r.children?.full_name ?? "",
      showChildName: kids.length > 1,
      date: r.created_at.slice(0, 10),
      time: r.created_at.slice(11, 16),
      templateLabel: r.template_label,
      note: r.note,
      photos: (
        await Promise.all((r.photo_paths ?? []).map((p) => signPair(r.type, p)))
      ).filter((u): u is { thumb: string; full: string } => u !== null),
      seen: seenSet.has(r.id),
    })),
  );

  // Group by calendar day for date headers.
  const byDate = new Map<string, TimelineItem[]>();
  for (const item of items) {
    const list = byDate.get(item.date) ?? [];
    list.push(item);
    byDate.set(item.date, list);
  }

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.parent.dashboard} subtitle={profile.full_name} />
      <main className="mx-auto w-full max-w-md space-y-6 p-4 pb-24">
        <PushManager
          profileId={profile.id}
          kindergartenId={profile.kindergarten_id}
        />
        <AlertList alerts={alerts} />

        {/* Child hero card(s): who this app is about, front and center */}
        <section className="space-y-3">
          {kids.map((child) => {
            const stats = childStats(child.id);
            return (
              <Link
                key={child.id}
                href={`/parent/child/${child.id}`}
                className="block rounded-3xl bg-gradient-to-br from-brand-400 to-brand-600 p-5 text-white shadow-lg shadow-brand-500/30"
              >
                <div className="flex items-center gap-4">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/25 text-2xl font-bold ring-2 ring-white/60">
                    {child.full_name.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-lg font-bold">
                      {child.full_name}
                    </div>
                    <div className="text-sm text-white/85">
                      {child.classes?.name ?? ""}
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={[
                        "rounded-full px-3 py-1 text-sm font-bold",
                        stats.todayStatus === "present"
                          ? "bg-emerald-400/90 text-emerald-950"
                          : stats.todayStatus === "absent"
                            ? "bg-red-500 text-white"
                            : "bg-white/25 text-white",
                      ].join(" ")}
                    >
                      {stats.todayStatus === "present"
                        ? `✓ ${t.attendance.present}`
                        : stats.todayStatus === "absent"
                          ? t.attendance.absent
                          : t.attendance.unmarked}
                    </span>
                    {stats.rate !== null && (
                      <div className="mt-1.5 text-xs text-white/85">
                        {t.parent.monthRate}: {stats.rate}%
                      </div>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </section>

        {/* Чөлөө: the one thing a parent needs to TELL the school, not just read.
            Full width and above the fold so it beats opening Messenger. */}
        <Link
          href="/parent/absence"
          className="flex items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white p-3.5 font-semibold text-stone-700 shadow-sm active:bg-stone-50"
        >
          🚫 {t.absence.title}
        </Link>

        {/* Birthdays */}
        {birthdayKids.map((k) => (
          <div
            key={k.id}
            className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-center text-sm font-semibold text-amber-800"
          >
            {t.childInfo.birthdayToday.replace("{name}", k.full_name)}
          </div>
        ))}

        {/* Quick access */}
        <div className="grid grid-cols-3 gap-2">
          <QuickLink href="/events" emoji="📅" label={t.events.title} />
          <QuickLink href="/menu" emoji="🍲" label={t.menu.title} />
          <QuickLink href="/parent/gallery" emoji="🖼️" label={t.gallery.title} />
        </div>

        {/* Announcements */}
        {announcementItems.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-stone-500">
              {t.announcement.title}
            </h2>
            {announcementItems.map((a) => (
              <AnnouncementCard key={a.id} item={a} />
            ))}
          </section>
        )}

        {/* Unread messages shortcut (badge lives here; the tab bar has no data) */}
        {unread > 0 && (
          <Link
            href="/parent/messages"
            className="flex items-center justify-center gap-2 rounded-2xl border border-brand-200 bg-white p-3 font-semibold text-brand-600 shadow-sm"
          >
            💬 {t.message.title}
            <span className="rounded-full bg-brand-500 px-2 py-0.5 text-xs font-bold text-white">
              {unread}
            </span>
          </Link>
        )}

        {/* Timeline */}
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-stone-500">
            {t.activity.timeline}
          </h2>
          {byDate.size === 0 ? (
            <EmptyState emoji="🧸" text={t.activity.timelineEmpty} />
          ) : (
            [...byDate.entries()].map(([date, dayItems]) => (
              <div key={date} className="space-y-2">
                <h3 className="text-xs font-semibold text-stone-400">
                  {formatRelativeDate(date)}
                </h3>
                {dayItems.map((item) => (
                  <TimelineCard key={item.id} item={item} />
                ))}
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  );
}

function QuickLink({
  href,
  emoji,
  label,
}: {
  href: string;
  emoji: string;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col items-center gap-1 rounded-2xl border border-stone-200 bg-white px-2 py-3 shadow-sm"
    >
      <span className="text-2xl leading-none">{emoji}</span>
      <span className="truncate text-xs font-medium text-stone-600">{label}</span>
    </Link>
  );
}
