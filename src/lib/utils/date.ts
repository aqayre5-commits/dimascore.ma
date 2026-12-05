import type { Locale } from '@/lib/i18n/config';

export const INTL_LOCALE: Record<Locale, string> = {
  ar: 'ar-MA',
  fr: 'fr-FR',
  en: 'en-GB',
};

export const SHORT_MATCH_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
};

/**
 * Editorial / day-bucketing timezone (group fixtures by Casablanca calendar day).
 * NEVER pass this to kickoff/match clock UI — those use viewer-local via <LocalTime>.
 */
export const SITE_TZ = 'Africa/Casablanca';

const dayKeyFormatters = new Map<string, Intl.DateTimeFormat>();
const shortDateLabelFormatters = new Map<Locale, Intl.DateTimeFormat>();
const MAX_DAY_KEY_FORMATTERS = 32;

/**
 * Format a match kickoff time for display.
 *
 * DB stores UTC; Intl converts to `timeZone`, or the runtime's local zone when omitted.
 * Always 24-hour format for consistency across all locales.
 */
export function formatMatchTime(date: Date, locale: Locale, timeZone?: string): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(new Date(date));
}

/**
 * Format a match kickoff date for display (e.g., "Sat 14 June", "sam. 14 juin").
 */
export function formatMatchDate(
  date: Date,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'long' },
  timeZone?: string,
): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    ...options,
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(date));
}

/**
 * Format a short date (e.g., "14 Jun", "14 juin").
 */
export function formatShortDate(dateStr: string, locale: Locale, timeZone?: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    day: 'numeric',
    month: 'short',
    timeZone,
  }).format(d);
}

/**
 * Format a season year for display (e.g., 2025 → "2025/26").
 */
export function formatSeason(year: number): string {
  const next = (year + 1) % 100;
  return `${year}/${next.toString().padStart(2, '0')}`;
}

/**
 * Calendar-day key (`YYYY-MM-DD`) for an instant, in the site timezone. Use this for day-grouping
 * so groups line up with the "today" test in `formatDateLabel` — grouping by UTC instead
 * (`toISOString().slice(0,10)`) mis-buckets any kickoff near the UTC/local midnight boundary.
 */
export function toSiteDateKey(date: Date, timeZone: string | undefined = SITE_TZ): string {
  let formatter = dayKeyFormatters.get(timeZone);
  if (!formatter) {
    // en-CA yields YYYY-MM-DD. Reuse the formatter across every fixture in the same zone.
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    if (dayKeyFormatters.size >= MAX_DAY_KEY_FORMATTERS) dayKeyFormatters.clear();
    dayKeyFormatters.set(timeZone, formatter);
  }
  return formatter.format(date);
}

/** Format a date key, or return the supplied label if it is today in the selected time zone. */
export function formatDateLabel(
  dateKey: string,
  locale: Locale,
  todayLabel: string,
  timeZone: string | undefined = SITE_TZ,
): string {
  if (todayLabel && dateKey === toSiteDateKey(new Date(), timeZone)) return todayLabel;

  let formatter = shortDateLabelFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
      ...SHORT_MATCH_DATE_OPTIONS,
      timeZone: 'UTC',
    });
    shortDateLabelFormatters.set(locale, formatter);
  }
  return formatter.format(new Date(dateKey + 'T12:00:00Z'));
}

/**
 * Format a date string as "Mon YYYY" (e.g., "Jan 2024").
 * Returns "—" for null/invalid input.
 */
export function formatMonthYear(dateStr: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

/**
 * Format a featured-match date+time string (e.g., "SAT 14 JUNE · 21:00").
 */
export function formatFeaturedDate(date: Date, locale: Locale, timeZone?: string): string {
  const intlLocale = INTL_LOCALE[locale];
  const d = new Date(date);
  const weekday = new Intl.DateTimeFormat(intlLocale, { weekday: 'short', timeZone }).format(d);
  const day = new Intl.DateTimeFormat(intlLocale, { day: 'numeric', timeZone }).format(d);
  const month = new Intl.DateTimeFormat(intlLocale, { month: 'long', timeZone }).format(d);
  const time = new Intl.DateTimeFormat(intlLocale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(d);

  return `${weekday} ${day} ${month} · ${time}`.toUpperCase();
}

/**
 * Format a kickoff date+time (e.g., "Sat 14 Jun · 21:00").
 */
export function formatKickoff(date: Date, locale: Locale, timeZone?: string): string {
  const intlLocale = INTL_LOCALE[locale];
  return (
    new Intl.DateTimeFormat(intlLocale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone,
    }).format(date) +
    ' · ' +
    new Intl.DateTimeFormat(intlLocale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).format(date)
  );
}
