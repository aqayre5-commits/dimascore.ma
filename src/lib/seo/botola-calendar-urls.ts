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
  return parseBotolaPublicPath(path)?.suffix === '/2026/calendar' || aliases.includes(path)
    ? { locale, canonical, renderer: calendarRenderers[locale] }
    : null;
}

export function rewriteBotolaSeasonOpenerPath(pathname: string, locale: Locale): string | null {
  return resolveBotolaCalendarPath(pathname) ? BOTOLA_CALENDAR_PATHS[locale] : null;
}
