import Link from "next/link";
import { getDictionary } from "@/lib/i18n";

const t = getDictionary();

export type LegalSection = { title: string; body: readonly string[] };

/** Shared layout for the privacy policy and the terms — plain, readable, and
 *  reachable without an account, because a cautious parent may want to read it
 *  before they sign up. */
export function LegalPage({
  title,
  sections,
}: {
  title: string;
  sections: readonly LegalSection[];
}) {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-10">
      <Link href="/" className="text-sm text-brand-600 underline">
        ← {t.common.appName}
      </Link>

      <h1 className="mt-4 text-2xl font-bold">{title}</h1>
      <p className="mt-1 text-sm text-stone-500">
        {t.legal.updated}: {t.legal.updatedDate}
      </p>

      <div className="mt-8 space-y-7">
        {sections.map((section) => (
          <section key={section.title}>
            <h2 className="text-lg font-semibold">{section.title}</h2>
            <div className="mt-2 space-y-2">
              {section.body.map((paragraph) => (
                <p
                  key={paragraph}
                  className="text-[15px] leading-relaxed text-stone-700"
                >
                  {paragraph}
                </p>
              ))}
            </div>
          </section>
        ))}
      </div>

      <hr className="my-10 border-stone-200" />
      <p className="text-sm text-stone-500">
        {t.landing.contactBody}{" "}
        <a
          href={`mailto:${t.landing.contactEmail}`}
          className="text-brand-600 underline"
        >
          {t.landing.contactEmail}
        </a>
      </p>
    </main>
  );
}
