import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { AppHeader } from "@/components/AppHeader";
import { StartThreadButton } from "./StartThreadButton";

const t = getDictionary();

// Teacher starts a conversation: children of their classes, each linked parent
// is one tappable row.
export default async function TeacherNewThread() {
  const profile = await requireProfile();
  if (profile.role !== "teacher") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const { data } = await supabase
    .from("teacher_class_assignments")
    .select(
      "classes(id, name, children(id, full_name, parent_child_links(parent_id, parent:profiles!parent_child_links_parent_id_fkey(full_name))))",
    );

  const classes = ((data ?? []) as unknown as {
    classes: {
      id: string;
      name: string;
      children: {
        id: string;
        full_name: string;
        parent_child_links: {
          parent_id: string;
          parent: { full_name: string } | null;
        }[];
      }[];
    } | null;
  }[])
    .map((a) => a.classes)
    .filter((c): c is NonNullable<typeof c> => c !== null);

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.message.newThread} subtitle={t.message.chooseParent} backHref="/teacher/messages" />
      <main className="mx-auto w-full max-w-md space-y-5 p-4">
        {classes.map((cls) => (
          <section key={cls.id} className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-500">{cls.name}</h2>
            {cls.children.flatMap((child) =>
              child.parent_child_links.map((link) => (
                <StartThreadButton
                  key={`${child.id}-${link.parent_id}`}
                  teacherId={profile.id}
                  parentId={link.parent_id}
                  childId={child.id}
                  label={link.parent?.full_name ?? ""}
                  sublabel={`${t.message.about}: ${child.full_name}`}
                />
              )),
            )}
          </section>
        ))}
      </main>
    </div>
  );
}
