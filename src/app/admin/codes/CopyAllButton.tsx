"use client";

import { useState } from "react";
import { getDictionary } from "@/lib/i18n";

const t = getDictionary();

/** Copies the class's code table as plain text, prefixed with the app URL —
 *  ready to paste into the class's existing Facebook/Viber group. */
export function CopyAllButton({
  className,
  lines,
}: {
  className: string;
  lines: { name: string; code: string }[];
}) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      className="rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white"
      onClick={() => {
        const text = [
          `${t.admin.codeShareHeader}`,
          window.location.origin,
          "",
          `${className}:`,
          ...lines.map((l) => `${l.name}: ${l.code}`),
        ].join("\n");
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? `✓ ${t.admin.copied2}` : t.admin.copyAll}
    </button>
  );
}
