import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";
import { LegalPage } from "@/components/LegalPage";

const t = getDictionary();

export const metadata: Metadata = { title: t.legal.termsTitle };

export default function TermsPage() {
  return <LegalPage title={t.legal.termsTitle} sections={t.legal.terms} />;
}
