import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { AppHeader } from "@/components/AppHeader";
import { InvitePanel } from "../AdminForms";
import { InviteRow } from "../ManageRows";
import { Empty } from "../ui";

const t = getDictionary();

export default async function AdminInvites() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const [{ data: classes }, { data: children }, { data: invites }] =
    await Promise.all([
      supabase.from("classes").select("id, name").order("name"),
      supabase
        .from("children")
        .select("id, full_name")
        .eq("active", true)
        .order("full_name"),
      supabase
        .from("invites")
        .select("id, code, role, used_at")
        .eq("auto", false)
        .order("created_at", { ascending: false }),
    ]);

  const classList = (classes ?? []) as { id: string; name: string }[];
  const childList = (children ?? []) as { id: string; full_name: string }[];
  const inviteList = (invites ?? []) as {
    id: string;
    code: string;
    role: "teacher" | "parent";
    used_at: string | null;
  }[];

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.admin.invites} />
      <main className="mx-auto w-full max-w-md space-y-8 p-4 pb-24 lg:p-8">
        <InvitePanel
          classes={classList}
          kids={childList.map((c) => ({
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
      </main>
    </div>
  );
}
