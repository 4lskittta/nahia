"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Input";
import { updateChildHealth } from "../../actions";
import { Icon } from "@/components/Icon";

const t = getDictionary();

export function HealthForm({
  childId,
  initial,
}: {
  childId: string;
  initial: {
    birthday: string | null;
    allergies: string | null;
    medical_notes: string | null;
    emergency_phone: string | null;
  };
}) {
  const router = useRouter();
  const [birthday, setBirthday] = useState(initial.birthday ?? "");
  const [allergies, setAllergies] = useState(initial.allergies ?? "");
  const [medical, setMedical] = useState(initial.medical_notes ?? "");
  const [phone, setPhone] = useState(initial.emergency_phone ?? "");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setDone(false);
        const res = await updateChildHealth(childId, {
          birthday: birthday || null,
          allergies,
          medicalNotes: medical,
          emergencyPhone: phone,
        });
        setBusy(false);
        if (res.ok) {
          setDone(true);
          router.refresh();
        }
      }}
      className="space-y-4"
    >
      <p className="rounded-xl bg-brand-50 p-3 text-sm text-stone-700">
        <Icon name="info" /> {t.childInfo.hint}
      </p>

      <Field
        label={t.childInfo.birthday}
        type="date"
        value={birthday}
        onChange={(e) => {
          setBirthday(e.target.value);
          setDone(false);
        }}
      />
      <Field
        label={t.childInfo.allergies}
        placeholder={t.childInfo.allergiesPlaceholder}
        value={allergies}
        onChange={(e) => {
          setAllergies(e.target.value);
          setDone(false);
        }}
      />
      <label className="flex w-full flex-col gap-1.5">
        <span className="text-sm font-medium text-stone-700">
          {t.childInfo.medicalNotes}
        </span>
        <textarea
          rows={3}
          placeholder={t.childInfo.medicalPlaceholder}
          value={medical}
          onChange={(e) => {
            setMedical(e.target.value);
            setDone(false);
          }}
          className="w-full rounded-xl border border-stone-300 p-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
        />
      </label>
      <Field
        label={t.childInfo.emergencyPhone}
        type="tel"
        inputMode="tel"
        value={phone}
        onChange={(e) => {
          setPhone(e.target.value);
          setDone(false);
        }}
      />

      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? t.common.saving : done ? `✓ ${t.childInfo.saved}` : t.common.save}
      </Button>
    </form>
  );
}
