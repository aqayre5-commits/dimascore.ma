import type { Locale } from '../i18n/config';

export const BOTOLA_URL_SEASON = 2026;

const roundRoots = {
  ar: '/ar/بطولة/المغرب/البطولة-الاحترافية/2026/الجولة',
  fr: '/fr/competition/maroc/botola-pro/2026/journee',
  en: '/en/competition/morocco/botola-pro/2026/round',
} satisfies Record<Locale, string>;

export function botolaRoundPath(locale: Locale, round: string | number): string {
  return `${roundRoots[locale]}/${round}`;
}

export function parseBotolaRoundPath(pathname: string) {
  for (const [locale, root] of Object.entries(roundRoots) as [Locale, string][]) {
    const prefix = encodeURI(root) + '/';
    const path = new URL(pathname, 'https://dimascore.invalid').pathname;
    if (!path.startsWith(prefix)) continue;
    const round = path.slice(prefix.length);
    if (/^[1-9]\d*$/.test(round)) return { locale, round };
  }
  return null;
}
