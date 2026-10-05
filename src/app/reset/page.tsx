"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Input";

const t = getDictionary();

/**
 * Where the recovery link lands (via /auth/callback, which exchanges the code
 * for a session). The user is signed in but must pick a new password before
 * going anywhere, so this page is deliberately standalone — no requireProfile,
 * no tab bar.
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState<"checking" | "ok" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  // No session here means the link was expired, already used, or opened in a
  // different browser than the one that asked for it.
  useEffect(() => {
    const supabase = createClient();
    supabase.auth
      .getUser()
      .then(({ data }) => setReady(data.user ? "ok" : "invalid"));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 6) return setError(t.auth.passwordTooShort);
    if (password !== again) return setError(t.auth.passwordMismatch);

    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(t.auth.genericError);

    setDone(true);
    // Straight into the app — they are already signed in.
    setTimeout(() => {
      router.replace("/");
      router.refresh();
    }, 1200);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6">
      <div className="flex flex-col items-center gap-3">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-400 to-brand-600 text-3xl shadow-lg shadow-brand-500/30">
          🌱
        </div>
        <h1 className="text-center text-2xl font-bold">{t.auth.resetTitle}</h1>
      </div>

      {ready === "checking" && (
        <p className="text-center text-stone-500">{t.common.loading}</p>
      )}

      {ready === "invalid" && (
        <div className="flex flex-col gap-4 text-center">
          <p className="text-sm text-red-600">{t.auth.resetLinkInvalid}</p>
          <Link href="/login">
            <Button className="w-full" size="lg" variant="secondary">
              {t.auth.backToLogin}
            </Button>
          </Link>
        </div>
      )}

      {ready === "ok" &&
        (done ? (
          <p className="text-center font-semibold text-emerald-600">
            ✓ {t.auth.passwordChanged}
          </p>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Field
              label={t.auth.newPassword}
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Field
              label={t.auth.newPasswordAgain}
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={again}
              onChange={(e) => setAgain(e.target.value)}
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button type="submit" size="lg" disabled={busy}>
              {busy ? t.common.loading : t.auth.savePassword}
            </Button>
          </form>
        ))}
    </main>
  );
}
