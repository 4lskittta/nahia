import { mn } from "@/locales/mn";

/**
 * i18n foundation. Mongolian (`mn`) is the default and only shipped locale today.
 * Strings are resolved statically (no runtime i18n library, zero client cost).
 *
 * To add English later:
 *   1. Create `src/locales/en.ts` matching the shape of `mn` (TS enforces it via Dictionary).
 *   2. Add it to `dictionaries` below and widen `Locale`.
 *   3. Thread the active locale through `getDictionary()` from a cookie/route segment.
 */
export const defaultLocale = "mn" as const;

export type Locale = "mn";

/** The full dictionary shape is derived from the Mongolian file. */
export type Dictionary = typeof mn;

const dictionaries: Record<Locale, Dictionary> = { mn };

/** Returns the typed string dictionary for the given locale (defaults to `mn`). */
export function getDictionary(locale: Locale = defaultLocale): Dictionary {
  return dictionaries[locale];
}
