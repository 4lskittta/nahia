"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { formatDate } from "@/lib/date";
import { saveMenuDay } from "../actions";

const t = getDictionary();

/** One editable day of the week's menu. */
export function MenuDayEditor({
  date,
  label,
  initialBody,
  isToday,
}: {
  date: string;
  label: string;
  initialBody: string;
  isToday: boolean;
}) {
  const router = useRouter();
  const [body, setBody] = useState(initialBody);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <section
      className={[
        "space-y-2 rounded-2xl border bg-white p-4 shadow-sm",
        isToday ? "border-brand-300" : "border-stone-200",
      ].join(" ")}
    >
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">{label}</h2>
        <span className="text-xs text-stone-400">{formatDate(date)}</span>
      </div>
      <textarea
        rows={3}
        value={body}
        placeholder={t.menu.dayPlaceholder}
        onChange={(e) => {
          setBody(e.target.value);
          setDone(false);
        }}
        className="w-full rounded-xl border border-stone-300 p-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
      />
      <Button
        disabled={busy || body.trim() === initialBody.trim()}
        onClick={async () => {
          setBusy(true);
          const res = await saveMenuDay(date, body);
          setBusy(false);
          if (res.ok) {
            setDone(true);
            router.refresh();
          }
        }}
      >
        {busy ? t.common.saving : done ? `✓ ${t.menu.saved}` : t.common.save}
      </Button>
    </section>
  );
}
