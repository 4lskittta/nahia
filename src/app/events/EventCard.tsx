"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { formatRelativeDate } from "@/lib/date";
import { rsvpEvent } from "./actions";
import { Icon } from "@/components/Icon";

const t = getDictionary();

export type EventItem = {
  id: string;
  title: string;
  body: string | null;
  date: string;
  myStatus: "yes" | "no" | null;
  isPast: boolean;
};

export function EventCard({ item }: { item: EventItem }) {
  const router = useRouter();
  const [status, setStatus] = useState(item.myStatus);
  const [busy, setBusy] = useState(false);

  async function answer(next: "yes" | "no") {
    if (busy) return;
    setStatus(next); // optimistic
    setBusy(true);
    const res = await rsvpEvent(item.id, next);
    setBusy(false);
    if (!res.ok) setStatus(item.myStatus);
    else router.refresh();
  }

  return (
    <article
      className={[
        "rounded-2xl border bg-white p-4 shadow-sm",
        item.isPast ? "border-stone-200 opacity-70" : "border-brand-200",
      ].join(" ")}
    >
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-xl">
          <Icon name="calendar" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-semibold">{item.title}</h3>
            <span className="shrink-0 text-xs font-semibold text-brand-600">
              {formatRelativeDate(item.date)}
            </span>
          </div>
          {item.body && (
            <p className="mt-1 whitespace-pre-wrap text-sm text-stone-600">
              {item.body}
            </p>
          )}
        </div>
      </div>

      {!item.isPast && (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => answer("yes")}
            className={[
              "flex-1 rounded-xl py-2 text-sm font-semibold transition-colors",
              status === "yes"
                ? "bg-emerald-500 text-white"
                : "bg-stone-100 text-stone-600",
            ].join(" ")}
          >
            ✓ {t.events.rsvpYes}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => answer("no")}
            className={[
              "flex-1 rounded-xl py-2 text-sm font-semibold transition-colors",
              status === "no"
                ? "bg-stone-500 text-white"
                : "bg-stone-100 text-stone-600",
            ].join(" ")}
          >
            {t.events.rsvpNo}
          </button>
        </div>
      )}
    </article>
  );
}
