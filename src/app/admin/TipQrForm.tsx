"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getDictionary } from "@/lib/i18n";
import { uploadTipQr } from "@/lib/photos";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Input";

const t = getDictionary();

/** Admin uploads the school's single appreciation QR + a label. */
export function TipQrForm({
  kindergartenId,
  initialUrl,
  initialNote,
}: {
  kindergartenId: string;
  initialUrl: string | null;
  initialNote: string | null;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(initialUrl);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState(initialNote ?? "");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function save() {
    setBusy(true);
    setDone(false);
    const supabase = createClient();
    try {
      const patch: { tip_note: string | null; tip_qr_path?: string } = {
        tip_note: note.trim() || null,
      };
      if (file) {
        patch.tip_qr_path = await uploadTipQr(supabase, kindergartenId, file);
      }
      await supabase.from("kindergartens").update(patch).eq("id", kindergartenId);
      setDone(true);
      setFile(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
      <div>
        <h3 className="font-semibold">{t.admin.tipQr}</h3>
        <p className="mt-0.5 text-sm text-stone-500">{t.admin.tipQrHint}</p>
      </div>

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="flex aspect-square w-40 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-stone-300 bg-stone-100 text-stone-500"
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="QR" className="h-full w-full object-contain" />
        ) : (
          <span className="text-sm">+ {t.admin.uploadTipQr}</span>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            setFile(f);
            setPreview(URL.createObjectURL(f));
            setDone(false);
          }
        }}
      />

      <Field
        label={t.admin.tipLabel}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
          setDone(false);
        }}
      />

      <Button
        onClick={save}
        disabled={busy || (!file && note.trim() === (initialNote ?? ""))}
      >
        {busy ? t.common.saving : done ? "✓" : t.common.save}
      </Button>
    </div>
  );
}
