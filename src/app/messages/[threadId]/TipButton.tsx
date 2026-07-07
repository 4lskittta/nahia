"use client";

import { useState } from "react";
import { getDictionary } from "@/lib/i18n";

const t = getDictionary();

/** Shows the teacher's payment QR fullscreen; the parent scans it with their
 *  own bank app. The platform never touches the money. */
export function TipButton({
  teacherName,
  qrUrl,
  label,
}: {
  teacherName: string;
  qrUrl: string;
  label: string | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex shrink-0 items-center gap-1 rounded-full bg-brand-100 px-3 py-1.5 text-sm font-semibold text-brand-700"
      >
        💛 {t.tip.button}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold">{t.tip.title}</h2>
            <p className="mt-1 text-sm text-stone-500">{teacherName}</p>

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrUrl}
              alt="QR"
              className="mx-auto my-4 aspect-square w-56 rounded-2xl border border-stone-200 object-contain"
            />

            {label && (
              <p className="font-semibold text-stone-700">{label}</p>
            )}
            <p className="mt-2 text-sm text-stone-500">{t.tip.instruction}</p>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mt-5 w-full rounded-xl bg-stone-100 py-3 font-semibold text-stone-700"
            >
              {t.common.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
