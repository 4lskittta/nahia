"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Field, SelectField } from "@/components/ui/Input";
import { createClass, addChild, createInvite } from "./actions";

const t = getDictionary();

type ClassOption = { id: string; name: string };
type ChildOption = { id: string; full_name: string };

export function AddClassForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await createClass(name);
        setBusy(false);
        setName("");
        router.refresh();
      }}
      className="flex items-end gap-2"
    >
      <Field
        label={t.admin.className}
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Button
        type="submit"
        className="shrink-0 whitespace-nowrap"
        disabled={busy || !name.trim()}
      >
        {t.admin.addClass}
      </Button>
    </form>
  );
}

export function AddChildForm({ classes }: { classes: ClassOption[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);

  if (classes.length === 0) return null;

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await addChild(name, classId, consent);
        setBusy(false);
        setName("");
        setConsent(false);
        router.refresh();
      }}
      className="flex flex-col gap-3"
    >
      <Field
        label={t.admin.childName}
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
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
      <label className="flex items-center gap-2 text-sm text-stone-700">
        <input
          type="checkbox"
          className="h-5 w-5"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        {t.admin.photoConsent}
      </label>
      <Button type="submit" disabled={busy || !name.trim() || !classId}>
        {t.admin.addChild}
      </Button>
    </form>
  );
}

export function InvitePanel({
  classes,
  kids,
}: {
  classes: ClassOption[];
  // Named `kids`, not `children`: passing a prop called `children` is what
  // react/no-children-prop flags, and it reads as JSX nesting at the call site.
  kids: ChildOption[];
}) {
  const [role, setRole] = useState<"teacher" | "parent">("teacher");
  const [classId, setClassId] = useState("");
  const [childId, setChildId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setCode(null);
    const res = await createInvite({
      role,
      classId: role === "teacher" ? classId || null : null,
      childId: role === "parent" ? childId || null : null,
      fullName: name || null,
    });
    setBusy(false);
    if (res.ok) setCode(res.code);
  }

  return (
    <form onSubmit={generate} className="flex flex-col gap-3">
      <div className="flex gap-2">
        <Button
          type="button"
          variant={role === "teacher" ? "primary" : "secondary"}
          className="flex-1"
          onClick={() => setRole("teacher")}
        >
          {t.admin.inviteTeacher}
        </Button>
        <Button
          type="button"
          variant={role === "parent" ? "primary" : "secondary"}
          className="flex-1"
          onClick={() => setRole("parent")}
        >
          {t.admin.inviteParent}
        </Button>
      </div>

      {role === "teacher" && classes.length > 0 && (
        <SelectField
          label={t.admin.forClass}
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
        >
          <option value="">—</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
      )}

      {role === "parent" && kids.length > 0 && (
        <SelectField
          label={t.admin.forChild}
          value={childId}
          onChange={(e) => setChildId(e.target.value)}
        >
          <option value="">—</option>
          {kids.map((c) => (
            <option key={c.id} value={c.id}>
              {c.full_name}
            </option>
          ))}
        </SelectField>
      )}

      <Field
        label={t.auth.fullName}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />

      <Button type="submit" disabled={busy}>
        {t.admin.generateCode}
      </Button>

      {code && (
        <div className="rounded-xl bg-brand-50 p-3 text-center">
          <p className="text-sm text-stone-600">{t.admin.codeCreated}</p>
          <p className="my-1 text-2xl font-bold tracking-widest">{code}</p>
          <button
            type="button"
            className="text-sm text-brand-600 underline"
            onClick={() => {
              navigator.clipboard.writeText(code);
              setCopied(true);
            }}
          >
            {copied ? t.admin.copied : t.admin.copyCode}
          </button>
        </div>
      )}
    </form>
  );
}
