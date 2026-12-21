import { locales, type Locale } from '../i18n/config';
import { botolaPublicPath, parseBotolaPublicPath } from './botola-public-routes';

export { BOTOLA_COMPETITION_HUB } from './botola-public-routes';
export const BOTOLA_LEGACY_PUBLIC_HUBS = [
  '/competition/morocco/botola-pro',
  '/competitions/morocco/botola-pro',
  '/leagues/morocco/botola-pro',
  '/leagues/botola-pro',
] as const;

export const BOTOLA_LEGACY_AR_HUB = '/ar/بطولة/المغرب/البطولة-الاحترافية';

const ARCHIVE_CALENDAR_YEARS: readonly number[] = [2025, 2024];

export function isBotolaArchiveCalendarYear(year: number) {
  return ARCHIVE_CALENDAR_YEARS.includes(year);
}

export function botolaCalendarPath(locale: Locale, year: number) {
  return botolaPublicPath(locale, `/${year}/calendar`);
}

export const BOTOLA_CALENDAR_PATHS = {
  ar: botolaPublicPath('ar', '/2026/calendar'),
  fr: botolaPublicPath('fr', '/2026/calendar'),
  en: botolaPublicPath('en', '/2026/calendar'),
} satisfies Record<Locale, string>;

const calendarRenderers = {
  ar: '/ar/botola-2026-render/calendar',
  fr: '/fr/competition/maroc/botola-pro/2026/calendrier',
  en: '/en/competition/morocco/botola-pro/2026/calendar',
} satisfies Record<Locale, string>;

const legacyCalendarSlugs = [
  'botola-pro-2026-27-calendar',
  'calendrier-botola-pro-2026-2027',
  'reprise-botola-pro-2026-2027',
];

export function resolveBotolaCalendarPath(pathname: string) {
  const path = new URL(pathname, 'https://dimascore.invalid').pathname;
  const locale = locales.find((lang) => path.startsWith(`/${lang}/`));
  if (!locale || path === calendarRenderers.ar) return null;
  const publicRoute = parseBotolaPublicPath(path);
  const archiveYear = Number(/^\/(\d{4})\/calendar$/.exec(publicRoute?.suffix ?? '')?.[1]);
  if (isBotolaArchiveCalendarYear(archiveYear)) {
    return {
      locale,
      canonical: botolaCalendarPath(locale, archiveYear),
      renderer: `/${locale}/botola-archive-calendar/${archiveYear}`,
      year: archiveYear,
    };
  }
  const canonical = BOTOLA_CALENDAR_PATHS[locale];
  const aliases = [
    calendarRenderers[locale],
    ...BOTOLA_LEGACY_PUBLIC_HUBS.map((hub) => `/${locale}${hub}/2026/calendar`),
    ...legacyCalendarSlugs.map((slug) => `/${locale}/${slug}`),
    ...(locale === 'ar'
      ? [
          encodeURI(`${BOTOLA_LEGACY_AR_HUB}/2026/البرنامج`),
          '/ar/competition/maroc/botola-pro/2026/calendar',
        ]
      : []),
  ];
  return publicRoute?.suffix === '/2026/calendar' || aliases.includes(path)
    ? { locale, canonical, renderer: calendarRenderers[locale], year: 2026 }
    : null;
}

export function rewriteBotolaSeasonOpenerPath(pathname: string, locale: Locale): string | null {
  const calendar = resolveBotolaCalendarPath(pathname);
  return calendar ? botolaCalendarPath(locale, calendar.year) : null;
}
