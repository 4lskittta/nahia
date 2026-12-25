"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { SelectField } from "@/components/ui/Input";
import { bulkAddChildren } from "./actions";
import { Icon } from "@/components/Icon";

const t = getDictionary();

/** Paste a name list from Excel/notes → the whole class is created at once. */
export function BulkAddChildren({
  classes,
}: {
  classes: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [names, setNames] = useState("");
  const [consent, setConsent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<number | null>(null);

  if (classes.length === 0) return null;

  return (
    <>
      <Button
        variant="secondary"
        className="w-full"
        onClick={() => {
          setAdded(null);
          setOpen(true);
        }}
      >
        <Icon name="list" /> {t.admin.bulkAdd}
      </Button>

      {open && (
        <div className="fixed inset-0 z-40">
          <button
            aria-label="close"
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-white p-5 pb-8">
            <div className="mx-auto w-full max-w-md space-y-4">
              <h3 className="text-lg font-bold">{t.admin.bulkAdd}</h3>
              <SelectField
                label={t.admin.selectClass}
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectField>
              <label className="flex w-full flex-col gap-1.5">
                <span className="text-sm font-medium text-stone-700">
                  {t.admin.bulkNamesLabel}
                </span>
                <textarea
                  value={names}
                  onChange={(e) => setNames(e.target.value)}
                  rows={8}
                  placeholder={"Тэмүүлэн\nАнужин\nБилгүүн"}
                  className="w-full rounded-xl border border-stone-300 p-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-stone-700">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                {t.admin.photoConsent}
              </label>

              {added !== null && (
                <p className="text-sm font-semibold text-emerald-600">
                  ✓ {added} {t.admin.bulkAdded}
                </p>
              )}

              <Button
                className="w-full"
                size="lg"
                disabled={busy || !names.trim() || !classId}
                onClick={async () => {
                  setBusy(true);
                  const res = await bulkAddChildren(classId, names, consent);
                  setBusy(false);
                  if (res.ok) {
                    setAdded(res.count);
                    setNames("");
                    router.refresh();
                  }
                }}
              >
                {busy ? t.common.saving : t.admin.bulkAddButton}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
