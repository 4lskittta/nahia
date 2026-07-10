"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Input";
import { createEvent, deleteEvent } from "../actions";

const t = getDictionary();

export function NewEventForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const res = await createEvent(title, date, body);
        setBusy(false);
        if (res.ok) {
          setTitle("");
          setDate("");
          setBody("");
          router.refresh();
        }
      }}
      className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4"
    >
      <h3 className="font-semibold">{t.events.newEvent}</h3>
      <Field
        label={t.events.titleLabel}
        required
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <Field
        label={t.events.dateLabel}
        type="date"
        required
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
      <label className="flex w-full flex-col gap-1.5">
        <span className="text-sm font-medium text-stone-700">
          {t.events.bodyLabel}
        </span>
        <textarea
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="w-full rounded-xl border border-stone-300 p-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
        />
      </label>
      <Button type="submit" className="w-full" disabled={busy || !title.trim() || !date}>
        {busy ? t.common.saving : t.events.create}
      </Button>
    </form>
  );
}

export function DeleteEventButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className="text-sm text-red-600 underline"
      onClick={async () => {
        if (!confirm(t.events.deleteConfirm)) return;
        setBusy(true);
        await deleteEvent(id);
        setBusy(false);
        router.refresh();
      }}
    >
      {t.common.delete}
    </button>
  );
}
