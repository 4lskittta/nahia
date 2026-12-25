import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { AppHeader } from "@/components/AppHeader";
import { AddClassForm, AddChildForm } from "../AdminForms";
import { BulkAddChildren } from "../BulkAddChildren";
import { ClassRow, ChildRow, type LinkedParent } from "../ManageRows";
import { ActionLink, Empty, Section } from "../ui";

const t = getDictionary();

export default async function AdminChildren() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const [{ data: classes }, { data: children }, { data: links }] =
    await Promise.all([
      supabase.from("classes").select("id, name").order("name"),
      supabase
        .from("children")
        .select("id, full_name, class_id, photo_consent, active, classes(name)")
        .order("full_name"),
      supabase
        .from("parent_child_links")
        .select(
          "id, child_id, parent:profiles!parent_child_links_parent_id_fkey(full_name)",
        ),
    ]);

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
      <AppHeader title={t.admin.children} />
      <main className="mx-auto w-full max-w-md lg:max-w-5xl space-y-8 p-4 pb-24 lg:p-8">
        <Section title={t.admin.classes}>
          <div className="space-y-3 lg:grid lg:grid-cols-[1fr_20rem] lg:items-start lg:gap-8 lg:space-y-0">
            {classList.length === 0 ? (
              <Empty text={t.admin.noClasses} />
            ) : (
              <ul className="space-y-2">
                {classList.map((c) => (
                  <ClassRow key={c.id} id={c.id} name={c.name} />
                ))}
              </ul>
            )}
            <div className="space-y-3">
              <AddClassForm />
              {classList.length > 1 && (
                <ActionLink href="/admin/rollover" icon="graduate">
                  {t.rollover.title}
                </ActionLink>
              )}
            </div>
          </div>
        </Section>

        <Section title={t.admin.children}>
          <div className="space-y-6 lg:grid lg:grid-cols-[1fr_20rem] lg:items-start lg:gap-8 lg:space-y-0">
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
            <div className="space-y-4">
              <AddChildForm classes={classList} />
              <BulkAddChildren classes={classList} />
              <ActionLink href="/admin/codes" icon="key">
                {t.admin.codesTable}
              </ActionLink>
            </div>
          </div>
        </Section>

        {/* Children who have left. Kept, not deleted, so their attendance
            history still appears in the months they were here. */}
        {archivedList.length > 0 && (
          <Section title={t.admin.archivedChildren}>
            <p className="text-xs text-stone-500">{t.admin.archivedHint}</p>
            <ul className="grid gap-2 lg:grid-cols-2">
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
      </main>
    </div>
  );
}
