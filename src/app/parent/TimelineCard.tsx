"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { PhotoViewer, type PhotoUrls } from "@/components/PhotoViewer";
import { markTargetSeen } from "./actions";
import type { ActivityType } from "@/types/models";
import { Icon, type IconName } from "@/components/Icon";

const t = getDictionary();

// Each activity type gets its own pastel — the feed becomes scannable at a glance.
const TYPE_META: Record<
  ActivityType,
  { icon: IconName; chip: string; label: string }
> = {
  photo: { icon: "camera", chip: "bg-violet-100", label: "text-violet-700" },
  meal: { icon: "meal", chip: "bg-orange-100", label: "text-orange-700" },
  nap: { icon: "nap", chip: "bg-indigo-100", label: "text-indigo-700" },
  note: { icon: "note", chip: "bg-teal-100", label: "text-teal-700" },
  incident: { icon: "alert", chip: "bg-amber-100", label: "text-amber-800" },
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
        "overflow-hidden rounded-2xl border bg-white shadow-sm",
        incident ? "border-amber-300" : "border-stone-200",
      ].join(" ")}
    >
      <div className="flex items-center gap-2.5 px-4 pt-3 text-sm">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg ${TYPE_META[item.type].chip}`}
        >
          <Icon name={TYPE_META[item.type].icon} className={`size-5 ${TYPE_META[item.type].label}`} />
        </span>
        <span className={`font-semibold ${TYPE_META[item.type].label}`}>
          {t.activity.types[item.type]}
          {item.showChildName && (
            <span className="text-stone-500"> · {item.childName}</span>
          )}
        </span>
        <span className="ml-auto text-stone-400">{item.time}</span>
      </div>

      {item.templateLabel && (
        <p className="px-4 pt-2 font-medium text-stone-900">
          {item.templateLabel}
        </p>
      )}
      {item.note && <p className="px-4 pt-1 text-stone-700">{item.note}</p>}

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
              className="rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white"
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
