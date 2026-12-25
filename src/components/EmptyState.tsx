import { Icon, type IconName } from "@/components/Icon";

/** Friendly empty state: a soft icon instead of a bare dashed box. */
export function EmptyState({ icon, text }: { icon: IconName; text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-stone-300 bg-white/60 px-6 py-10 text-center">
      <Icon name={icon} className="size-8 text-stone-400" />
      <p className="text-sm text-stone-500">{text}</p>
    </div>
  );
}
