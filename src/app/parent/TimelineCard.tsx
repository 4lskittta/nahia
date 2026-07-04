"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { PhotoViewer, type PhotoUrls } from "@/components/PhotoViewer";
import { markTargetSeen } from "./actions";
import type { ActivityType } from "@/types/models";

const t = getDictionary();

const TYPE_EMOJI: Record<ActivityType, string> = {
  photo: "📷",
  meal: "🍚",
  nap: "😴",
  note: "📝",
  incident: "⚠️",
};

export type TimelineItem = {
  id: string;
  type: ActivityType;
  childName: string;
  showChildName: boolean;
  time: string; // HH:MM
  templateLabel: string | null;
  note: string | null;
  photos: PhotoUrls[];
  seen: boolean; // only meaningful for incidents
};

export function TimelineCard({ item }: { item: TimelineItem }) {
  const router = useRouter();
  const [seen, setSeen] = useState(item.seen);
  const [busy, setBusy] = useState(false);
  const incident = item.type === "incident";

  return (
    <article
      className={[
        "overflow-hidden rounded-2xl border bg-white",
        incident ? "border-amber-300" : "border-slate-200",
      ].join(" ")}
    >
      <div className="flex items-center gap-2 px-4 pt-3 text-sm">
        <span className="text-xl">{TYPE_EMOJI[item.type]}</span>
        <span className="font-semibold text-slate-700">
          {t.activity.types[item.type]}
          {item.showChildName && ` · ${item.childName}`}
        </span>
        <span className="ml-auto text-slate-400">{item.time}</span>
      </div>

      {item.templateLabel && (
        <p className="px-4 pt-2 font-medium text-slate-900">
          {item.templateLabel}
        </p>
      )}
      {item.note && <p className="px-4 pt-1 text-slate-700">{item.note}</p>}

      {item.photos.length > 0 && (
        <div
          className={[
            "mt-3 grid gap-0.5",
            item.photos.length === 1 ? "grid-cols-1" : "grid-cols-2",
          ].join(" ")}
        >
          {item.photos.map((photo) => (
            <PhotoViewer
              key={photo.full}
              photo={photo}
              className={[
                "w-full object-cover",
                item.photos.length === 1 ? "" : "aspect-square",
              ].join(" ")}
            />
          ))}
        </div>
      )}

      {incident ? (
        <div className="flex justify-end px-4 py-3">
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
                await markTargetSeen("incident", item.id);
                setSeen(true);
                router.refresh();
              }}
              className="rounded-lg bg-sky-500 px-3 py-1.5 text-sm font-semibold text-white"
            >
              {t.activity.markSeen}
            </button>
          )}
        </div>
      ) : (
        <div className="pb-3" />
      )}
    </article>
  );
}
