"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { promoteClass } from "../actions";

const t = getDictionary();

const GRADUATE = "__graduate__";

/** One class: choose where its children go, then move them in a single action. */
export function RolloverForm({
  cls,
  count,
  others,
}: {
  cls: { id: string; name: string };
  count: number;
  others: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);

  async function apply() {
    if (!target || busy) return;
    const graduating = target === GRADUATE;
    const targetName = graduating
      ? t.rollover.graduate
      : (others.find((o) => o.id === target)?.name ?? "");

    const message = graduating
      ? t.rollover.graduateConfirm.replace("{count}", String(count))
      : t.rollover.confirm
          .replace("{count}", String(count))
          .replace("{target}", targetName);
    if (!confirm(message)) return;

    setBusy(true);
    const res = await promoteClass(cls.id, graduating ? null : target);
    setBusy(false);
    if (res.ok) {
      setDone(res.count);
      setTarget("");
      router.refresh();
    }
  }

  return (
    <li className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex items-baseline justify-between">
        <span className="font-semibold">{cls.name}</span>
        <span className="text-sm text-stone-500">
          {count} {t.rollover.children}
        </span>
      </div>

      {count === 0 ? (
        <p className="mt-2 text-sm text-stone-400">{t.rollover.empty}</p>
      ) : (
        <div className="mt-3 flex gap-2">
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="h-12 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
          >
            <option value="">{t.rollover.choose}</option>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
            <option value={GRADUATE}>🎓 {t.rollover.graduate}</option>
          </select>
          <Button onClick={apply} disabled={busy || !target}>
            {busy ? t.common.loading : t.rollover.apply}
          </Button>
        </div>
      )}

      {done !== null && (
        <p className="mt-2 text-sm font-semibold text-emerald-600">
          ✓ {done} {t.rollover.done}
        </p>
      )}
    </li>
  );
}
