import { locales, type Locale } from '../i18n/config';

export const BOTOLA_COMPETITION_HUB = {
  ar: '/ar/leagues/botola-pro',
  fr: '/fr/leagues/botola-pro',
  en: '/en/leagues/botola-pro',
} satisfies Record<Locale, string>;

export const BOTOLA_LEGACY_AR_HUB = '/ar/بطولة/المغرب/البطولة-الاحترافية';

export const BOTOLA_CALENDAR_PATHS = {
  ar: '/ar/leagues/botola-pro/2026/calendar',
  fr: '/fr/leagues/botola-pro/2026/calendar',
  en: '/en/leagues/botola-pro/2026/calendar',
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
  const canonical = BOTOLA_CALENDAR_PATHS[locale];
  const aliases = [
    canonical,
    calendarRenderers[locale],
    ...legacyCalendarSlugs.map((slug) => `/${locale}/${slug}`),
    ...(locale === 'ar'
      ? [
          encodeURI(`${BOTOLA_LEGACY_AR_HUB}/2026/البرنامج`),
          '/ar/competition/maroc/botola-pro/2026/calendar',
        ]
      : []),
  ];
  return aliases.includes(path) ? { locale, canonical, renderer: calendarRenderers[locale] } : null;
}

export function rewriteBotolaSeasonOpenerPath(pathname: string, locale: Locale): string | null {
  return resolveBotolaCalendarPath(pathname) ? BOTOLA_CALENDAR_PATHS[locale] : null;
}
