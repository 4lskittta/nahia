"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Input";
import { LogoutButton } from "@/components/LogoutButton";

const t = getDictionary();

// After signup a user has no profile yet. Here they either create a kindergarten
// (director) or redeem an invite code (teacher/parent). Both call SECURITY
// DEFINER RPCs that create the profile + links.
export default function OnboardingPage() {
  const router = useRouter();
  const [path, setPath] = useState<"choose" | "director" | "invite">("choose");

  if (path === "choose") {
    return (
      <Shell title={t.onboarding.title}>
        <p className="text-stone-600">{t.onboarding.choosePath}</p>
        <div className="flex flex-col gap-3">
          <ChoiceCard
            title={t.onboarding.directorPath}
            desc={t.onboarding.directorDesc}
            onClick={() => setPath("director")}
          />
          <ChoiceCard
            title={t.onboarding.invitePath}
            desc={t.onboarding.inviteDesc}
            onClick={() => setPath("invite")}
          />
        </div>
      </Shell>
    );
  }

  return path === "director" ? (
    <DirectorForm router={router} onBack={() => setPath("choose")} />
  ) : (
    <InviteForm router={router} onBack={() => setPath("choose")} />
  );
}

type Router = ReturnType<typeof useRouter>;

function DirectorForm({ router, onBack }: { router: Router; onBack: () => void }) {
  const [code, setCode] = useState("");
  const [kgName, setKgName] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();
    // Requires a director code issued by the platform — no open signup.
    const { error } = await supabase.rpc("create_kindergarten", {
      p_code: code,
      p_name: kgName,
      p_admin_name: name,
    });
    setBusy(false);
    if (error) return setError(t.onboarding.invalidDirectorCode);
    router.replace("/");
    router.refresh();
  }

  return (
    <Shell title={t.onboarding.directorPath} onBack={onBack}>
      <p className="text-sm text-stone-600">{t.onboarding.directorDesc}</p>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field
          label={t.onboarding.directorCode}
          required
          autoCapitalize="characters"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
        <Field
          label={t.onboarding.kindergartenName}
          required
          value={kgName}
          onChange={(e) => setKgName(e.target.value)}
        />
        <Field
          label={t.onboarding.yourName}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? t.common.saving : t.onboarding.createButton}
        </Button>
      </form>
    </Shell>
  );
}

function InviteForm({ router, onBack }: { router: Router; onBack: () => void }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.rpc("redeem_invite", {
      p_code: code,
      p_full_name: name,
    });
    setBusy(false);
    if (error) return setError(t.onboarding.invalidInvite);
    router.replace("/");
    router.refresh();
  }

  return (
    <Shell title={t.onboarding.invitePath} onBack={onBack}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field
          label={t.onboarding.inviteCode}
          required
          autoCapitalize="characters"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
        <Field
          label={t.onboarding.yourName}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? t.common.saving : t.onboarding.joinButton}
        </Button>
      </form>
    </Shell>
  );
}

function Shell({
  title,
  children,
  onBack,
}: {
  title: string;
  children: React.ReactNode;
  onBack?: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6">
      {onBack && (
        <button
          onClick={onBack}
          className="self-start text-sm text-brand-600 underline"
        >
          ← {t.common.back}
        </button>
      )}
      <h1 className="text-2xl font-bold">{title}</h1>
      {children}
      <div className="text-center">
        <LogoutButton />
      </div>
    </main>
  );
}

function ChoiceCard({
  title,
  desc,
  onClick,
}: {
  title: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="rounded-2xl border border-stone-300 bg-white p-4 text-left hover:border-brand-400"
    >
      <div className="font-semibold text-stone-900">{title}</div>
      <div className="mt-1 text-sm text-stone-600">{desc}</div>
    </button>
  );
}
