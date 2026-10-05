"use client";

import { getDictionary } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";

const t = getDictionary();

/**
 * Print and CSV, the two ways a director gets numbers out of the app and onto
 * a desk. The CSV is built on the client from data already on the page — no
 * extra round trip on a slow connection.
 */
export function ReportActions({
  csv,
  filename,
}: {
  csv: string;
  filename: string;
}) {
  function download() {
    // BOM so Excel opens Cyrillic correctly.
    const blob = new Blob([`﻿${csv}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="no-print grid grid-cols-2 gap-2">
      <Button variant="secondary" onClick={() => window.print()}>
        🖨️ {t.report.print}
      </Button>
      <Button variant="secondary" onClick={download}>
        ⬇️ {t.report.download}
      </Button>
    </div>
  );
}
