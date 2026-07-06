"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getDictionary } from "@/lib/i18n";
import { uploadActivityPhoto, uploadIncidentPhoto } from "@/lib/photos";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/Button";
import type { ActivityType } from "@/types/models";

const t = getDictionary();

const TYPES: { key: ActivityType; emoji: string }[] = [
  { key: "photo", emoji: "📷" },
  { key: "meal", emoji: "🍚" },
  { key: "nap", emoji: "😴" },
  { key: "note", emoji: "📝" },
  { key: "incident", emoji: "⚠️" },
];

// Types where attaching a photo makes sense.
const PHOTO_TYPES: ActivityType[] = ["photo", "meal", "incident"];

type Child = { id: string; full_name: string; photo_consent: boolean };

// The one flow a teacher learns: type → children → (note/photo) → save.
export function LogForm({
  classId,
  kindergartenId,
  profileId,
  childrenList,
  templates,
}: {
  classId: string;
  kindergartenId: string;
  profileId: string;
  childrenList: Child[];
  templates: { id: string; label: string }[];
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<ActivityType | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<{ file: File; preview: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Group photos respect the per-child consent flag set at enrollment.
  const consentMatters = type === "photo";
  const selectable = consentMatters
    ? childrenList.filter((c) => c.photo_consent)
    : childrenList;
  const selectableIds = new Set(selectable.map((c) => c.id));
  const allSelected = selectable.length > 0 && selectable.every((c) => selected.has(c.id));

  function pickType(next: ActivityType) {
    setType(next);
    if (next === "photo") {
      // Re-filter the selection if consent rules changed.
      setSelected((prev) => {
        const ok = new Set<string>();
        for (const id of prev) {
          const child = childrenList.find((c) => c.id === id);
          if (child?.photo_consent) ok.add(id);
        }
        return ok;
      });
    } else if (next === "meal" || next === "nap") {
      // Meals/naps are almost always whole-class → Бүгд preselected (one tap saved).
      setSelected(new Set(childrenList.map((c) => c.id)));
    } else if (next === "incident") {
      // Incidents are private and usually about ONE child — never inherit a
      // whole-class selection from a previous type. Force a deliberate choice.
      setSelected(new Set());
    }
  }

  function toggleChild(id: string) {
    if (!selectableIds.has(id)) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const template = templates.find((x) => x.id === templateId);
  const canSave =
    !!type &&
    selected.size > 0 &&
    (type !== "incident" || !!template) &&
    (type !== "note" || note.trim().length > 0) &&
    (type !== "photo" || photos.length > 0);

  async function save() {
    if (!canSave || !type) return;
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const kids = [...selected];

    try {
      // Photos: routine types share ONE class-bucket upload per photo;
      // incidents get private copies per child (parents may only read their
      // own child's folder).
      const pathsByChild = new Map<string, string[]>();
      const sharedPaths: string[] = [];
      if (photos.length > 0) {
        setStatus(t.activity.uploading);
        if (type === "incident") {
          for (const childId of kids) {
            const paths: string[] = [];
            for (const p of photos) {
              paths.push(await uploadIncidentPhoto(supabase, childId, p.file));
            }
            pathsByChild.set(childId, paths);
          }
        } else {
          for (const p of photos) {
            sharedPaths.push(await uploadActivityPhoto(supabase, classId, p.file));
          }
        }
      }

      setStatus(t.common.saving);
      const batchId = crypto.randomUUID();
      const rows = kids.map((childId) => ({
        kindergarten_id: kindergartenId,
        class_id: classId,
        child_id: childId,
        type,
        note: note.trim() || null,
        photo_paths: pathsByChild.get(childId) ?? sharedPaths,
        template_id: type === "incident" ? (template?.id ?? null) : null,
        template_label: type === "incident" ? (template?.label ?? null) : null,
        batch_id: batchId,
        created_by: profileId,
      }));

      const { error } = await supabase.from("activities").insert(rows);
      if (error) throw error;

      router.push("/teacher?saved=1");
      router.refresh();
    } catch {
      setError(t.common.error);
      setBusy(false);
      setStatus(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* 1 — what */}
      <section>
        <h2 className="mb-2 text-sm font-semibold text-stone-600">
          {t.activity.chooseType}
        </h2>
        <div className="grid grid-cols-5 gap-2">
          {TYPES.map((x) => (
            <button
              key={x.key}
              type="button"
              onClick={() => pickType(x.key)}
              className={[
                "flex flex-col items-center gap-1 rounded-2xl border p-2 transition-colors",
                type === x.key
                  ? "border-brand-500 bg-brand-50"
                  : "border-stone-200 bg-white",
              ].join(" ")}
            >
              <span className="text-2xl">{x.emoji}</span>
              <span className="text-[11px] text-stone-600">
                {t.activity.types[x.key]}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 2 — who */}
      {type && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-stone-600">
              {t.activity.chooseChildren}
            </h2>
            <button
              type="button"
              onClick={() =>
                setSelected(
                  allSelected ? new Set() : new Set(selectable.map((c) => c.id)),
                )
              }
              className={[
                "rounded-full px-3 py-1 text-sm font-semibold",
                allSelected ? "bg-brand-500 text-white" : "bg-stone-200 text-stone-700",
              ].join(" ")}
            >
              {t.activity.all}
            </button>
          </div>
          <ul className="grid grid-cols-2 gap-2">
            {childrenList.map((child) => {
              const disabled = consentMatters && !child.photo_consent;
              const on = selected.has(child.id);
              return (
                <li key={child.id}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleChild(child.id)}
                    className={[
                      "flex w-full items-center gap-2 rounded-2xl border p-3 text-left transition-colors",
                      disabled
                        ? "border-stone-100 bg-stone-50 opacity-40"
                        : on
                          ? "border-brand-500 bg-brand-50"
                          : "border-stone-200 bg-white",
                    ].join(" ")}
                  >
                    <Avatar name={child.full_name} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {child.full_name}
                    </span>
                    {on && <span className="text-brand-500">✓</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* 3 — incident template */}
      {type === "incident" && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-stone-600">
            {t.incident.chooseTemplate}
          </h2>
          <ul className="space-y-2">
            {templates.map((tpl) => (
              <li key={tpl.id}>
                <button
                  type="button"
                  onClick={() => setTemplateId(tpl.id)}
                  className={[
                    "w-full rounded-2xl border p-3 text-left transition-colors",
                    templateId === tpl.id
                      ? "border-brand-500 bg-brand-50 font-semibold"
                      : "border-stone-200 bg-white",
                  ].join(" ")}
                >
                  {tpl.label}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 rounded-xl bg-amber-50 p-2 text-xs text-amber-800">
            🔒 {t.incident.private}
          </p>
        </section>
      )}

      {/* 4 — note */}
      {type && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-stone-600">
            {type === "incident" ? t.incident.optionalNote : t.activity.note}
          </h2>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.activity.notePlaceholder}
            rows={2}
            className="w-full rounded-xl border border-stone-300 p-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
          />
        </section>
      )}

      {/* 5 — photos (up to 5 per post) */}
      {type && PHOTO_TYPES.includes(type) && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-stone-600">
            {t.common.photo}
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {photos.map((p, i) => (
              <button
                key={p.preview}
                type="button"
                onClick={() =>
                  setPhotos((prev) => prev.filter((_, idx) => idx !== i))
                }
                className="relative aspect-square overflow-hidden rounded-xl"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.preview} alt="" className="h-full w-full object-cover" />
                <span className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-sm text-white">
                  ×
                </span>
              </button>
            ))}
            {photos.length < 5 && (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="flex aspect-square items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-100 text-3xl text-stone-400"
              >
                +
              </button>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              setPhotos((prev) =>
                [
                  ...prev,
                  ...files.map((file) => ({
                    file,
                    preview: URL.createObjectURL(file),
                  })),
                ].slice(0, 5),
              );
              e.target.value = "";
            }}
          />
        </section>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      {/* Sticky save */}
      <div className="fixed inset-x-0 bottom-0 border-t border-stone-200 bg-white p-4">
        <div className="mx-auto flex w-full max-w-md items-center gap-3">
          <span className="text-sm text-stone-500">
            {selected.size} {t.activity.selectedCount}
          </span>
          <Button
            className="flex-1"
            size="lg"
            onClick={save}
            disabled={!canSave || busy}
          >
            {busy ? (status ?? t.common.saving) : t.activity.save}
          </Button>
        </div>
      </div>
    </div>
  );
}
