"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { submitAbsenceNotice } from "./actions";
import type { AbsenceReason } from "@/types/models";
import { Icon, type IconName } from "@/components/Icon";

const t = getDictionary();

const REASONS: { value: AbsenceReason; icon: IconName; label: string }[] = [
  { value: "sick", icon: "sick", label: t.absence.reasons.sick },
  { value: "family", icon: "home", label: t.absence.reasons.family },
  { value: "travel", icon: "car", label: t.absence.reasons.travel },
  { value: "other", icon: "note", label: t.absence.reasons.other },
];

/**
 * Two taps for the common case: pick Өнөөдөр/Маргааш, pick a reason, send.
 * Everything else (other date, note, which child) only appears when needed.
 */
export function AbsenceForm({
  kids,
  today,
  tomorrow,
}: {
  kids: { id: string; name: string }[];
  today: string;
  tomorrow: string;
}) {
  const router = useRouter();
  const [childId, setChildId] = useState(kids[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [reason, setReason] = useState<AbsenceReason>("sick");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit() {
    if (busy || !childId) return;
    setBusy(true);
    setError(null);
    const res = await submitAbsenceNotice(childId, date, reason, note);
    setBusy(false);
    if (!res.ok) return setError(res.error ?? t.absence.genericError);
    setDone(true);
    setNote("");
    router.refresh();
    setTimeout(() => setDone(false), 2500);
  }

  return (
    <div className="space-y-5">
      {/* Which child — only when there is a choice to make */}
      {kids.length > 1 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-stone-500">
            {t.absence.chooseChild}
          </h2>
          <div className="flex flex-wrap gap-2">
            {kids.map((c) => (
              <Chip
                key={c.id}
                active={childId === c.id}
                onClick={() => setChildId(c.id)}
              >
                {c.name}
              </Chip>
            ))}
          </div>
        </section>
      )}

      {/* When */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-stone-500">
          {t.absence.date}
        </h2>
        <div className="flex flex-wrap gap-2">
          <Chip active={date === today} onClick={() => setDate(today)}>
            {t.absence.today}
          </Chip>
          <Chip active={date === tomorrow} onClick={() => setDate(tomorrow)}>
            {t.absence.tomorrow}
          </Chip>
        </div>
        <input
          type="date"
          value={date}
          min={today}
          onChange={(e) => setDate(e.target.value)}
          className="h-12 w-full rounded-xl border border-stone-300 bg-white px-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
        />
      </section>

      {/* Why */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-stone-500">
          {t.absence.reason}
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {REASONS.map((r) => (
            <Chip
              key={r.value}
              active={reason === r.value}
              onClick={() => setReason(r.value)}
              full
            >
              <Icon name={r.icon} /> {r.label}
            </Chip>
          ))}
        </div>
      </section>

      {/* Optional detail */}
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-stone-700">
          {t.absence.note}
        </span>
        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t.absence.notePlaceholder}
          className="w-full rounded-xl border border-stone-300 bg-white p-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
        />
      </label>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {done && (
        <p className="text-center text-sm font-semibold text-emerald-600">
          ✓ {t.absence.saved}
        </p>
      )}

      <Button
        className="w-full"
        size="lg"
        onClick={submit}
        disabled={busy || !childId}
      >
        {busy ? t.common.loading : t.absence.submit}
      </Button>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
  full,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "min-h-12 rounded-xl border px-4 py-2 text-base leading-snug font-medium transition-colors active:scale-[0.98]",
        full ? "w-full" : "",
        active
          ? "border-brand-500 bg-brand-500 text-white"
          : "border-stone-300 bg-white text-stone-700",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
