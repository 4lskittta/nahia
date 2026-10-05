"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { formatRelativeDate } from "@/lib/date";
import { cancelAbsenceNotice } from "./actions";
import type { AbsenceReason } from "@/types/models";

const t = getDictionary();

const REASON_LABEL: Record<AbsenceReason, string> = {
  sick: t.absence.reasons.sick,
  family: t.absence.reasons.family,
  travel: t.absence.reasons.travel,
  other: t.absence.reasons.other,
};

/** One filed notice, with a way to take it back if plans change. */
export function NoticeRow({
  id,
  date,
  reason,
  note,
  childName,
  showChildName,
}: {
  id: string;
  date: string;
  reason: AbsenceReason;
  note: string | null;
  childName: string;
  showChildName: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function cancel() {
    if (busy || !confirm(t.absence.cancelConfirm)) return;
    setBusy(true);
    const res = await cancelAbsenceNotice(id);
    setBusy(false);
    if (res.ok) router.refresh();
  }

  return (
    <li
      className={[
        "flex items-start gap-3 rounded-2xl border border-stone-200 bg-white p-3",
        busy ? "opacity-50" : "",
      ].join(" ")}
    >
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">
          {formatRelativeDate(date)}
          {showChildName && (
            <span className="font-normal text-stone-500"> · {childName}</span>
          )}
        </div>
        <div className="text-sm text-stone-600">{REASON_LABEL[reason]}</div>
        {note && <div className="text-xs text-stone-500">{note}</div>}
      </div>
      <button
        type="button"
        onClick={cancel}
        disabled={busy}
        className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-red-600 active:bg-red-50"
      >
        {t.absence.cancelNotice}
      </button>
    </li>
  );
}
