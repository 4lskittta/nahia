import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/EmptyState";
import { Icon } from "@/components/Icon";

const t = getDictionary();

// The director's monthly payout view: per teacher, per month, no parent names.
export default async function AdminTipsReport() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_tip_totals");

  const rows = (data ?? []) as {
    teacher_id: string;
    teacher_name: string;
    period: string;
    total: number;
  }[];

  // Group by month (newest first), each with its teacher lines + month total.
  const byPeriod = new Map<
    string,
    { name: string; total: number }[]
  >();
  for (const r of rows) {
    const list = byPeriod.get(r.period) ?? [];
    list.push({ name: r.teacher_name, total: r.total });
    byPeriod.set(r.period, list);
  }

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.admin.tipsReport} backHref="/admin" />
      <main className="mx-auto w-full max-w-md space-y-6 p-4 pb-24">
        <p className="rounded-xl bg-brand-50 p-3 text-sm text-stone-700">
          <Icon name="info" /> {t.admin.tipsReportHint}
        </p>

        {byPeriod.size === 0 ? (
          <EmptyState icon="heart" text={t.admin.tipsReportEmpty} />
        ) : (
          [...byPeriod.entries()].map(([period, teachers]) => {
            const monthTotal = teachers.reduce((s, x) => s + x.total, 0);
            return (
              <section key={period} className="space-y-2">
                <h2 className="text-sm font-semibold text-stone-500">
                  {period.replace("-", ".")}
                </h2>
                <ul className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
                  {teachers.map((x) => (
                    <li
                      key={x.name}
                      className="flex items-center justify-between border-b border-stone-100 px-4 py-3 last:border-b-0"
                    >
                      <span className="text-sm font-medium">{x.name}</span>
                      <span className="font-semibold text-emerald-600">
                        ₮{x.total.toLocaleString()}
                      </span>
                    </li>
                  ))}
                  <li className="flex items-center justify-between bg-stone-50 px-4 py-3">
                    <span className="text-sm font-semibold">
                      {t.admin.tipsTotalRow}
                    </span>
                    <span className="font-bold">
                      ₮{monthTotal.toLocaleString()}
                    </span>
                  </li>
                </ul>
              </section>
            );
          })
        )}
      </main>
    </div>
  );
}
