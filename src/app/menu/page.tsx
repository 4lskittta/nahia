import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { ulaanbaatarToday, ulaanbaatarWeek, formatDate } from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/EmptyState";
import { Icon } from "@/components/Icon";

const t = getDictionary();

// This week's food menu — everyone in the kindergarten can read it.
export default async function MenuPage() {
  const profile = await requireProfile();
  if (profile.role === "admin") redirect("/admin/menu");

  const supabase = await createClient();
  const week = ulaanbaatarWeek();
  const today = ulaanbaatarToday();

  const { data } = await supabase
    .from("menus")
    .select("menu_date, body")
    .gte("menu_date", week[0])
    .lte("menu_date", week[6]);

  const byDate = new Map(
    ((data ?? []) as { menu_date: string; body: string }[]).map((m) => [
      m.menu_date,
      m.body,
    ]),
  );
  const days = week
    .map((date, i) => ({ date, label: t.common.weekdays[i], body: byDate.get(date) }))
    .filter((d) => d.body);

  return (
    <div className="min-h-dvh">
      <AppHeader
        title={t.menu.title}
        subtitle={t.menu.thisWeek}
        backHref={roleHome(profile.role)}
      />
      <main className="mx-auto w-full max-w-md space-y-3 p-4 pb-24">
        {days.length === 0 ? (
          <EmptyState icon="meal" text={t.menu.empty} />
        ) : (
          days.map((d) => (
            <section
              key={d.date}
              className={[
                "rounded-2xl border bg-white p-4 shadow-sm",
                d.date === today ? "border-brand-300" : "border-stone-200",
              ].join(" ")}
            >
              <div className="flex items-baseline justify-between">
                <h2 className="font-semibold">
                  {d.date === today && <Icon name="meal" />}{" "}
                  {d.label}
                </h2>
                <span className="text-xs text-stone-400">{formatDate(d.date)}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm text-stone-700">
                {d.body}
              </p>
            </section>
          ))
        )}
      </main>
    </div>
  );
}
