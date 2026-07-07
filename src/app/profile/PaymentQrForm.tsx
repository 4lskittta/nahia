"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getDictionary } from "@/lib/i18n";
import { uploadPaymentQr } from "@/lib/photos";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Input";

const t = getDictionary();

/** Teacher uploads their personal bank QR + a label, so parents can tip. */
export function PaymentQrForm({
  teacherId,
  initialUrl,
  initialLabel,
}: {
  teacherId: string;
  initialUrl: string | null;
  initialLabel: string | null;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(initialUrl);
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState(initialLabel ?? "");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function save() {
    setBusy(true);
    setDone(false);
    const supabase = createClient();
    try {
      const patch: { payment_label: string | null; payment_qr_path?: string } = {
        payment_label: label.trim() || null,
      };
      if (file) {
        patch.payment_qr_path = await uploadPaymentQr(supabase, teacherId, file);
      }
      await supabase.from("profiles").update(patch).eq("id", teacherId);
      setDone(true);
      setFile(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
      <div>
        <h2 className="font-semibold">{t.profile.paymentQr}</h2>
        <p className="mt-0.5 text-sm text-stone-500">{t.profile.paymentQrHint}</p>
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
          <span className="text-sm">+ {t.profile.uploadQr}</span>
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
        label={t.profile.paymentLabel}
        value={label}
        onChange={(e) => {
          setLabel(e.target.value);
          setDone(false);
        }}
      />

      <Button
        onClick={save}
        disabled={busy || (!file && label.trim() === (initialLabel ?? ""))}
      >
        {busy ? t.common.saving : done ? `✓ ${t.profile.qrSaved}` : t.common.save}
      </Button>
    </section>
  );
}
