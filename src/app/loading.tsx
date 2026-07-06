import { getDictionary } from "@/lib/i18n";

const t = getDictionary();

// Shown by the App Router during any page navigation while data loads —
// important feedback on slow connections.
export default function Loading() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-stone-200 border-t-brand-500" />
      <p className="text-sm text-stone-500">{t.common.loading}</p>
    </div>
  );
}
