"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { saveAttendance } from "../actions";
import type { AbsenceReason, AttendanceStatus } from "@/types/models";
import { Icon } from "@/components/Icon";

const t = getDictionary();

type Row = {
  childId: string;
  fullName: string;
  status: AttendanceStatus;
  /** Reason the parent gave, when they filed a Чөлөө notice for this day. */
  noticeReason?: AbsenceReason | null;
};

// The <60s screen: everyone starts present; tap only the absentees, then Save.
export function AttendanceForm({
  classId,
  date,
  initial,
}: {
  classId: string;
  date: string;
  initial: Row[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(initial);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  function toggle(childId: string) {
    setDone(false);
    setRows((prev) =>
      prev.map((r) =>
        r.childId === childId
          ? { ...r, status: r.status === "present" ? "absent" : "present" }
          : r,
      ),
    );
  }

  async function save() {
    setBusy(true);
    const res = await saveAttendance(
      classId,
      date,
      rows.map((r) => ({ childId: r.childId, status: r.status })),
    );
    setBusy(false);
    if (res.ok) {
      setDone(true);
      router.refresh();
    }
  }

  const absentCount = rows.filter((r) => r.status === "absent").length;

  return (
    <div>
      <p className="mb-3 text-sm text-stone-500">{t.attendance.markAbsentHint}</p>

      <ul className="space-y-2">
        {rows.map((r) => {
          const present = r.status === "present";
          return (
            <li key={r.childId}>
              <button
                type="button"
                onClick={() => toggle(r.childId)}
                className={[
                  "flex w-full items-center justify-between rounded-2xl border p-4 text-left transition-colors",
                  present
                    ? "border-stone-200 bg-white"
                    : "border-red-300 bg-red-50",
                ].join(" ")}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{r.fullName}</span>
                  {r.noticeReason && (
                    <span className="block text-xs text-stone-500">
                      <Icon name="absence" /> {t.absence.short}: {t.absence.reasons[r.noticeReason]}
                    </span>
                  )}
                </span>
                <span
                  className={[
                    "rounded-full px-3 py-1 text-sm font-semibold",
                    present
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-red-500 text-white",
                  ].join(" ")}
                >
                  {present ? t.attendance.present : t.attendance.absent}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {/* Sticky save bar so it's always reachable with a thumb. */}
      <div className="fixed inset-x-0 bottom-0 border-t border-stone-200 bg-white p-4">
        <div className="mx-auto flex w-full max-w-md items-center gap-3">
          <span className="text-sm text-stone-500">
            {t.attendance.absent}: {absentCount}
          </span>
          <Button
            className="flex-1"
            size="lg"
            onClick={save}
            disabled={busy}
            variant={done ? "secondary" : "primary"}
          >
            {busy
              ? t.common.saving
              : done
                ? t.attendance.saved
                : t.attendance.saveAll}
          </Button>
        </div>
      </div>
    </div>
  );
}
