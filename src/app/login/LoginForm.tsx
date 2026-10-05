"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Input";

const t = getDictionary();

type Mode = "login" | "register" | "forgot";

// Single screen with login / register / forgot-password modes. Auth runs in the
// browser via the Supabase client (it sets the session cookie, which the server
// then reads).
//
// `linkError` arrives from the server page rather than the search-params
// hook: that hook would force a streaming boundary here, leaving the screen
// blank until JS loads — the opposite of what a parent on a slow phone needs.
export function LoginForm({ linkError }: { linkError: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    // Bounced back from /auth/callback with a dead recovery link.
    linkError ? t.auth.resetLinkInvalid : null,
  );
  const [busy, setBusy] = useState(false);
  // Terminal states: the mail is out, nothing more to do on this screen.
  const [sentReset, setSentReset] = useState(false);
  const [needsConfirm, setNeedsConfirm] = useState(false);

  function switchTo(next: Mode) {
    setMode(next);
    setError(null);
    setSentReset(false);
    setNeedsConfirm(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const supabase = createClient();

    if (mode === "forgot") {
      // The link lands on /auth/callback, which trades the code for a session
      // and forwards to /reset.
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset`,
      });
      setBusy(false);
      // Deliberately shown even on error: never reveal whether an address is
      // registered.
      if (error) console.error(error);
      setSentReset(true);
      return;
    }

    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      setBusy(false);
      if (error) return setError(t.auth.invalidCredentials);
      router.replace("/");
      router.refresh();
      return;
    }

    // Register. If email confirmation is ON in Supabase, signUp returns no
    // session — the user must click the mailed link before they can sign in.
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/`,
      },
    });
    setBusy(false);
    if (error) return setError(t.auth.genericError);
    if (!data.session) return setNeedsConfirm(true);

    // Send them to "/", which routes by profile (or to onboarding if new).
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6">
      <div className="flex flex-col items-center gap-3">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-400 to-brand-600 text-3xl shadow-lg shadow-brand-500/30">
          🌱
        </div>
        <h1 className="text-center text-2xl font-bold">{t.common.appName}</h1>
      </div>

      {needsConfirm ? (
        <div className="flex flex-col gap-4 text-center">
          <p className="text-lg font-semibold">✉️ {t.auth.confirmEmailTitle}</p>
          <p className="text-sm text-stone-600">
            {t.auth.confirmEmailBody.replace("{email}", email)}
          </p>
          <Button size="lg" variant="secondary" onClick={() => switchTo("login")}>
            {t.auth.backToLogin}
          </Button>
        </div>
      ) : sentReset ? (
        <div className="flex flex-col gap-4 text-center">
          <p className="text-lg font-semibold">✉️ {t.auth.resetSent}</p>
          <p className="text-sm text-stone-600">{t.auth.resetSentBody}</p>
          <Button size="lg" variant="secondary" onClick={() => switchTo("login")}>
            {t.auth.backToLogin}
          </Button>
        </div>
      ) : (
        <>
          {mode === "forgot" && (
            <p className="text-center text-sm text-stone-600">
              {t.auth.resetHint}
            </p>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Field
              label={t.auth.email}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {mode !== "forgot" && (
              <Field
                label={t.auth.password}
                type="password"
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            )}

            {error && <p className="text-sm text-red-600">{error}</p>}

            <Button type="submit" size="lg" disabled={busy}>
              {busy
                ? t.common.loading
                : mode === "login"
                  ? t.auth.loginButton
                  : mode === "register"
                    ? t.auth.registerButton
                    : t.auth.sendResetLink}
            </Button>
          </form>

          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => switchTo(mode === "login" ? "register" : "login")}
              className="text-center text-sm text-brand-600 underline"
            >
              {mode === "login" ? t.auth.noAccount : t.auth.haveAccount}
            </button>
            {mode !== "forgot" && (
              <button
                type="button"
                onClick={() => switchTo("forgot")}
                className="text-center text-sm text-stone-500 underline"
              >
                {t.auth.forgotPassword}
              </button>
            )}
          </div>
        </>
      )}
    </main>
  );
}
