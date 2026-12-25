"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import type { Role } from "@/types/models";
import { Icon, type IconName } from "@/components/Icon";

const t = getDictionary();

type Tab = { href: string; label: string; icon: IconName };

const TABS: Record<Role, Tab[]> = {
  teacher: [
    { href: "/teacher", label: t.nav.room, icon: "home" },
    { href: "/teacher/messages", label: t.nav.messages, icon: "message" },
    { href: "/profile", label: t.nav.profile, icon: "user" },
  ],
  parent: [
    { href: "/parent", label: t.nav.home, icon: "home" },
    { href: "/parent/messages", label: t.nav.messages, icon: "message" },
    { href: "/profile", label: t.nav.profile, icon: "user" },
  ],
  admin: [
    { href: "/admin", label: t.nav.home, icon: "home" },
    { href: "/admin/children", label: t.admin.children, icon: "children" },
    { href: "/admin/invites", label: t.admin.invites, icon: "invite" },
    { href: "/admin/announcements", label: t.nav.announcements, icon: "announcement" },
    { href: "/profile", label: t.nav.profile, icon: "user" },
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
              <Icon name={tab.icon} className="size-5" />
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
