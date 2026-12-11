import { locales, type Locale } from '@/lib/i18n/config';

const paths: Record<Locale, string> = {
  en: '/en/football/morocco/botola-pro/tracker',
  ar: '/ar/كرة-القدم/المغرب/البطولة-الاحترافية/تطور-الترتيب',
  fr: '/fr/football/maroc/botola-pro/suivi-du-classement',
};

export function botolaTrackerPath(locale: Locale, year: number | null = null) {
  return `${paths[locale]}${year == null ? '' : `?season=${year}`}`;
}

export function isBotolaTrackerPath(pathname: string) {
  try {
    return Object.values(paths).includes(decodeURI(pathname));
  } catch {
    return false;
  }
}

export function botolaTrackerRouteLocale(pathname: string) {
  try {
    const [, suffix] = /^\/(?:ar|en|fr)(\/.*)$/.exec(decodeURI(pathname)) ?? [];
    return locales.find((locale) => paths[locale].slice(3) === suffix);
  } catch {
    return undefined;
  }
}
