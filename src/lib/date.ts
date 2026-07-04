// Mongolia is UTC+8 year-round (no daylight saving), so we can shift a fixed
// offset rather than pulling in a timezone library.
const UB_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Today's calendar date in Asia/Ulaanbaatar as 'YYYY-MM-DD'. */
export function ulaanbaatarToday(): string {
  return new Date(Date.now() + UB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Format an ISO date ('YYYY-MM-DD') for display, e.g. "2026.07.02". */
export function formatDate(iso: string): string {
  return iso.replaceAll("-", ".");
}

import { getDictionary } from "@/lib/i18n";
const t = getDictionary();

/** "Өнөөдөр" / "Өчигдөр" for the two most recent days, else the plain date. */
export function formatRelativeDate(iso: string): string {
  const today = ulaanbaatarToday();
  if (iso === today) return t.common.today;
  const yesterday = new Date(Date.now() + UB_OFFSET_MS - 86_400_000)
    .toISOString()
    .slice(0, 10);
  if (iso === yesterday) return t.common.yesterday;
  return formatDate(iso);
}
