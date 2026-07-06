import Link from "next/link";
import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { AppHeader } from "@/components/AppHeader";

const t = getDictionary();

// Pick which class to take attendance for. Skip straight in if there's only one.
export default async function AttendanceClassPicker() {
  const profile = await requireProfile();
  if (profile.role !== "teacher") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const { data } = await supabase
    .from("teacher_class_assignments")
    .select("classes(id, name)");

  const classes = ((data ?? []) as unknown as {
    classes: { id: string; name: string } | null;
  }[])
    .map((a) => a.classes)
    .filter((c): c is { id: string; name: string } => c !== null);

  if (classes.length === 1) redirect(`/teacher/attendance/${classes[0].id}`);

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.attendance.title} subtitle={t.attendance.chooseClass} backHref="/teacher" />
      <main className="mx-auto w-full max-w-md space-y-3 p-4">
        {classes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-500">
            {t.teacher.noClasses}
          </div>
        ) : (
          classes.map((c) => (
            <Link
              key={c.id}
              href={`/teacher/attendance/${c.id}`}
              className="block rounded-2xl border border-stone-200 bg-white p-4 font-semibold hover:border-brand-400"
            >
              {c.name}
            </Link>
          ))
        )}
      </main>
    </div>
  );
}
