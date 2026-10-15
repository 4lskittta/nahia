import Link from "next/link";
import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { formatRelativeDate, ulaanbaatarToday } from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import { AddClassForm, AddChildForm, InvitePanel } from "./AdminForms";
import { BulkAddChildren } from "./BulkAddChildren";
import { ClassRow, ChildRow, InviteRow, type LinkedParent } from "./ManageRows";
import { TipsToggle } from "./TipsToggle";
import { TipQrForm } from "./TipQrForm";
import { TIP_QR_BUCKET } from "@/lib/photos";
import type { AbsenceReason } from "@/types/models";

const t = getDictionary();

export default async function AdminDashboard() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const today = ulaanbaatarToday();

  // Admin RLS lets these read everything within the admin's kindergarten.
  const [
    { data: classes },
    { data: children },
    { data: invites },
    { data: links },
    { data: profiles },
    { data: attendance },
    { data: upcomingNotices },
    { data: kg },
  ] = await Promise.all([
    supabase.from("classes").select("id, name").order("name"),
    supabase
      .from("children")
      .select("id, full_name, class_id, photo_consent, active, classes(name)")
      .order("full_name"),
    supabase
      .from("invites")
      .select("id, code, role, used_at")
      .eq("auto", false)
      .order("created_at", { ascending: false }),
    supabase
      .from("parent_child_links")
      .select(
        "id, child_id, parent:profiles!parent_child_links_parent_id_fkey(full_name)",
      ),
    supabase.from("profiles").select("role"),
    supabase
      .from("attendance_records")
      .select("child_id, status")
      .eq("date", today),
    // Чөлөө filed by parents, today onwards. The director has always been able
    // to read these; until now there was nowhere to see them.
    supabase
      .from("absence_notices")
      .select("id, date, reason, note, children(full_name, classes(name))")
      .gte("date", today)
      .order("date"),
    supabase
      .from("kindergartens")
      .select("tips_enabled, tip_qr_path, tip_note")
      .eq("id", profile.kindergarten_id)
      .maybeSingle(),
  ]);

  const kgRow = kg as {
    tips_enabled: boolean;
    tip_qr_path: string | null;
    tip_note: string | null;
  } | null;
  let tipQrUrl: string | null = null;
  if (kgRow?.tip_qr_path) {
    const { data } = await supabase.storage
      .from(TIP_QR_BUCKET)
      .createSignedUrl(kgRow.tip_qr_path, 3600);
    tipQrUrl = data?.signedUrl ?? null;
  }

  const roleCounts = { teacher: 0, parent: 0 };
  for (const p of (profiles ?? []) as { role: string }[]) {
    if (p.role === "teacher") roleCounts.teacher++;
    if (p.role === "parent") roleCounts.parent++;
  }
  const attendanceByChild = new Map(
    ((attendance ?? []) as { child_id: string; status: string }[]).map((r) => [
      r.child_id,
      r.status,
    ]),
  );

  const noticeList = (upcomingNotices ?? []) as unknown as {
    id: string;
    date: string;
    reason: AbsenceReason;
    note: string | null;
    children: { full_name: string; classes: { name: string } | null } | null;
  }[];

  const classList = (classes ?? []) as { id: string; name: string }[];
  const allChildren = (children ?? []) as unknown as {
    id: string;
    full_name: string;
    class_id: string;
    photo_consent: boolean;
    active: boolean;
    classes: { name: string } | null;
  }[];
  // Day-to-day numbers and lists are about children who are actually here.
  const childList = allChildren.filter((c) => c.active);
  const archivedList = allChildren.filter((c) => !c.active);
  const inviteList = (invites ?? []) as {
    id: string;
    code: string;
    role: "teacher" | "parent";
    used_at: string | null;
  }[];

  // Linked parents per child (for the child edit sheet).
  const parentsByChild = new Map<string, LinkedParent[]>();
  for (const link of (links ?? []) as unknown as {
    id: string;
    child_id: string;
    parent: { full_name: string } | null;
  }[]) {
    const list = parentsByChild.get(link.child_id) ?? [];
    list.push({ linkId: link.id, name: link.parent?.full_name ?? "" });
    parentsByChild.set(link.child_id, list);
  }

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.admin.dashboard} subtitle={profile.full_name} />
      <main className="mx-auto w-full max-w-md space-y-8 p-4 pb-24">
        {/* At a glance */}
        <div className="grid grid-cols-3 gap-2">
          <StatTile value={childList.length} label={t.admin.children} />
          <StatTile value={roleCounts.teacher} label={t.admin.teachers} />
          <StatTile value={roleCounts.parent} label={t.entities.parent} />
        </div>

        {/* Parent activation. Нахиа is worth nothing to a family that never
            joined, so this is the number to chase in week one. */}
        {childList.length > 0 && (
          <Section title={t.admin.parentActivation}>
            {(() => {
              const joined = childList.filter(
                (c) => (parentsByChild.get(c.id) ?? []).length > 0,
              ).length;
              const pct = Math.round((joined / childList.length) * 100);
              return (
                <div className="space-y-3">
                  <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
                    <div className="flex items-baseline justify-between">
                      <span className="font-medium">
                        {joined}/{childList.length} {t.admin.joined}
                      </span>
                      <span className="text-sm font-semibold text-stone-500">
                        {pct}%
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {joined === childList.length ? (
                    <p className="text-sm font-medium text-emerald-700">
                      {t.admin.allJoined}
                    </p>
                  ) : (
                    <>
                      {/* Per class, so the director knows who to chase. */}
                      <ul className="space-y-1">
                        {classList.map((cls) => {
                          const kids = childList.filter(
                            (c) => c.class_id === cls.id,
                          );
                          if (kids.length === 0) return null;
                          const n = kids.filter(
                            (c) => (parentsByChild.get(c.id) ?? []).length > 0,
                          ).length;
                          return (
                            <li
                              key={cls.id}
                              className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-2 text-sm"
                            >
                              <span>{cls.name}</span>
                              <span
                                className={
                                  n === kids.length
                                    ? "text-emerald-600"
                                    : "font-semibold text-amber-700"
                                }
                              >
                                {n}/{kids.length}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                      <p className="text-xs text-stone-500">
                        {t.admin.parentActivationHint}
                      </p>
                      <Link
                        href="/admin/codes"
                        className="block rounded-xl border border-brand-200 bg-white p-3 text-center font-semibold text-brand-600 shadow-sm"
                      >
                        🔑 {t.admin.codesTable} →
                      </Link>
                    </>
                  )}
                </div>
              );
            })()}
          </Section>
        )}

        {/* Чөлөө the parents have filed */}
        {noticeList.length > 0 && (
          <Section title={t.admin.absenceSection}>
            <ul className="space-y-2">
              {noticeList.map((n) => (
                <li
                  key={n.id}
                  className="rounded-xl border border-stone-200 bg-white px-4 py-2.5"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate font-medium">
                      {n.children?.full_name ?? ""}
                    </span>
                    <span className="shrink-0 text-sm text-stone-500">
                      {formatRelativeDate(n.date)}
                    </span>
                  </div>
                  <div className="text-sm text-stone-600">
                    {n.children?.classes?.name ?? ""} · {t.absence.reasons[n.reason]}
                    {n.note && (
                      <span className="text-stone-500"> ({n.note})</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* Today's attendance per class — the director's morning number */}
        <Section title={t.admin.todayAttendance}>
          {classList.length === 0 ? (
            <Empty text={t.admin.noAttendanceToday} />
          ) : (
            <ul className="space-y-2">
              {classList.map((cls) => {
                const kidsInClass = childList.filter(
                  (c) => c.class_id === cls.id,
                );
                const present = kidsInClass.filter(
                  (c) => attendanceByChild.get(c.id) === "present",
                ).length;
                const absent = kidsInClass.filter(
                  (c) => attendanceByChild.get(c.id) === "absent",
                ).length;
                const pct =
                  kidsInClass.length > 0
                    ? Math.round((present / kidsInClass.length) * 100)
                    : 0;
                return (
                  <li
                    key={cls.id}
                    className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm"
                  >
                    <div className="flex items-baseline justify-between">
                      <span className="font-medium">{cls.name}</span>
                      <span className="text-sm text-stone-500">
                        <span className="font-semibold text-emerald-600">
                          {present}
                        </span>
                        /{kidsInClass.length}
                        {absent > 0 && (
                          <span className="ml-2 font-semibold text-red-600">
                            {absent} {t.attendance.absent.toLowerCase()}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Link
          href="/admin/announcements"
          className="block rounded-2xl bg-brand-500 p-4 text-center text-lg font-semibold text-white shadow-sm shadow-brand-500/30"
        >
          📣 {t.announcement.title} →
        </Link>

        <div className="grid grid-cols-2 gap-2">
          <Link
            href="/admin/events"
            className="flex items-center justify-center gap-2 rounded-2xl border border-brand-200 bg-white py-3 text-sm font-semibold text-brand-600 shadow-sm"
          >
            📅 {t.events.title}
          </Link>
          <Link
            href="/admin/menu"
            className="flex items-center justify-center gap-2 rounded-2xl border border-brand-200 bg-white py-3 text-sm font-semibold text-brand-600 shadow-sm"
          >
            🍲 {t.menu.title}
          </Link>
        </div>

        {/* The report the director hands upward at month end. */}
        <Link
          href="/admin/reports"
          className="flex items-center justify-center gap-2 rounded-2xl border border-brand-200 bg-white py-3 text-sm font-semibold text-brand-600 shadow-sm"
        >
          📊 {t.report.title} →
        </Link>

        {/* Classes */}
        <Section title={t.admin.classes}>
          {classList.length > 1 && (
            <Link
              href="/admin/rollover"
              className="block rounded-2xl border border-brand-200 bg-white p-3 text-center font-semibold text-brand-600 shadow-sm"
            >
              🎓 {t.rollover.title} →
            </Link>
          )}
          <AddClassForm />
          {classList.length === 0 ? (
            <Empty text={t.admin.noClasses} />
          ) : (
            <ul className="space-y-2">
              {classList.map((c) => (
                <ClassRow key={c.id} id={c.id} name={c.name} />
              ))}
            </ul>
          )}
        </Section>

        {/* Children */}
        <Section title={t.admin.children}>
          <Link
            href="/admin/codes"
            className="block rounded-2xl border border-brand-200 bg-white p-3 text-center font-semibold text-brand-600 shadow-sm"
          >
            🔑 {t.admin.codesTable} →
          </Link>
          <BulkAddChildren classes={classList} />
          <AddChildForm classes={classList} />
          {childList.length === 0 ? (
            <Empty text={t.admin.noChildren} />
          ) : (
            <ul className="space-y-2">
              {childList.map((c) => (
                <ChildRow
                  key={c.id}
                  id={c.id}
                  name={c.full_name}
                  className={c.classes?.name ?? "—"}
                  classId={c.class_id}
                  photoConsent={c.photo_consent}
                  classes={classList}
                  parents={parentsByChild.get(c.id) ?? []}
                />
              ))}
            </ul>
          )}
        </Section>

        {/* Children who have left. Kept, not deleted, so their attendance
            history still appears in the months they were here. */}
        {archivedList.length > 0 && (
          <Section title={t.admin.archivedChildren}>
            <p className="text-xs text-stone-500">{t.admin.archivedHint}</p>
            <ul className="space-y-2">
              {archivedList.map((c) => (
                <ChildRow
                  key={c.id}
                  id={c.id}
                  name={c.full_name}
                  className={c.classes?.name ?? "—"}
                  classId={c.class_id}
                  photoConsent={c.photo_consent}
                  classes={classList}
                  parents={parentsByChild.get(c.id) ?? []}
                  active={false}
                />
              ))}
            </ul>
          </Section>
        )}

        {/* Invites */}
        <Section title={t.admin.invites}>
          <InvitePanel
            classes={classList}
            kids={childList.map((c) => ({
              id: c.id,
              full_name: c.full_name,
            }))}
          />
          {inviteList.length === 0 ? (
            <Empty text={t.admin.noInvites} />
          ) : (
            <ul className="space-y-2">
              {inviteList.map((i) => (
                <InviteRow
                  key={i.id}
                  id={i.id}
                  code={i.code}
                  roleLabel={
                    i.role === "teacher" ? t.roles.teacher : t.roles.parent
                  }
                  used={i.used_at !== null}
                />
              ))}
            </ul>
          )}
        </Section>

        {/* Settings */}
        <Section title={t.admin.settings}>
          <TipsToggle enabled={kgRow?.tips_enabled ?? false} />
          {kgRow?.tips_enabled && (
            <>
              <TipQrForm
                kindergartenId={profile.kindergarten_id}
                initialUrl={tipQrUrl}
                initialNote={kgRow.tip_note}
              />
              <Link
                href="/admin/tips"
                className="block rounded-2xl border border-brand-200 bg-white p-3 text-center font-semibold text-brand-600 shadow-sm"
              >
                💛 {t.admin.tipsReport} →
              </Link>
            </>
          )}
        </Section>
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
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-stone-500">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
      {text}
    </div>
  );
}

function StatTile({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white px-3 py-3 text-center shadow-sm">
      <div className="text-2xl font-bold leading-none text-brand-600">
        {value}
      </div>
      <div className="mt-1 text-xs font-medium text-stone-500">{label}</div>
    </div>
  );
}
