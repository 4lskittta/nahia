import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { AppHeader } from "@/components/AppHeader";
import { LogForm } from "./LogForm";
import type { IncidentTemplate } from "@/types/models";

const t = getDictionary();

export default async function LogActivity({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const { classId } = await params;
  const profile = await requireProfile();
  if (profile.role !== "teacher") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const [{ data: cls }, { data: children }, { data: templates }, { data: recent }] =
    await Promise.all([
      supabase.from("classes").select("name").eq("id", classId).maybeSingle(),
      supabase
        .from("children")
        .select("id, full_name, photo_consent")
        .eq("class_id", classId)
        .eq("active", true)
        .order("full_name"),
      supabase
        .from("incident_templates")
        .select("id, label")
        .eq("active", true)
        .order("sort_order"),
      // This teacher's recent incident posts — to float their most-used
      // templates to the top (fewer scrolls for the common cases).
      supabase
        .from("activities")
        .select("template_id")
        .eq("type", "incident")
        .eq("created_by", profile.id)
        .not("template_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

  if (!cls) redirect("/teacher");

  const usage = new Map<string, number>();
  for (const r of (recent ?? []) as { template_id: string }[]) {
    usage.set(r.template_id, (usage.get(r.template_id) ?? 0) + 1);
  }
  const sortedTemplates = [
    ...((templates ?? []) as Pick<IncidentTemplate, "id" | "label">[]),
  ].sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0));

  return (
    <div className="min-h-dvh pb-28">
      <AppHeader
        title={(cls as { name: string }).name}
        subtitle={t.activity.log}
        backHref="/teacher"
      />
      <main className="mx-auto w-full max-w-md p-4">
        <LogForm
          classId={classId}
          kindergartenId={profile.kindergarten_id}
          profileId={profile.id}
          childrenList={
            (children ?? []) as {
              id: string;
              full_name: string;
              photo_consent: boolean;
            }[]
          }
          templates={sortedTemplates}
        />
      </main>
    </div>
  );
}
