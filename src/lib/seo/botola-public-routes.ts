import type { Locale } from '../i18n/config';

export const BOTOLA_COMPETITION_HUB = {
  ar: '/ar/كرة-القدم/المغرب/البطولة-الاحترافية',
  fr: '/fr/football/maroc/botola-pro',
  en: '/en/football/morocco/botola-pro',
} satisfies Record<Locale, string>;

const sections = {
  fixtures: { ar: 'المباريات', fr: 'matchs', en: 'fixtures' },
  standings: { ar: 'الترتيب', fr: 'classement', en: 'standings' },
  stats: { ar: 'الإحصائيات', fr: 'statistiques', en: 'stats' },
  tracker: { ar: 'تطور-ترتيب-البطولة', fr: 'evolution-du-classement', en: 'tracker' },
  calendar: { ar: 'البرنامج', fr: 'calendrier', en: 'calendar' },
  round: { ar: 'الجولة', fr: 'journee', en: 'round' },
  bracket: { ar: 'الأدوار-الإقصائية', fr: 'tableau', en: 'bracket' },
} satisfies Record<string, Record<Locale, string>>;

function mapSuffix(suffix: string, mapSection: (segment: string) => string) {
  return suffix.replace(/^(\/(?:[1-9]\d{3}\/)?)([^/]+)/, (_, prefix: string, segment: string) => {
    return `${prefix}${mapSection(segment)}`;
  });
}

/** Public Botola Pro path for an English route suffix, excluding search and hash. */
export function botolaPublicPath(locale: Locale, suffix = ''): string {
  return BOTOLA_COMPETITION_HUB[locale] + localizeFootballSuffix(locale, suffix);
}

export function localizeFootballSuffix(locale: Locale, suffix: string) {
  return mapSuffix(suffix, (section) => {
    return sections[section as keyof typeof sections]?.[locale] ?? section;
  });
}

export function normalizeFootballSuffix(locale: Locale, suffix: string): string {
  return mapSuffix(suffix, (encoded) => {
    const segment = decodeURIComponent(encoded);
    return Object.entries(sections).find(([, names]) => names[locale] === segment)?.[0] ?? encoded;
  });
}

export function parseBotolaPublicPath(pathname: string) {
  const match = /^\/(ar|en|fr)\/[^/]+\/[^/]+\/[^/]+/.exec(pathname);
  if (!match) return null;
  const locale = match[1] as Locale;
  try {
    const hub = decodeURI(match[0]);
    const previous = `/${locale}${BOTOLA_COMPETITION_HUB.en.slice(3)}`;
    if (hub !== BOTOLA_COMPETITION_HUB[locale] && hub !== previous) return null;
    return { locale, suffix: normalizeFootballSuffix(locale, pathname.slice(match[0].length)) };
  } catch {
    return null;
  }
}
