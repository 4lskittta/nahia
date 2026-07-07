import { redirect } from "next/navigation";
import { getUser, getProfile, isPlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { PAYMENT_QR_BUCKET } from "@/lib/photos";
import { AppHeader } from "@/components/AppHeader";
import { Avatar } from "@/components/Avatar";
import { BottomNav } from "@/components/BottomNav";
import { NameForm, PasswordForm } from "./ProfileForms";
import { PaymentQrForm } from "./PaymentQrForm";

const t = getDictionary();

const ROLE_LABEL = {
  admin: t.roles.admin,
  teacher: t.roles.teacher,
  parent: t.roles.parent,
} as const;

export default async function ProfilePage() {
  const user = await getUser();
  if (!user) redirect("/login");

  const profile = await getProfile();
  if (!profile) {
    // Platform admin (no tenant profile) still gets account settings.
    if (await isPlatformAdmin()) {
      return (
        <div className="min-h-dvh">
          <AppHeader title={t.profile.title} subtitle={user.email ?? ""} />
          <main className="mx-auto w-full max-w-md space-y-6 p-4">
            <PasswordForm />
          </main>
        </div>
      );
    }
    redirect("/onboarding");
  }

  const supabase = await createClient();
  const { data: kg } = await supabase
    .from("kindergartens")
    .select("name")
    .eq("id", profile.kindergarten_id)
    .maybeSingle();

  // Teachers can set up a payment QR for parent appreciation.
  let qrUrl: string | null = null;
  if (profile.role === "teacher" && profile.payment_qr_path) {
    const { data } = await supabase.storage
      .from(PAYMENT_QR_BUCKET)
      .createSignedUrl(profile.payment_qr_path, 3600);
    qrUrl = data?.signedUrl ?? null;
  }

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.profile.title} />
      <main className="mx-auto w-full max-w-md space-y-6 p-4 pb-24">
        {/* Identity card */}
        <section className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4">
          <Avatar name={profile.full_name} />
          <div className="min-w-0">
            <div className="truncate font-semibold">{profile.full_name}</div>
            <div className="text-sm text-stone-500">
              {ROLE_LABEL[profile.role]} · {user.email}
            </div>
            <div className="text-sm text-stone-500">
              {t.profile.kindergarten}:{" "}
              {(kg as { name: string } | null)?.name ?? "—"}
            </div>
          </div>
        </section>

        <NameForm initialName={profile.full_name} />

        {profile.role === "teacher" && (
          <PaymentQrForm
            teacherId={profile.id}
            initialUrl={qrUrl}
            initialLabel={profile.payment_label}
          />
        )}

        <PasswordForm />
      </main>
      <BottomNav role={profile.role} />
    </div>
  );
}
