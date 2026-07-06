"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Input";
import { postAnnouncement } from "../actions";

const t = getDictionary();

export function AnnouncementForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const res = await postAnnouncement(title, body);
        setBusy(false);
        if (res.ok) {
          setTitle("");
          setBody("");
          router.refresh();
        }
      }}
      className="flex flex-col gap-3"
    >
      <Field
        label={t.announcement.titleLabel}
        required
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <label className="flex w-full flex-col gap-1.5">
        <span className="text-sm font-medium text-stone-700">
          {t.announcement.bodyLabel}
        </span>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={4}
          className="w-full rounded-xl border border-stone-300 p-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
        />
      </label>
      <Button type="submit" size="lg" disabled={busy || !title.trim()}>
        {busy ? t.common.saving : t.announcement.post}
      </Button>
    </form>
  );
}
