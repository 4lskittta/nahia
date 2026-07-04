"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { formatDate } from "@/lib/date";
import { markNotificationRead } from "./actions";

const t = getDictionary();

export type Alert = {
  id: string;
  type: "attendance_absent" | "incident";
  childName: string;
  date: string;
};

export function AlertList({ alerts }: { alerts: Alert[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (alerts.length === 0) return null;

  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold text-red-600">{t.alerts.title}</h2>
      {alerts.map((a) => (
        <div
          key={a.id}
          className="rounded-2xl border border-red-300 bg-red-50 p-4"
        >
          <p className="text-sm font-medium text-red-800">
            {(a.type === "incident" ? t.alerts.incident : t.alerts.absent)
              .replace("{name}", a.childName)
              .replace("{date}", formatDate(a.date))}
          </p>
          <button
            type="button"
            disabled={busyId === a.id}
            onClick={async () => {
              setBusyId(a.id);
              await markNotificationRead(a.id);
              router.refresh();
            }}
            className="mt-2 text-sm font-semibold text-red-600 underline"
          >
            {t.alerts.acknowledge}
          </button>
        </div>
      ))}
    </section>
  );
}
