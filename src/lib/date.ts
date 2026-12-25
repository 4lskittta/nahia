// Mongolia is UTC+8 year-round (no daylight saving), so we can shift a fixed
// offset rather than pulling in a timezone library.
const UB_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Today's calendar date in Asia/Ulaanbaatar as 'YYYY-MM-DD'. */
export function ulaanbaatarToday(): string {
  return new Date(Date.now() + UB_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * The Ulaanbaatar calendar date `days` days ago, as 'YYYY-MM-DD'.
 *
 * Pages used to inline `new Date(Date.now() - n * 86_400_000)`, which the React
 * compiler flags as an impure call during render — harmless in an async server
 * component, but it buries real warnings in noise.
 */
export function ulaanbaatarDaysAgo(days: number): string {
  return new Date(Date.now() + UB_OFFSET_MS - days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/**
 * A database timestamp as Ulaanbaatar local date and time. Postgres returns
 * UTC, so slicing the raw string showed parents times eight hours early and put
 * morning entries on the previous day.
 */
export function toUlaanbaatar(timestamp: string): {
  date: string;
  time: string;
} {
  const local = new Date(Date.parse(timestamp) + UB_OFFSET_MS).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

/** Format an ISO date ('YYYY-MM-DD') for display, e.g. "2026.07.02". */
export function formatDate(iso: string): string {
  return iso.replaceAll("-", ".");
}

import { getDictionary } from "@/lib/i18n";
const t = getDictionary();

/** The 7 ISO dates (Mon..Sun) of the current Ulaanbaatar week. */
export function ulaanbaatarWeek(): string[] {
  const now = new Date(Date.now() + UB_OFFSET_MS);
  const dow = (now.getUTCDay() + 6) % 7; // Mon=0..Sun=6
  const monday = new Date(now.getTime() - dow * 86_400_000);
  return Array.from({ length: 7 }, (_, i) =>
    new Date(monday.getTime() + i * 86_400_000).toISOString().slice(0, 10),
  );
}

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
