"use client";

import { useState } from "react";
import { startThread } from "@/app/messages/actions";

/** One tappable row that opens (or creates) the thread. */
export function StartThreadButton({
  teacherId,
  parentId,
  childId,
  label,
  sublabel,
}: {
  teacherId: string;
  parentId: string;
  childId: string;
  label: string;
  sublabel: string;
}) {
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const res = await startThread(teacherId, parentId, childId);
        // On success startThread redirects; we only get here on error.
        if (res?.error) setBusy(false);
      }}
      className="w-full rounded-2xl border border-stone-200 bg-white p-4 text-left hover:border-brand-400 disabled:opacity-50"
    >
      <div className="font-semibold">{label}</div>
      <div className="text-sm text-stone-500">{sublabel}</div>
    </button>
  );
}
