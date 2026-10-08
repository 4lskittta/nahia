import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";
import { LegalPage } from "@/components/LegalPage";

const t = getDictionary();

export const metadata: Metadata = { title: t.legal.privacyTitle };

export default function PrivacyPolicyPage() {
  return <LegalPage title={t.legal.privacyTitle} sections={t.legal.privacy} />;
}
