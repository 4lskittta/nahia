import Link from "next/link";
import { redirect } from "next/navigation";
import type { StaticImageData } from "next/image";
import { getDictionary } from "@/lib/i18n";
import { Logo } from "@/components/Logo";
import { Screenshot } from "@/components/Screenshot";
import { getUser, getProfile, isPlatformAdmin, roleHome } from "@/lib/auth";
import teacherScreen from "@/screens/teacher.webp";
import parentScreen from "@/screens/parent.webp";
import directorScreen from "@/screens/director.webp";

const t = getDictionary();

// Public landing. Signed-in users are routed straight to their app.
export default async function Home() {
  const user = await getUser();
  if (user) {
    if (await isPlatformAdmin()) redirect("/platform");
    const profile = await getProfile();
    if (!profile) redirect("/onboarding");
    redirect(roleHome(profile.role));
  }

  const mailto = `mailto:${t.landing.contactEmail}`;

  return (
    <div className="bg-white">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2.5 text-lg font-bold">
          <Logo className="size-8" />
          {t.common.appName}
        </div>
        <div className="flex items-center gap-5 text-sm">
          <Link
            href="/ja"
            lang="ja"
            className="text-stone-600 hover:text-stone-900"
          >
            日本語
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-stone-300 px-4 py-2 font-semibold hover:bg-stone-50"
          >
            {t.landing.login}
          </Link>
        </div>
      </header>

      <section className="mx-auto w-full max-w-5xl px-5 pb-16 pt-10 lg:pt-16">
        <h1 className="max-w-3xl text-3xl font-bold leading-tight tracking-tight text-stone-900 sm:text-4xl lg:text-5xl lg:leading-[1.15]">
          {t.landing.tagline}
        </h1>
        <a
          href={mailto}
          className="mt-8 inline-block rounded-xl bg-brand-600 px-6 py-3.5 font-semibold text-white hover:bg-brand-700"
        >
          {t.landing.contactCta}
        </a>
      </section>

      <Role {...t.landing.roles.teacher} src={teacherScreen} />
      <Role {...t.landing.roles.parent} src={parentScreen} flip />
      <Role {...t.landing.roles.director} src={directorScreen} wide />

      <Row title={t.landing.privacyTitle}>
        <ul className="space-y-3 text-stone-700">
          {t.landing.privacy.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Row>

      <Row title={t.landing.stepsTitle}>
        <ol className="list-decimal space-y-3 pl-5 text-stone-700 marker:font-semibold marker:text-stone-900">
          {t.landing.steps.map((step) => (
            <li key={step} className="pl-1">
              {step}
            </li>
          ))}
        </ol>
      </Row>

      {/* One rate per child with a floor. Bands created a cliff: one more child
          past a boundary raised the bill by most of a half. */}
      <Row title={t.landing.pricingTitle}>
        <p className="text-stone-700">{t.landing.pricingNote}</p>
        <p className="mt-3">
          <span className="text-3xl font-bold">{t.landing.pricingRate}</span>{" "}
          <span className="text-stone-600">{t.landing.pricingRateUnit}</span>
        </p>
        <p className="mt-1 text-sm text-stone-600">
          {t.landing.pricingMinimum}
        </p>
        <table className="mt-6 w-full max-w-md text-left">
          <caption className="pb-2 text-left text-sm text-stone-500">
            {t.landing.pricingExamplesLabel}
          </caption>
          <tbody>
            {t.landing.pricingExamples.map((ex) => (
              <tr key={ex.size} className="border-t border-stone-200">
                <td className="py-2.5 text-stone-700">{ex.size}</td>
                <td className="py-2.5 text-right font-semibold tabular-nums">
                  {ex.amount}
                  <span className="font-normal text-stone-500">
                    {t.landing.pricingPeriod}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="mt-6 space-y-1.5 text-stone-700">
          <li>{t.landing.pricingTrial}</li>
          <li>{t.landing.pricingAnnual}</li>
          <li>{t.landing.pricingIncludes}</li>
        </ul>
      </Row>

      <Row title={t.landing.contactTitle}>
        <p className="text-stone-700">{t.landing.contactBody}</p>
        <a
          href={mailto}
          className="mt-3 inline-block text-lg font-semibold text-brand-700 underline underline-offset-4"
        >
          {t.landing.contactEmail}
        </a>
      </Row>

      <footer className="border-t border-stone-200">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-5 py-8 text-sm text-stone-500 sm:flex-row sm:justify-between">
          <div>{t.landing.footer}</div>
          {/* A cautious parent or a careful director will look for these. */}
          <div className="flex gap-5">
            <Link href="/privacy" className="hover:text-stone-900">
              {t.legal.privacyTitle}
            </Link>
            <Link href="/terms" className="hover:text-stone-900">
              {t.legal.termsTitle}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

/** One role: what it gets, next to the screen it actually uses. */
function Role({
  title,
  points,
  src,
  flip,
  wide,
}: {
  title: string;
  points: readonly string[];
  src: StaticImageData;
  flip?: boolean;
  wide?: boolean;
}) {
  return (
    <section className="border-t border-stone-200 bg-stone-50">
      <div
        className={[
          "mx-auto grid w-full max-w-5xl items-center gap-10 px-5 py-14 lg:py-20",
          wide ? "lg:grid-cols-[1fr_1.7fr]" : "lg:grid-cols-2",
        ].join(" ")}
      >
        <div className={flip ? "lg:order-2" : ""}>
          <h2 className="text-2xl font-bold leading-snug">{title}</h2>
          <ul className="mt-4 space-y-3 text-stone-700">
            {points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
        <Screenshot
          src={src}
          alt=""
          sizes={wide ? "(min-width: 1024px) 620px, 100vw" : "300px"}
          className={wide ? "w-full" : "mx-auto w-full max-w-[300px]"}
        />
      </div>
    </section>
  );
}

function Row({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-stone-200">
      <div className="mx-auto grid w-full max-w-5xl gap-4 px-5 py-12 lg:grid-cols-[1fr_2fr] lg:gap-10 lg:py-16">
        <h2 className="text-xl font-bold">{title}</h2>
        <div>{children}</div>
      </div>
    </section>
  );
}
