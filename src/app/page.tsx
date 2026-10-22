import Link from "next/link";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { getUser, getProfile, isPlatformAdmin, roleHome } from "@/lib/auth";

const t = getDictionary();

// Public marketing landing. Signed-in users are routed straight to their app.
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
    <div className="relative overflow-hidden">
      {/* Warm background glow */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-brand-200/50 blur-3xl" />
      <div className="pointer-events-none absolute right-[-8rem] top-[40rem] h-96 w-96 rounded-full bg-amber-100/70 blur-3xl" />

      {/* Hero */}
      <header className="relative mx-auto flex w-full max-w-3xl flex-col items-center gap-5 px-6 pb-14 pt-20 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-400 to-brand-600 text-4xl shadow-lg shadow-brand-500/30">
          🌱
        </div>
        <h1 className="text-4xl font-bold text-stone-900">{t.common.appName}</h1>
        <p className="max-w-xl text-balance text-lg text-stone-700">
          {t.landing.tagline}
        </p>
        <p className="max-w-xl text-balance text-sm text-stone-500">
          {t.landing.heroSub}
        </p>
        <div className="mt-2 flex w-full max-w-sm flex-col gap-3 sm:flex-row">
          <a href={mailto} className="flex-1">
            <Button className="w-full" size="lg">
              {t.landing.contactCta}
            </Button>
          </a>
          <Link href="/login" className="flex-1">
            <Button className="w-full" size="lg" variant="secondary">
              {t.landing.login}
            </Button>
          </Link>
        </div>
      </header>

      {/* For whom */}
      <section className="relative mx-auto w-full max-w-3xl px-6 pb-12 text-center">
        <h2 className="text-xl font-bold">{t.landing.forWhomTitle}</h2>
        <p className="mx-auto mt-2 max-w-2xl text-balance text-stone-600">
          {t.landing.forWhom}
        </p>
      </section>

      {/* Features */}
      <section className="relative mx-auto w-full max-w-4xl px-6 pb-14">
        <h2 className="text-center text-xl font-bold">
          {t.landing.featuresTitle}
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {t.landing.features.map((f) => (
            <div
              key={f.title}
              className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-2xl">
                {f.emoji}
              </span>
              <h3 className="mt-3 font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-stone-600">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Privacy */}
      <section className="relative bg-stone-900 px-6 py-14 text-white">
        <div className="mx-auto w-full max-w-3xl">
          <h2 className="text-center text-xl font-bold">
            🔒 {t.landing.privacyTitle}
          </h2>
          <ul className="mx-auto mt-6 max-w-2xl space-y-3">
            {t.landing.privacy.map((line) => (
              <li key={line} className="flex gap-3 text-sm text-stone-200">
                <span className="text-emerald-400">✓</span>
                {line}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Steps */}
      <section className="relative mx-auto w-full max-w-3xl px-6 py-14">
        <h2 className="text-center text-xl font-bold">{t.landing.stepsTitle}</h2>
        <ol className="mt-6 space-y-4">
          {t.landing.steps.map((step, i) => (
            <li key={step} className="flex items-start gap-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-500 font-bold text-white">
                {i + 1}
              </span>
              <p className="pt-1.5 text-stone-700">{step}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Pricing */}
      <section className="relative mx-auto w-full max-w-3xl px-6 pb-14">
        <div className="mx-auto max-w-sm rounded-3xl border border-brand-200 bg-white p-8 text-center shadow-lg shadow-brand-500/10">
          <h2 className="text-lg font-bold">{t.landing.pricingTitle}</h2>
          <p className="mt-1 text-sm text-stone-500">{t.landing.pricingNote}</p>

          {/* One rate per child with a floor. Bands created a cliff — one more
              child past a boundary raised the bill by most of a half. */}
          <div className="mt-4 rounded-2xl border border-brand-200 bg-white px-5 py-4">
            <div className="text-4xl font-bold text-brand-600">
              {t.landing.pricingRate}
            </div>
            <div className="text-sm text-stone-500">
              {t.landing.pricingRateUnit}
            </div>
            <div className="mt-2 text-sm font-medium text-stone-600">
              {t.landing.pricingMinimum}
            </div>
          </div>

          <div className="mt-3 text-left">
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-stone-400">
              {t.landing.pricingExamplesLabel}
            </div>
            <ul className="space-y-1.5">
              {t.landing.pricingExamples.map((ex) => (
                <li
                  key={ex.size}
                  className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-2.5 text-sm"
                >
                  <span className="text-stone-600">{ex.size}</span>
                  <span className="font-bold text-brand-600">
                    {ex.amount}
                    <span className="text-xs font-normal text-stone-400">
                      {t.landing.pricingPeriod}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">
            🎁 {t.landing.pricingTrial}
          </div>
          <div className="mt-2 rounded-xl bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700">
            📅 {t.landing.pricingAnnual}
          </div>
          <p className="mt-3 text-sm text-stone-600">
            {t.landing.pricingIncludes}
          </p>
        </div>
      </section>

      {/* Contact */}
      <section className="relative mx-auto w-full max-w-3xl px-6 pb-16 text-center">
        <h2 className="text-xl font-bold">{t.landing.contactTitle}</h2>
        <p className="mt-2 text-stone-600">{t.landing.contactBody}</p>
        <a
          href={mailto}
          className="mt-3 inline-block rounded-xl bg-brand-500 px-6 py-3 font-semibold text-white shadow-sm shadow-brand-500/30"
        >
          ✉️ {t.landing.contactEmail}
        </a>
      </section>

      <footer className="relative border-t border-stone-200 px-6 py-8 text-center text-sm text-stone-400">
        <div>🌱 {t.landing.footer}</div>
        {/* A cautious parent or a careful director will look for these. */}
        <div className="mt-3 flex items-center justify-center gap-4">
          <Link href="/privacy" className="underline hover:text-stone-600">
            {t.legal.privacyTitle}
          </Link>
          <Link href="/terms" className="underline hover:text-stone-600">
            {t.legal.termsTitle}
          </Link>
        </div>
      </footer>
    </div>
  );
}
