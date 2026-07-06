"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Input";
import {
  createDirectorInvite,
  setKindergartenStatus,
  deleteKindergarten,
} from "./actions";
import type { KindergartenStatus } from "@/types/models";

const t = getDictionary();

/** Status control buttons on each kindergarten card. */
export function StatusControls({
  kindergartenId,
  status,
}: {
  kindergartenId: string;
  status: KindergartenStatus;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function change(next: KindergartenStatus) {
    setBusy(true);
    await setKindergartenStatus(kindergartenId, next);
    setBusy(false);
    router.refresh();
  }

  async function remove() {
    if (!confirm(t.platform.deleteConfirm)) return;
    setBusy(true);
    await deleteKindergarten(kindergartenId);
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-2">
      {status !== "active" && (
        <Button size="md" disabled={busy} onClick={() => change("active")}>
          {t.platform.activate}
        </Button>
      )}
      {status !== "suspended" && (
        <Button
          size="md"
          variant="danger"
          disabled={busy}
          onClick={() => change("suspended")}
        >
          {t.platform.suspend}
        </Button>
      )}
      {status !== "trial" && (
        <Button
          size="md"
          variant="secondary"
          disabled={busy}
          onClick={() => change("trial")}
        >
          {t.platform.setTrial}
        </Button>
      )}
      <Button size="md" variant="ghost" disabled={busy} onClick={remove}>
        {t.platform.delete}
      </Button>
    </div>
  );
}

/** Director-code generator panel. */
export function DirectorCodePanel() {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setCode(null);
        setCopied(false);
        const res = await createDirectorInvite(note);
        setBusy(false);
        if (res.ok) {
          setCode(res.code);
          setNote("");
          router.refresh();
        }
      }}
      className="flex flex-col gap-3"
    >
      <Field
        label={t.platform.codeNote}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <Button type="submit" disabled={busy}>
        {t.platform.generateCode}
      </Button>

      {code && (
        <div className="rounded-xl bg-brand-50 p-3 text-center">
          <p className="text-sm text-stone-600">{t.admin.codeCreated}</p>
          <p className="my-1 text-2xl font-bold tracking-widest">{code}</p>
          <button
            type="button"
            className="text-sm text-brand-600 underline"
            onClick={() => {
              navigator.clipboard.writeText(code);
              setCopied(true);
            }}
          >
            {copied ? t.admin.copied : t.admin.copyCode}
          </button>
        </div>
      )}
    </form>
  );
}
