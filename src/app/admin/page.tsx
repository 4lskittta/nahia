import Link from "next/link";
import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { AppHeader } from "@/components/AppHeader";
import { AddClassForm, AddChildForm, InvitePanel } from "./AdminForms";
import { ClassRow, ChildRow, InviteRow, type LinkedParent } from "./ManageRows";

const t = getDictionary();

export default async function AdminDashboard() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

  const supabase = await createClient();

  // Admin RLS lets these read everything within the admin's kindergarten.
  const [{ data: classes }, { data: children }, { data: invites }, { data: links }] =
    await Promise.all([
      supabase.from("classes").select("id, name").order("name"),
      supabase
        .from("children")
        .select("id, full_name, class_id, photo_consent, classes(name)")
        .order("full_name"),
      supabase
        .from("invites")
        .select("id, code, role, used_at")
        .order("created_at", { ascending: false }),
      supabase
        .from("parent_child_links")
        .select(
          "id, child_id, parent:profiles!parent_child_links_parent_id_fkey(full_name)",
        ),
    ]);

  const classList = (classes ?? []) as { id: string; name: string }[];
  const childList = (children ?? []) as unknown as {
    id: string;
    full_name: string;
    class_id: string;
    photo_consent: boolean;
    classes: { name: string } | null;
  }[];
  const inviteList = (invites ?? []) as {
    id: string;
    code: string;
    role: "teacher" | "parent";
    used_at: string | null;
  }[];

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
      <AppHeader title={t.admin.dashboard} subtitle={profile.full_name} />
      <main className="mx-auto w-full max-w-md space-y-8 p-4 pb-24">
        <Link
          href="/admin/announcements"
          className="block rounded-2xl bg-sky-500 p-4 text-center text-lg font-semibold text-white"
        >
          {t.announcement.title} →
        </Link>

        {/* Classes */}
        <Section title={t.admin.classes}>
          <AddClassForm />
          {classList.length === 0 ? (
            <Empty text={t.admin.noClasses} />
          ) : (
            <ul className="space-y-2">
              {classList.map((c) => (
                <ClassRow key={c.id} id={c.id} name={c.name} />
              ))}
            </ul>
          )}
        </Section>

        {/* Children */}
        <Section title={t.admin.children}>
          <AddChildForm classes={classList} />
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
        </Section>

        {/* Invites */}
        <Section title={t.admin.invites}>
          <InvitePanel
            classes={classList}
            children={childList.map((c) => ({
              id: c.id,
              full_name: c.full_name,
            }))}
          />
          {inviteList.length === 0 ? (
            <Empty text={t.admin.noInvites} />
          ) : (
            <ul className="space-y-2">
              {inviteList.map((i) => (
                <InviteRow
                  key={i.id}
                  id={i.id}
                  code={i.code}
                  roleLabel={
                    i.role === "teacher" ? t.roles.teacher : t.roles.parent
                  }
                  used={i.used_at !== null}
                />
              ))}
            </ul>
          )}
        </Section>
      </main>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-slate-500">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
      {text}
    </div>
  );
}
