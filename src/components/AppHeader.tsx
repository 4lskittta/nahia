import Link from "next/link";
import { LogoutButton } from "@/components/LogoutButton";

/** Sticky top bar. Pass `backHref` on detail screens (anything not a tab root). */
export function AppHeader({
  title,
  subtitle,
  backHref,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
}) {
  return (
    <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-stone-200 bg-white px-4 py-3">
      <div className="flex min-w-0 items-center gap-1">
        {backHref && (
          <Link
            href={backHref}
            aria-label="back"
            className="-ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-2xl text-stone-500 active:bg-stone-100"
          >
            ←
          </Link>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold leading-tight">{title}</h1>
          {subtitle && (
            <p className="truncate text-xs text-stone-500">{subtitle}</p>
          )}
        </div>
      </div>
      <LogoutButton />
    </header>
  );
}
