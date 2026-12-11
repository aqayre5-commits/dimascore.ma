import { locales, type Locale } from '@/lib/i18n/config';
import { BOTOLA_COMPETITION_HUB } from './botola-calendar-urls';

const legacyLocalizedPaths = {
  ar: '/ar/كرة-القدم/المغرب/البطولة-الاحترافية/تطور-الترتيب',
  fr: '/fr/football/maroc/botola-pro/suivi-du-classement',
};

export function botolaTrackerPath(locale: Locale, year: number | null = null) {
  const path = `${BOTOLA_COMPETITION_HUB[locale]}/tracker`;
  return year == null ? path : `${path}?season=${year}`;
}

const renderers: Record<Locale, string> = {
  ar: '/ar/botola-tracker-preview',
  fr: legacyLocalizedPaths.fr,
  en: botolaTrackerPath('en'),
};

export function resolveBotolaTrackerPath(pathname: string) {
  try {
    const path = decodeURI(pathname);
    for (const locale of locales) {
      const canonical = botolaTrackerPath(locale);
      const legacy = locale === 'en' ? null : legacyLocalizedPaths[locale];
      if (path === canonical || path === legacy) {
        return { locale, canonical, renderer: renderers[locale] };
      }
    }
  } catch {
    // Invalid percent-encoding cannot name a public tracker.
  }
  return null;
}

export function isBotolaTrackerPath(pathname: string) {
  return resolveBotolaTrackerPath(pathname) != null;
}
