import Link from "next/link";
import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { ulaanbaatarToday, toUlaanbaatar } from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import { PushManager } from "@/components/PushManager";
import { AnnouncementCard } from "@/components/AnnouncementCard";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/EmptyState";
import { RoomChildCard } from "./RoomChildCard";
import { Toast } from "@/components/Toast";
import type { AbsenceReason, AttendanceStatus } from "@/types/models";
import { Icon } from "@/components/Icon";

const t = getDictionary();

// Brightwheel-style "room view": the teacher's classes with every child's face
// and today's attendance status, plus the three actions that matter.
export default async function TeacherRoom({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const { saved } = await searchParams; // Next 16: searchParams is async.
  const profile = await requireProfile();
  if (profile.role !== "teacher") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const today = ulaanbaatarToday();

  const [
    { data },
    { data: unreadCount },
    { data: attendance },
    { data: announcements },
    { data: annReceipts },
    { data: notices },
  ] = await Promise.all([
    supabase
      .from("teacher_class_assignments")
      .select(
        "classes(id, name, children(id, full_name, allergies, birthday, active))",
      ),
    supabase.rpc("count_unread_messages"),
    supabase
      .from("attendance_records")
      .select("child_id, status")
      .eq("date", today),
    supabase
      .from("announcements")
      .select("id, title, body, created_at")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("read_receipts")
      .select("target_id")
      .eq("target_type", "announcement")
      .eq("profile_id", profile.id),
    // Чөлөө filed by parents for today — RLS already limits this to the
    // teacher's own children.
    supabase
      .from("absence_notices")
      .select("child_id, reason, note")
      .eq("date", today),
  ]);
  const unread = Number(unreadCount ?? 0);

  const seenAnn = new Set(
    ((annReceipts ?? []) as { target_id: string }[]).map((r) => r.target_id),
  );
  // Teachers only see announcements they haven't acknowledged yet.
  const unreadAnnouncements = ((announcements ?? []) as {
    id: string;
    title: string;
    body: string | null;
    created_at: string;
  }[])
    .filter((a) => !seenAnn.has(a.id))
    .map((a) => ({
      id: a.id,
      title: a.title,
      body: a.body,
      date: toUlaanbaatar(a.created_at).date,
      seen: false,
    }));

  const attendanceByChild = new Map(
    ((attendance ?? []) as { child_id: string; status: AttendanceStatus }[]).map(
      (r) => [r.child_id, r.status],
    ),
  );

  const noticeByChild = new Map(
    ((notices ?? []) as { child_id: string; reason: AbsenceReason; note: string | null }[]).map(
      (n) => [n.child_id, n],
    ),
  );

  const classes = ((data ?? []) as unknown as {
    classes: {
      id: string;
      name: string;
      children: {
        id: string;
        full_name: string;
        allergies: string | null;
        birthday: string | null;
        active: boolean;
      }[];
    } | null;
  }[])
    .map((a) => a.classes)
    .filter((c): c is NonNullable<typeof c> => c !== null)
    // Archived children have left the kindergarten — they are not in the room.
    .map((c) => ({ ...c, children: c.children.filter((k) => k.active) }));

  // Today at a glance, across all of this teacher's children.
  const allKids = classes.flatMap((c) => c.children);
  const presentCount = allKids.filter(
    (k) => attendanceByChild.get(k.id) === "present",
  ).length;
  const absentCount = allKids.filter(
    (k) => attendanceByChild.get(k.id) === "absent",
  ).length;
  const unmarkedCount = allKids.length - presentCount - absentCount;

  // Birthday banner: children whose birthday (month-day) is today in UB.
  const todayMD = today.slice(5);
  const birthdayKids = allKids.filter((k) => k.birthday?.slice(5) === todayMD);

  return (
    // pb-40: last child cards must scroll clear of both the FAB and the tab bar.
    <div className="min-h-dvh pb-40">
      <AppHeader title={t.teacher.dashboard} subtitle={profile.full_name} />
      {saved && <Toast text={t.activity.saved} />}
      <main className="mx-auto w-full max-w-md space-y-5 p-4">
        <PushManager
          profileId={profile.id}
          kindergartenId={profile.kindergarten_id}
        />
        {/* Unread announcements from the director */}
        {unreadAnnouncements.length > 0 && (
          <section className="space-y-2">
            {unreadAnnouncements.map((a) => (
              <AnnouncementCard key={a.id} item={a} />
            ))}
          </section>
        )}

        {/* Birthdays */}
        {birthdayKids.map((k) => (
          <div
            key={k.id}
            className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-center text-sm font-semibold text-amber-800"
          >
            <Icon name="cake" /> {t.childInfo.birthdayToday.replace("{name}", k.full_name)}
          </div>
        ))}

        {/* Чөлөө: parents told us before the day started */}
        {noticeByChild.size > 0 && (
          <div className="rounded-2xl border border-stone-300 bg-stone-50 p-3">
            <div className="text-xs font-semibold text-stone-500">
              {t.absence.short} · {t.common.today}
            </div>
            <ul className="mt-1 space-y-0.5">
              {allKids
                .filter((k) => noticeByChild.has(k.id))
                .map((k) => {
                  const n = noticeByChild.get(k.id)!;
                  return (
                    <li key={k.id} className="text-sm text-stone-700">
                      <span className="font-medium">{k.full_name}</span> —{" "}
                      {t.absence.reasons[n.reason]}
                      {n.note && (
                        <span className="text-stone-500"> ({n.note})</span>
                      )}
                    </li>
                  );
                })}
            </ul>
          </div>
        )}

        {/* Today at a glance */}
        {allKids.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            <StatChip
              value={presentCount}
              label={t.attendance.present}
              className="bg-emerald-50 text-emerald-700"
            />
            <StatChip
              value={absentCount}
              label={t.attendance.absent}
              className="bg-red-50 text-red-700"
            />
            <StatChip
              value={unmarkedCount}
              label={t.attendance.unmarked}
              className="bg-stone-100 text-stone-600"
            />
          </div>
        )}

        {/* Actions */}
        <div className="grid grid-cols-2 gap-3">
          <Link href="/teacher/attendance" className="block">
            <Button className="w-full" size="lg" variant="secondary">
              {t.attendance.title}
            </Button>
          </Link>
          <Link href="/teacher/messages" className="block">
            <Button className="w-full" size="lg" variant="secondary">
              {t.message.title}
              {unread > 0 && (
                <span className="rounded-full bg-brand-500 px-2 py-0.5 text-xs font-bold text-white">
                  {unread}
                </span>
              )}
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Link
            href="/events"
            className="flex items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white py-2.5 text-sm font-medium text-stone-600 shadow-sm"
          >
            <Icon name="calendar" /> {t.events.title}
          </Link>
          <Link
            href="/menu"
            className="flex items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white py-2.5 text-sm font-medium text-stone-600 shadow-sm"
          >
            <Icon name="meal" /> {t.menu.title}
          </Link>
        </div>

        <p className="text-center text-xs text-stone-400">
          {t.attendance.tapHint}
        </p>

        {/* Room: children with today's attendance dot */}
        {classes.length === 0 ? (
          <EmptyState icon="class" text={t.teacher.noClasses} />
        ) : (
          classes.map((cls) => (
            <section key={cls.id} className="space-y-2">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-semibold text-stone-500">
                  {cls.name}
                </h2>
                <span className="text-xs text-stone-400">
                  {
                    cls.children.filter(
                      (k) => attendanceByChild.get(k.id) === "present",
                    ).length
                  }
                  /{cls.children.length} {t.attendance.present.toLowerCase()}
                </span>
              </div>
              <ul className="grid grid-cols-2 gap-2">
                {cls.children.map((child) => (
                  <li key={child.id}>
                    <RoomChildCard
                      childId={child.id}
                      classId={cls.id}
                      name={child.full_name}
                      allergies={child.allergies}
                      date={today}
                      initialStatus={attendanceByChild.get(child.id) ?? null}
                      absenceReason={noticeByChild.get(child.id)?.reason ?? null}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </main>

      {/* THE button — one gesture for everything a teacher logs (FAB above the tab bar) */}
      <Link
        href="/teacher/log"
        className="fixed bottom-20 right-4 z-30 flex h-14 items-center gap-2 rounded-full bg-brand-500 px-5 text-lg font-semibold text-white shadow-lg shadow-brand-500/30 active:bg-brand-600"
      >
        <span className="text-2xl leading-none">+</span>
        {t.activity.log}
      </Link>
    </div>
  );
}

function StatChip({
  value,
  label,
  className,
}: {
  value: number;
  label: string;
  className: string;
}) {
  return (
    <div className={`rounded-2xl px-3 py-2.5 text-center ${className}`}>
      <div className="text-xl font-bold leading-none">{value}</div>
      <div className="mt-1 text-xs font-medium">{label}</div>
    </div>
  );
}
