/** Small layout pieces shared by the director's pages. */
import Link from "next/link";
import { Icon, type IconName } from "@/components/Icon";

export function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-stone-500">{title}</h2>
      {children}
    </section>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
      {text}
    </div>
  );
}

export function StatTile({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white px-3 py-3 text-center lg:py-5">
      <div className="text-2xl font-bold leading-none text-stone-900">
        {value}
      </div>
      <div className="mt-1 text-xs font-medium text-stone-500">{label}</div>
    </div>
  );
}

/** Secondary action: a quiet full-width row that leads to another screen. */
export function ActionLink({
  href,
  icon,
  children,
}: {
  href: string;
  icon: IconName;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 font-medium text-stone-700 hover:border-stone-300 active:bg-stone-50"
    >
      <Icon name={icon} className="size-5 text-brand-600" />
      {children}
    </Link>
  );
}
