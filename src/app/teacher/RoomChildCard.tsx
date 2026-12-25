"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { getDictionary } from "@/lib/i18n";
import { saveAttendance } from "./attendance/actions";
import type { AbsenceReason, AttendanceStatus } from "@/types/models";
import { Icon } from "@/components/Icon";

const t = getDictionary();

/**
 * One tap on a child = mark attendance right from the room view (optimistic).
 * Unmarked → present → absent → present … Corrections auto-clear absence alerts
 * (the DB trigger handles that).
 */
export function RoomChildCard({
  childId,
  classId,
  name,
  allergies,
  date,
  initialStatus,
  absenceReason,
}: {
  childId: string;
  classId: string;
  name: string;
  allergies?: string | null;
  date: string;
  initialStatus: AttendanceStatus | null;
  /** Set when a parent filed a Чөлөө notice for this child today. */
  absenceReason?: AbsenceReason | null;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<AttendanceStatus | null>(initialStatus);
  const [busy, setBusy] = useState(false);

  async function tap() {
    if (busy) return;
    const next: AttendanceStatus = status === "present" ? "absent" : "present";
    setStatus(next); // optimistic — the dot flips instantly
    setBusy(true);
    const res = await saveAttendance(classId, date, [{ childId, status: next }]);
    setBusy(false);
    if (!res.ok) setStatus(status); // roll back on failure
    else router.refresh();
  }

  return (
    <button
      type="button"
      onClick={tap}
      className={[
        "flex w-full items-center gap-2 rounded-2xl border bg-white p-3 text-left transition-colors",
        status === "absent" ? "border-red-200 bg-red-50" : "border-stone-200",
      ].join(" ")}
    >
      <Avatar name={name} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span
          className={[
            "block text-xs",
            status === "present"
              ? "text-emerald-600"
              : status === "absent"
                ? "text-red-600"
                : "text-stone-400",
          ].join(" ")}
        >
          {status === "present"
            ? t.attendance.present
            : status === "absent"
              ? t.attendance.absent
              : "—"}
        </span>
        {absenceReason && (
          <span className="block truncate text-xs font-medium text-stone-500">
            <Icon name="absence" /> {t.absence.short}: {t.absence.reasons[absenceReason]}
          </span>
        )}
        {allergies && (
          <span className="block truncate text-xs font-medium text-amber-700">
            <Icon name="alert" /> {allergies}
          </span>
        )}
      </span>
      <span
        className={[
          "h-2.5 w-2.5 shrink-0 rounded-full",
          busy
            ? "animate-pulse bg-brand-400"
            : status === "present"
              ? "bg-emerald-500"
              : status === "absent"
                ? "bg-red-500"
                : "bg-stone-300",
        ].join(" ")}
      />
    </button>
  );
}
