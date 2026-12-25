import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/EmptyState";
import { RolloverForm } from "./RolloverForm";

const t = getDictionary();

// September: 90 children move up a class. Without this it is 90 manual edits.
export default async function RolloverPage() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const [{ data: classes }, { data: children }] = await Promise.all([
    supabase.from("classes").select("id, name").order("name"),
    supabase.from("children").select("id, class_id").eq("active", true),
  ]);

  const classList = (classes ?? []) as { id: string; name: string }[];
  const kids = (children ?? []) as { id: string; class_id: string }[];

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.rollover.title} backHref="/admin" />
      <main className="mx-auto w-full max-w-md space-y-4 p-4 pb-24">
        <p className="text-sm text-stone-600">{t.rollover.hint}</p>

        {classList.length === 0 ? (
          <EmptyState icon="class" text={t.admin.noClasses} />
        ) : (
          <>
            {classList.length < 2 && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
                {t.rollover.needTwoClasses}
              </p>
            )}
            <ul className="space-y-3">
              {classList.map((cls) => (
                <RolloverForm
                  key={cls.id}
                  cls={cls}
                  count={kids.filter((k) => k.class_id === cls.id).length}
                  others={classList.filter((c) => c.id !== cls.id)}
                />
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  );
}
