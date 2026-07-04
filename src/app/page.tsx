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
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-8 px-6 text-center">
      <div className="flex flex-col items-center gap-3">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-500 text-3xl">
          🏫
        </div>
        <h1 className="text-2xl font-bold text-slate-900">{t.common.appName}</h1>
        <p className="text-balance text-slate-600">{t.landing.tagline}</p>
      </div>

      <Link href="/login" className="w-full">
        <Button className="w-full" size="lg">
          {t.landing.getStarted}
        </Button>
      </Link>
    </main>
  );
}
