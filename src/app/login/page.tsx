"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Input";

const t = getDictionary();

// Single screen with a login/register toggle. Auth runs in the browser via the
// Supabase client (it sets the session cookie, which the server then reads).
export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const supabase = createClient();

    const { error } =
      mode === "login"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });

    setBusy(false);
    if (error) {
      setError(
        mode === "login" ? t.auth.invalidCredentials : t.auth.genericError,
      );
      return;
    }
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

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field
          label={t.auth.email}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          label={t.auth.password}
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        {error && <p className="text-sm text-red-600">{error}</p>}

        <Button type="submit" size="lg" disabled={busy}>
          {busy
            ? t.common.loading
            : mode === "login"
              ? t.auth.loginButton
              : t.auth.registerButton}
        </Button>
      </form>

      <button
        type="button"
        onClick={() => {
          setMode(mode === "login" ? "register" : "login");
          setError(null);
        }}
        className="text-center text-sm text-brand-600 underline"
      >
        {mode === "login" ? t.auth.noAccount : t.auth.haveAccount}
      </button>
    </main>
  );
}
