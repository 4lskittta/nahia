import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { LogoutButton } from "@/components/LogoutButton";

const t = getDictionary();

// Shown to every user of a suspended kindergarten. Deliberately does NOT use
// requireProfile (which would redirect back here in a loop).
export default async function SuspendedPage() {
  const user = await getUser();
  if (!user) redirect("/login");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="text-5xl">⏸️</div>
      <h1 className="text-xl font-bold">{t.suspended.title}</h1>
      <p className="text-slate-600">{t.suspended.body}</p>
      <LogoutButton />
    </main>
  );
}
