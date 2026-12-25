"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { declareTip, clearMyTips } from "@/app/messages/actions";
import { Icon } from "@/components/Icon";

const t = getDictionary();

/**
 * Anonymous, school-pooled appreciation. The parent pays the SCHOOL's QR with
 * their bank, then records the amount here. The teacher only ever sees an
 * anonymized monthly total after the month closes — never who or when.
 */
export function TipButton({
  teacherId,
  teacherName,
  qrUrl,
  note,
  declared,
}: {
  teacherId: string;
  teacherName: string;
  qrUrl: string;
  note: string | null;
  declared: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return;
    setBusy(true);
    const res = await declareTip(teacherId, value);
    setBusy(false);
    if (res.ok) {
      setAmount("");
      router.refresh();
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex shrink-0 items-center gap-1 rounded-full bg-brand-100 px-3 py-1.5 text-sm font-semibold text-brand-700"
      >
        <Icon name="heart" /> {t.tip.button}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center"
          onClick={() => setOpen(false)}
        >
          <div
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold">
              {t.tip.title} · {teacherName}
            </h2>

            <p className="mt-2 text-sm text-stone-600">{t.tip.whatIs}</p>
            <p className="mt-2 rounded-xl bg-brand-50 p-3 text-sm text-stone-700">
              {t.tip.anonNote}
            </p>

            {/* Step 1 — pay the school QR */}
            <p className="mt-4 text-sm font-medium text-stone-700">
              {t.tip.payStep}
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrUrl}
              alt="QR"
              className="mx-auto my-3 aspect-square w-52 rounded-2xl border border-stone-200 object-contain"
            />
            {note && (
              <p className="text-center text-sm font-semibold text-stone-700">
                {note}
              </p>
            )}

            {/* Step 2 — record it */}
            <p className="mt-4 text-sm font-medium text-stone-700">
              {t.tip.declareStep}
            </p>
            <div className="mt-2 flex items-end gap-2">
              <label className="flex flex-1 flex-col gap-1.5">
                <span className="text-sm text-stone-600">
                  {t.tip.amountLabel}
                </span>
                <input
                  inputMode="numeric"
                  value={amount}
                  onChange={(e) =>
                    setAmount(e.target.value.replace(/[^0-9]/g, ""))
                  }
                  placeholder="20000"
                  className="h-12 w-full rounded-xl border border-stone-300 px-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                />
              </label>
              <button
                type="button"
                onClick={submit}
                disabled={busy || !amount}
                className="h-12 rounded-xl bg-brand-500 px-5 font-semibold text-white disabled:opacity-50"
              >
                {t.tip.declare}
              </button>
            </div>

            {declared > 0 && (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-2 text-sm">
                <span className="text-emerald-700">
                  {t.tip.thisMonth}: ₮{declared.toLocaleString()}
                </span>
                <button
                  type="button"
                  className="text-stone-500 underline"
                  onClick={async () => {
                    setBusy(true);
                    await clearMyTips(teacherId);
                    setBusy(false);
                    router.refresh();
                  }}
                >
                  {t.tip.withdraw}
                </button>
              </div>
            )}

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
