import type { Locale } from '../i18n/config';
import { BOTOLA_LEGACY_AR_HUB, BOTOLA_LEGACY_PUBLIC_HUBS } from './botola-calendar-urls';
import { botolaPublicPath, parseBotolaPublicPath } from './botola-public-routes';

export const BOTOLA_URL_SEASON = 2026;

const legacyRoots = {
  ar: `${BOTOLA_LEGACY_AR_HUB}/2026/الجولة`,
  fr: '/fr/competition/maroc/botola-pro/2026/journee',
  en: '/en/competition/morocco/botola-pro/2026/round',
} satisfies Record<Locale, string>;

export function botolaRoundPath(
  locale: Locale,
  round: string | number,
  season = BOTOLA_URL_SEASON,
): string {
  return botolaPublicPath(locale, `/${season}/round/${round}`);
}

export function botolaRoundRenderer(locale: Locale, round: string): string {
  return locale === 'ar'
    ? `/ar/botola-2026-render/round/${round}`
    : `${legacyRoots[locale]}/${round}`;
}

export function parseBotolaRoundPath(pathname: string) {
  const path = new URL(pathname, 'https://dimascore.invalid').pathname;
  const publicRoute = parseBotolaPublicPath(path);
  if (publicRoute) {
    const [, season, round] = /^\/(\d{4})\/round\/([1-9]\d*)$/.exec(publicRoute.suffix) ?? [];
    return Number(season) === BOTOLA_URL_SEASON ? { locale: publicRoute.locale, round } : null;
  }
  for (const [locale, root] of Object.entries(legacyRoots) as [Locale, string][]) {
    const prefixes = [
      `${encodeURI(root)}/`,
      ...BOTOLA_LEGACY_PUBLIC_HUBS.map((hub) => `/${locale}${hub}/${BOTOLA_URL_SEASON}/round/`),
    ];
    for (const prefix of prefixes) {
      if (!path.startsWith(prefix)) continue;
      const round = path.slice(prefix.length);
      if (/^[1-9]\d*$/.test(round)) return { locale, round };
    }
  }
  return null;
}
