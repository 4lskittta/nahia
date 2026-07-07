"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { setTipsEnabled } from "./actions";

const t = getDictionary();

/** iOS-style on/off switch for the kindergarten's appreciation feature. */
export function TipsToggle({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (busy) return;
    const next = !on;
    setOn(next); // optimistic
    setBusy(true);
    const res = await setTipsEnabled(next);
    setBusy(false);
    if (!res.ok) setOn(!next);
    else router.refresh();
  }

  return (
    <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4">
      <span className="pr-3 text-sm font-medium text-stone-700">
        {t.admin.tipsToggle}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={toggle}
        disabled={busy}
        className={[
          "relative h-7 w-12 shrink-0 rounded-full transition-colors",
          on ? "bg-brand-500" : "bg-stone-300",
        ].join(" ")}
      >
        <span
          className={[
            "absolute top-1 h-5 w-5 rounded-full bg-white transition-all",
            on ? "left-6" : "left-1",
          ].join(" ")}
        />
      </button>
    </div>
  );
}
