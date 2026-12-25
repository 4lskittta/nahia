import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { AppHeader } from "@/components/AppHeader";
import { TIP_QR_BUCKET } from "@/lib/photos";
import { TipsToggle } from "../TipsToggle";
import { TipQrForm } from "../TipQrForm";
import { ActionLink } from "../ui";

const t = getDictionary();

export default async function AdminSettings() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const { data: kg } = await supabase
    .from("kindergartens")
    .select("tips_enabled, tip_qr_path, tip_note")
    .eq("id", profile.kindergarten_id)
    .maybeSingle();

  const kgRow = kg as {
    tips_enabled: boolean;
    tip_qr_path: string | null;
    tip_note: string | null;
  } | null;
  let tipQrUrl: string | null = null;
  if (kgRow?.tip_qr_path) {
    const { data } = await supabase.storage
      .from(TIP_QR_BUCKET)
      .createSignedUrl(kgRow.tip_qr_path, 3600);
    tipQrUrl = data?.signedUrl ?? null;
  }

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.admin.settings} />
      <main className="mx-auto w-full max-w-md space-y-8 p-4 pb-24 lg:p-8">
        <TipsToggle enabled={kgRow?.tips_enabled ?? false} />
        {kgRow?.tips_enabled && (
          <>
            <TipQrForm
              kindergartenId={profile.kindergarten_id}
              initialUrl={tipQrUrl}
              initialNote={kgRow.tip_note}
            />
            <ActionLink href="/admin/tips" icon="heart">
              {t.admin.tipsReport}
            </ActionLink>
          </>
        )}
      </main>
    </div>
  );
}
