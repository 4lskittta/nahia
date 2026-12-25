import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { formatDate, toUlaanbaatar } from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import { AnnouncementForm } from "./AnnouncementForm";
import type { Announcement } from "@/types/models";

const t = getDictionary();

export default async function AdminAnnouncements() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const [{ data: announcements }, { data: receipts }, { count: parentCount }] =
    await Promise.all([
      supabase
        .from("announcements")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("read_receipts")
        .select("target_id")
        .eq("target_type", "announcement"),
      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "parent"),
    ]);

  // Read count per announcement (admin's receipts policy covers the kg).
  const countByTarget = new Map<string, number>();
  for (const r of (receipts ?? []) as { target_id: string }[]) {
    countByTarget.set(r.target_id, (countByTarget.get(r.target_id) ?? 0) + 1);
  }

  const list = (announcements ?? []) as Announcement[];

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.announcement.title} subtitle={profile.full_name} backHref="/admin" />
      <main className="mx-auto w-full max-w-md space-y-6 p-4 pb-24">
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-stone-500">
            {t.announcement.newAnnouncement}
          </h2>
          <AnnouncementForm />
        </section>

        <section className="space-y-3">
          {list.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-500">
              {t.announcement.empty}
            </div>
          ) : (
            list.map((a) => (
              <article
                key={a.id}
                className="rounded-2xl border border-stone-200 bg-white p-4"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-semibold">{a.title}</h3>
                  <span className="shrink-0 text-xs text-stone-400">
                    {formatDate(toUlaanbaatar(a.created_at).date)}
                  </span>
                </div>
                {a.body && (
                  <p className="mt-1 whitespace-pre-wrap text-sm text-stone-700">
                    {a.body}
                  </p>
                )}
                <p className="mt-2 text-xs font-semibold text-emerald-600">
                  ✓ {countByTarget.get(a.id) ?? 0} / {parentCount ?? 0}{" "}
                  {t.announcement.readCount}
                </p>
              </article>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
