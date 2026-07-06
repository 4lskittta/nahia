"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import type { Role } from "@/types/models";

const t = getDictionary();

type Tab = { href: string; label: string; emoji: string };

const TABS: Record<Role, Tab[]> = {
  teacher: [
    { href: "/teacher", label: t.nav.room, emoji: "🏠" },
    { href: "/teacher/messages", label: t.nav.messages, emoji: "💬" },
    { href: "/profile", label: t.nav.profile, emoji: "👤" },
  ],
  parent: [
    { href: "/parent", label: t.nav.home, emoji: "🏠" },
    { href: "/parent/messages", label: t.nav.messages, emoji: "💬" },
    { href: "/profile", label: t.nav.profile, emoji: "👤" },
  ],
  admin: [
    { href: "/admin", label: t.nav.home, emoji: "🏠" },
    { href: "/admin/announcements", label: t.nav.announcements, emoji: "📣" },
    { href: "/profile", label: t.nav.profile, emoji: "👤" },
  ],
};

/**
 * App-style bottom tab bar. Shown only on tab-root screens; detail flows
 * (compose, chat, attendance) keep their own full-height layouts.
 */
export function BottomNav({ role }: { role: Role }) {
  const pathname = usePathname();
  const tabs = TABS[role];

  const isRoot = tabs.some((tab) => tab.href === pathname);
  if (!isRoot) return null;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex w-full max-w-md">
        {tabs.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={[
                "flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-medium",
                active ? "text-brand-600" : "text-stone-400",
              ].join(" ")}
            >
              <span className="text-xl leading-none">{tab.emoji}</span>
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
