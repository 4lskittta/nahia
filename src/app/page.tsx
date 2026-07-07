import Link from "next/link";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { getUser, getProfile, isPlatformAdmin, roleHome } from "@/lib/auth";

// Central router: signed-out users see the landing; the platform owner goes to
// /platform; everyone else goes to their role dashboard or onboarding.
export default async function Home() {
  const t = getDictionary();
  const user = await getUser();

  if (user) {
    if (await isPlatformAdmin()) redirect("/platform");
    const profile = await getProfile();
    if (!profile) redirect("/onboarding");
    redirect(roleHome(profile.role));
  }

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-8 overflow-hidden px-6 text-center">
      {/* Warm background glow */}
      <div className="pointer-events-none absolute -top-32 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-brand-200/50 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-20 h-80 w-80 rounded-full bg-amber-100/60 blur-3xl" />

      <div className="relative flex flex-col items-center gap-4">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-400 to-brand-600 text-4xl shadow-lg shadow-brand-500/30">
          🌱
        </div>
        <h1 className="text-3xl font-bold text-stone-900">{t.common.appName}</h1>
        <p className="text-balance text-stone-600">{t.landing.tagline}</p>
      </div>

      <Link href="/login" className="relative w-full">
        <Button className="w-full" size="lg">
          {t.landing.getStarted}
        </Button>
      </Link>
    </main>
  );
}
