/** Friendly empty state — a big soft icon instead of a bare dashed box. */
export function EmptyState({ emoji, text }: { emoji: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-stone-300 bg-white/60 px-6 py-10 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-100 text-3xl">
        {emoji}
      </span>
      <p className="text-sm text-stone-500">{text}</p>
    </div>
  );
}
