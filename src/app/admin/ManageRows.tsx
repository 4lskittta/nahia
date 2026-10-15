"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Field, SelectField } from "@/components/ui/Input";
import {
  renameClass,
  deleteClass,
  updateChild,
  deleteChild,
  setChildActive,
  unlinkParent,
  revokeInvite,
} from "./actions";

const t = getDictionary();

/** Minimal bottom-sheet dialog (mobile-first). */
function Sheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40">
      <button
        aria-label="close"
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />
      <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-white p-5 pb-8">
        <div className="mx-auto w-full max-w-md space-y-4">{children}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Class row: rename / delete
// ---------------------------------------------------------------------------
export function ClassRow({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <li className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3">
      <span className="font-medium">{name}</span>
      <button
        className="text-sm text-brand-600 underline"
        onClick={() => {
          setDraft(name);
          setError(null);
          setOpen(true);
        }}
      >
        {t.common.edit}
      </button>

      <Sheet open={open} onClose={() => setOpen(false)}>
        <h3 className="text-lg font-bold">{name}</h3>
        <Field
          label={t.admin.className}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <Button
            className="flex-1"
            disabled={busy || !draft.trim()}
            onClick={async () => {
              setBusy(true);
              await renameClass(id, draft);
              setBusy(false);
              setOpen(false);
              router.refresh();
            }}
          >
            {t.common.save}
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={async () => {
              if (!confirm(t.admin.deleteClassConfirm)) return;
              setBusy(true);
              const res = await deleteClass(id);
              setBusy(false);
              if (!res.ok) return setError(t.admin.classHasChildren);
              setOpen(false);
              router.refresh();
            }}
          >
            {t.common.delete}
          </Button>
        </div>
      </Sheet>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Child row: edit name/class/consent, unlink parents, delete
// ---------------------------------------------------------------------------
export type LinkedParent = { linkId: string; name: string };

export function ChildRow({
  id,
  name,
  className,
  classId,
  photoConsent,
  classes,
  parents,
  active = true,
}: {
  id: string;
  name: string;
  className: string;
  classId: string;
  photoConsent: boolean;
  classes: { id: string; name: string }[];
  parents: LinkedParent[];
  /** Archived children render dimmed, with Restore in place of Archive. */
  active?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draftName, setDraftName] = useState(name);
  const [draftClass, setDraftClass] = useState(classId);
  const [draftConsent, setDraftConsent] = useState(photoConsent);
  const [busy, setBusy] = useState(false);

  return (
    <li
      className={[
        "flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3",
        active ? "" : "opacity-60",
      ].join(" ")}
    >
      {/* The name opens the full record; Edit stays a separate, smaller target. */}
      <Link href={`/admin/child/${id}`} className="min-w-0 flex-1">
        <div className="font-medium">{name}</div>
        <div className="text-sm text-stone-500">
          {className}
          {parents.length === 0 && active && (
            <span className="ml-2 text-amber-700">
              · {t.admin.notJoinedYet}
            </span>
          )}
        </div>
      </Link>
      <button
        className="text-sm text-brand-600 underline"
        onClick={() => {
          setDraftName(name);
          setDraftClass(classId);
          setDraftConsent(photoConsent);
          setOpen(true);
        }}
      >
        {t.common.edit}
      </button>

      <Sheet open={open} onClose={() => setOpen(false)}>
        <h3 className="text-lg font-bold">{name}</h3>
        <Field
          label={t.admin.childName}
          value={draftName}
          onChange={(e) => setDraftName(e.target.value)}
        />
        <SelectField
          label={t.admin.selectClass}
          value={draftClass}
          onChange={(e) => setDraftClass(e.target.value)}
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <label className="flex items-center gap-2 text-sm text-stone-700">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={draftConsent}
            onChange={(e) => setDraftConsent(e.target.checked)}
          />
          {t.admin.photoConsent}
        </label>

        {/* Linked parents */}
        <div>
          <h4 className="mb-1 text-sm font-semibold text-stone-600">
            {t.admin.linkedParents}
          </h4>
          {parents.length === 0 ? (
            <p className="text-sm text-stone-500">{t.admin.noLinkedParents}</p>
          ) : (
            <ul className="space-y-1">
              {parents.map((p) => (
                <li
                  key={p.linkId}
                  className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-2 text-sm"
                >
                  <span>{p.name}</span>
                  <button
                    className="text-red-600 underline"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      await unlinkParent(p.linkId);
                      setBusy(false);
                      router.refresh();
                      setOpen(false);
                    }}
                  >
                    {t.admin.unlink}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex gap-2">
          <Button
            className="flex-1"
            disabled={busy || !draftName.trim()}
            onClick={async () => {
              setBusy(true);
              await updateChild(id, {
                fullName: draftName,
                classId: draftClass,
                photoConsent: draftConsent,
              });
              setBusy(false);
              setOpen(false);
              router.refresh();
            }}
          >
            {t.common.save}
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={async () => {
              if (active && !confirm(t.admin.archiveConfirm)) return;
              setBusy(true);
              await setChildActive(id, !active);
              setBusy(false);
              setOpen(false);
              router.refresh();
            }}
          >
            {active ? t.admin.archive : t.admin.restore}
          </Button>
        </div>

        {/* Deleting destroys attendance history, so it is the quiet option —
            for genuine mistakes (a name entered twice), not for leavers. */}
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (!confirm(t.admin.deleteChildConfirm)) return;
            setBusy(true);
            await deleteChild(id);
            setBusy(false);
            setOpen(false);
            router.refresh();
          }}
          className="w-full py-2 text-center text-sm text-red-600 underline"
        >
          {t.common.delete}
        </button>
      </Sheet>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Invite row: revoke while unused
// ---------------------------------------------------------------------------
export function InviteRow({
  id,
  code,
  roleLabel,
  used,
}: {
  id: string;
  code: string;
  roleLabel: string;
  used: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <li className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3">
      <div>
        <span className="font-mono tracking-widest">{code}</span>
        <div className="text-sm text-stone-500">
          {roleLabel} · {used ? t.admin.used : t.admin.unused}
        </div>
      </div>
      {!used && (
        <button
          className="text-sm text-red-600 underline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await revokeInvite(id);
            setBusy(false);
            router.refresh();
          }}
        >
          {t.admin.revoke}
        </button>
      )}
    </li>
  );
}
