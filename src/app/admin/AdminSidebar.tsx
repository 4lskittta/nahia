"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/Icon";
import { Logo } from "@/components/Logo";
import { getDictionary } from "@/lib/i18n";

const t = getDictionary();

const LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: "/admin", label: t.nav.home, icon: "home" },
  { href: "/admin/children", label: t.admin.children, icon: "children" },
  { href: "/admin/invites", label: t.admin.invites, icon: "invite" },
  {
    href: "/admin/announcements",
    label: t.nav.announcements,
    icon: "announcement",
  },
  { href: "/admin/events", label: t.events.title, icon: "calendar" },
  { href: "/admin/menu", label: t.menu.title, icon: "meal" },
  { href: "/admin/reports", label: t.report.title, icon: "chart" },
  { href: "/admin/settings", label: t.admin.settings, icon: "settings" },
  { href: "/profile", label: t.nav.profile, icon: "user" },
];

/** Directors do their paperwork on a laptop, so desktop gets a real sidebar. */
export function AdminSidebar() {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col gap-1 border-r border-stone-200 bg-white p-4 lg:flex">
      <Link
        href="/admin"
        className="mb-4 flex items-center gap-2.5 px-2 text-lg font-bold"
      >
        <Logo className="size-8" />
        {t.common.appName}
      </Link>
      {LINKS.map((l) => {
        const active =
          l.href === "/admin"
            ? pathname === l.href
            : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={[
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
              active
                ? "bg-brand-50 text-brand-700"
                : "text-stone-600 hover:bg-stone-100",
            ].join(" ")}
          >
            <Icon name={l.icon} className="size-5" />
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
