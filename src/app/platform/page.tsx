import { redirect } from "next/navigation";
import { isPlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { formatDate } from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import { StatusControls, DirectorCodePanel } from "./PlatformControls";
import type { KindergartenStatus, PlatformOverviewRow } from "@/types/models";

const t = getDictionary();

const STATUS_LABEL: Record<KindergartenStatus, string> = {
  trial: t.platform.statusTrial,
  active: t.platform.statusActive,
  suspended: t.platform.statusSuspended,
};

const STATUS_STYLE: Record<KindergartenStatus, string> = {
  trial: "bg-violet-100 text-violet-700",
  active: "bg-emerald-100 text-emerald-700",
  suspended: "bg-red-100 text-red-700",
};

// The SaaS owner's dashboard. Sees aggregate counts only — never child data.
export default async function PlatformDashboard() {
  if (!(await isPlatformAdmin())) redirect("/");

  const supabase = await createClient();
  const [{ data: overview }, { data: codes }] = await Promise.all([
    supabase.rpc("platform_overview"),
    supabase
      .from("director_invites")
      .select("id, code, note, used_at")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const kgs = (overview ?? []) as PlatformOverviewRow[];
  const codeList = (codes ?? []) as {
    id: string;
    code: string;
    note: string | null;
    used_at: string | null;
  }[];

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.platform.title} />
      <main className="mx-auto w-full max-w-md space-y-8 p-4">
        {/* Director codes */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-stone-500">
            {t.platform.directorCodes}
          </h2>
          <DirectorCodePanel />
          {codeList.length === 0 ? (
            <p className="text-sm text-stone-500">{t.platform.noCodes}</p>
          ) : (
            <ul className="space-y-2">
              {codeList.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3"
                >
                  <div>
                    <span className="font-mono tracking-widest">{c.code}</span>
                    {c.note && (
                      <div className="text-xs text-stone-500">{c.note}</div>
                    )}
                  </div>
                  <span className="text-sm text-stone-500">
                    {c.used_at ? t.admin.used : t.admin.unused}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Kindergartens */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-stone-500">
            {t.platform.kindergartens}
          </h2>
          {kgs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-500">
              {t.platform.noKindergartens}
            </div>
          ) : (
            <ul className="space-y-3">
              {kgs.map((kg) => (
                <li
                  key={kg.id}
                  className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{kg.name}</span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_STYLE[kg.status]}`}
                    >
                      {STATUS_LABEL[kg.status]}
                    </span>
                  </div>
                  <div className="text-sm text-stone-500">
                    {kg.teacher_count} {t.platform.teachers} ·{" "}
                    {kg.parent_count} {t.platform.parents} ·{" "}
                    {kg.child_count} {t.platform.children}
                  </div>
                  {kg.trial_ends_at && (
                    <div className="text-sm text-stone-500">
                      {t.platform.trialEnds}: {formatDate(kg.trial_ends_at)}
                    </div>
                  )}
                  <StatusControls kindergartenId={kg.id} status={kg.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
