"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Input";

const t = getDictionary();

/** Edit your own display name (RLS: profiles_update_own). */
export function NameForm({ initialName }: { initialName: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setDone(false);
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          await supabase
            .from("profiles")
            .update({ full_name: name.trim() })
            .eq("id", user.id);
          setDone(true);
          router.refresh();
        }
        setBusy(false);
      }}
      className="flex items-end gap-2"
    >
      <Field
        label={t.auth.fullName}
        required
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setDone(false);
        }}
      />
      <Button
        type="submit"
        className="shrink-0 whitespace-nowrap"
        disabled={busy || !name.trim()}
      >
        {done ? "✓" : t.common.save}
      </Button>
    </form>
  );
}

/** Set a new password via Supabase Auth. */
export function PasswordForm() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setDone(false);
        setError(false);
        const { error } = await createClient().auth.updateUser({ password });
        setBusy(false);
        if (error) return setError(true);
        setPassword("");
        setDone(true);
      }}
      className="flex flex-col gap-2"
    >
      <div className="flex items-end gap-2">
        <Field
          label={t.profile.newPassword}
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setDone(false);
          }}
        />
        <Button
          type="submit"
          className="shrink-0 whitespace-nowrap"
          disabled={busy || password.length < 6}
        >
          {t.profile.changePassword}
        </Button>
      </div>
      {done && (
        <p className="text-sm font-medium text-emerald-600">
          ✓ {t.profile.passwordUpdated}
        </p>
      )}
      {error && <p className="text-sm text-red-600">{t.common.error}</p>}
    </form>
  );
}
