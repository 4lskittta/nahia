import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { ulaanbaatarToday, ulaanbaatarWeek } from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import { MenuDayEditor } from "./MenuEditor";
import { Icon } from "@/components/Icon";

const t = getDictionary();

// Admin writes this week's menu, one day at a time (empty day = hidden).
export default async function AdminMenuPage() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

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

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.menu.title} subtitle={t.menu.thisWeek} backHref="/admin" />
      <main className="mx-auto w-full max-w-md space-y-3 p-4 pb-24">
        <p className="rounded-xl bg-brand-50 p-3 text-sm text-stone-700">
          <Icon name="info" /> {t.menu.editorHint}
        </p>
        {week.slice(0, 6).map((date, i) => (
          <MenuDayEditor
            key={date}
            date={date}
            label={t.common.weekdays[i]}
            initialBody={byDate.get(date) ?? ""}
            isToday={date === today}
          />
        ))}
      </main>
    </div>
  );
}
