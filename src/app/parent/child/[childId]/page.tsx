import Link from "next/link";
import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { AppHeader } from "@/components/AppHeader";
import { Avatar } from "@/components/Avatar";
import { HealthForm } from "./HealthForm";

const t = getDictionary();

// The child's profile: safety/health info the parent maintains, plus links.
export default async function ChildProfilePage({
  params,
}: {
  params: Promise<{ childId: string }>;
}) {
  const { childId } = await params;
  const profile = await requireProfile();
  if (profile.role !== "parent") redirect(roleHome(profile.role));

  const supabase = await createClient();
  // RLS returns the child only if it's this parent's child.
  const { data: child } = await supabase
    .from("children")
    .select(
      "id, full_name, birthday, allergies, medical_notes, emergency_phone, classes(name)",
    )
    .eq("id", childId)
    .maybeSingle();
  if (!child) redirect("/parent");

  const c = child as unknown as {
    id: string;
    full_name: string;
    birthday: string | null;
    allergies: string | null;
    medical_notes: string | null;
    emergency_phone: string | null;
    classes: { name: string } | null;
  };

  return (
    <div className="min-h-dvh">
      <AppHeader title={c.full_name} subtitle={t.childInfo.title} backHref="/parent" />
      <main className="mx-auto w-full max-w-md space-y-5 p-4 pb-24">
        <section className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4">
          <Avatar name={c.full_name} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{c.full_name}</div>
            <div className="text-sm text-stone-500">{c.classes?.name ?? ""}</div>
          </div>
          <Link
            href={`/parent/attendance/${c.id}`}
            className="shrink-0 rounded-lg bg-brand-100 px-3 py-1.5 text-sm font-semibold text-brand-700"
          >
            {t.childInfo.attendanceLink} →
          </Link>
        </section>

        <HealthForm
          childId={c.id}
          initial={{
            birthday: c.birthday,
            allergies: c.allergies,
            medical_notes: c.medical_notes,
            emergency_phone: c.emergency_phone,
          }}
        />
      </main>
    </div>
  );
}
