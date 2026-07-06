import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { AppHeader } from "@/components/AppHeader";
import { StartThreadButton } from "@/app/teacher/messages/new/StartThreadButton";

const t = getDictionary();

// Parent starts a conversation: for each of their children, the teachers of
// that child's class are the available counterparts.
export default async function ParentNewThread() {
  const profile = await requireProfile();
  if (profile.role !== "parent") redirect(roleHome(profile.role));

  const supabase = await createClient();

  const { data: children } = await supabase
    .from("children")
    .select("id, full_name, class_id, classes(name)")
    .order("full_name");

  const kids = ((children ?? []) as unknown as {
    id: string;
    full_name: string;
    class_id: string;
    classes: { name: string } | null;
  }[]);

  // Teachers for those classes (assignments are kindergarten-readable;
  // teacher names via the counterpart visibility policy).
  const classIds = [...new Set(kids.map((k) => k.class_id))];
  const { data: tca } = classIds.length
    ? await supabase
        .from("teacher_class_assignments")
        .select(
          "class_id, teacher_id, teacher:profiles!teacher_class_assignments_teacher_id_fkey(full_name)",
        )
        .in("class_id", classIds)
    : { data: [] };

  const teachersByClass = new Map<
    string,
    { teacher_id: string; name: string }[]
  >();
  for (const row of (tca ?? []) as unknown as {
    class_id: string;
    teacher_id: string;
    teacher: { full_name: string } | null;
  }[]) {
    const list = teachersByClass.get(row.class_id) ?? [];
    list.push({ teacher_id: row.teacher_id, name: row.teacher?.full_name ?? "" });
    teachersByClass.set(row.class_id, list);
  }

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.message.newThread} subtitle={t.message.chooseTeacher} backHref="/parent/messages" />
      <main className="mx-auto w-full max-w-md space-y-5 p-4">
        {kids.map((child) => (
          <section key={child.id} className="space-y-2">
            <h2 className="text-sm font-semibold text-stone-500">
              {child.full_name} · {child.classes?.name ?? ""}
            </h2>
            {(teachersByClass.get(child.class_id) ?? []).map((tch) => (
              <StartThreadButton
                key={`${child.id}-${tch.teacher_id}`}
                teacherId={tch.teacher_id}
                parentId={profile.id}
                childId={child.id}
                label={tch.name}
                sublabel={t.roles.teacher}
              />
            ))}
          </section>
        ))}
      </main>
    </div>
  );
}
