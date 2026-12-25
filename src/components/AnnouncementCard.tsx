"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { formatDate } from "@/lib/date";
import { markTargetSeen } from "@/app/parent/actions";
import { Icon } from "@/components/Icon";

const t = getDictionary();

export type AnnouncementItem = {
  id: string;
  title: string;
  body: string | null;
  date: string;
  seen: boolean;
};

export function AnnouncementCard({ item }: { item: AnnouncementItem }) {
  const router = useRouter();
  const [seen, setSeen] = useState(item.seen);
  const [busy, setBusy] = useState(false);

  return (
    <article
      className={[
        "rounded-2xl border bg-white p-4",
        seen ? "border-stone-200" : "border-brand-300 bg-brand-50",
      ].join(" ")}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-semibold"><Icon name="announcement" /> {item.title}</h3>
        <span className="shrink-0 text-xs text-stone-400">
          {formatDate(item.date)}
        </span>
      </div>
      {item.body && (
        <p className="mt-1 whitespace-pre-wrap text-sm text-stone-700">
          {item.body}
        </p>
      )}
      <div className="mt-2 flex justify-end">
        {seen ? (
          <span className="text-sm font-semibold text-emerald-600">
            ✓ {t.activity.seen}
          </span>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await markTargetSeen("announcement", item.id);
              setSeen(true);
              router.refresh();
            }}
            className="rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white"
          >
            {t.activity.markSeen}
          </button>
        )}
      </div>
    </article>
  );
}
