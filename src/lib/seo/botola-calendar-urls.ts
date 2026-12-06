import type { Locale } from '../i18n/config';

/** Current canonical hub URLs, shared by application links and edge caching. */
export const BOTOLA_AR_RENDER_HUB = '/ar/competition/maroc/botola-pro';

export const BOTOLA_COMPETITION_HUB: Record<Locale, string> = {
  fr: '/fr/competition/maroc/botola-pro',
  en: '/en/competition/morocco/botola-pro',
  ar: '/ar/بطولة/المغرب/البطولة-الاحترافية',
};

export const BOTOLA_AR_HUB_PATH = encodeURI(BOTOLA_COMPETITION_HUB.ar);

export const BOTOLA_CALENDAR_PATHS = {
  en: '/en/competition/morocco/botola-pro/2026/calendar',
  fr: '/fr/competition/maroc/botola-pro/2026/calendrier',
  ar: '/ar/بطولة/المغرب/البطولة-الاحترافية/2026/البرنامج',
} as const satisfies Record<Locale, string>;

const LEGACY_CALENDAR_SLUGS = [
  'botola-pro-2026-27-calendar',
  'calendrier-botola-pro-2026-2027',
  'reprise-botola-pro-2026-2027',
] as const;

export const BOTOLA_CALENDAR_REDIRECTS = Object.entries(BOTOLA_CALENDAR_PATHS).flatMap(
  ([locale, destination]) =>
    LEGACY_CALENDAR_SLUGS.map((slug) => ({
      source: `/${locale}/${slug}`,
      destination: encodeURI(destination),
      permanent: true as const,
    })),
);

const calendarPaths = new Set(Object.values(BOTOLA_CALENDAR_PATHS).map(encodeURI));
const legacyPaths = new Set(BOTOLA_CALENDAR_REDIRECTS.map(({ source }) => source));

export function isBotolaCalendarPath(pathname: string): boolean {
  return calendarPaths.has(new URL(pathname, 'https://dimascore.invalid').pathname);
}

export function rewriteBotolaSeasonOpenerPath(pathname: string, locale: Locale): string | null {
  return isBotolaCalendarPath(pathname) || legacyPaths.has(pathname)
    ? BOTOLA_CALENDAR_PATHS[locale]
    : null;
}
