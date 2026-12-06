/**
 * Canonical competition path for a locale, and a 301 target when the request used
 * another locale's country or tournament slug (for example /en/.../maroc/botola-pro).
 */

import { BOTOLA_LEGACY_AR_HUB } from './botola-calendar-urls';
import { botolaRoundPath, BOTOLA_URL_SEASON } from './botola-round-urls';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { defaultLocale, locales, type Locale } from '@/lib/i18n/config';
import {
  ALL_ENTRIES,
  buildCompetitionHref,
  isDomesticCup,
  isDomesticLeague,
  type MegaMenuEntry,
} from '@/lib/constants/competitions-mega-menu';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { getCountrySlug } from '@/lib/constants/country-slugs';
import { getCupContentForSeason } from '@/lib/constants/cup-content';
import { BASE_URL } from '@/lib/constants/site';
import { countryDirectoryCodeFromSlug } from './country-directory-url';

export function canonicalCompetitionPath(entry: MegaMenuEntry, locale: Locale): string {
  return buildCompetitionHref(entry, locale);
}

export function competitionRendererPath(entry: MegaMenuEntry, locale: Locale): string {
  return `/${locale}/competition/${getCountrySlug(entry.countryKey, 'en')}/${entry.slugs.en}`;
}

export function competitionEditionPath(
  entry: MegaMenuEntry,
  locale: Locale,
  year: number | null,
  currentYear: number | null,
): string {
  const base = canonicalCompetitionPath(entry, locale);
  if (year == null) return base;
  const dedicated = getCupContentForSeason(entry.competitionId, year);
  if (dedicated) return new URL(dedicated.urls[locale]).pathname;
  return year === currentYear ? base : `${base}/${year}`;
}

export function competitionAlternates(
  entry: MegaMenuEntry,
  locale: Locale,
  year: number | null = null,
  currentYear: number | null = null,
  suffix = '',
) {
  const botolaRound =
    entry.competitionId === LEAGUE_IDS.BOTOLA_PRO_1 && year === BOTOLA_URL_SEASON
      ? /^\/round\/([1-9]\d*)$/.exec(suffix)?.[1]
      : undefined;
  const languages: Record<string, string> = Object.fromEntries(
    locales.map((loc) => [
      loc,
      new URL(
        botolaRound
          ? botolaRoundPath(loc, botolaRound)
          : `${competitionEditionPath(entry, loc, year, currentYear)}${suffix}`,
        BASE_URL,
      ).href,
    ]),
  );
  languages['x-default'] = languages[defaultLocale];
  return { canonical: languages[locale], languages };
}

const LEGACY_COMPETITION = /^\/(fr|en|ar)\/competition\/([^/]+)\/([^/]+)(\/.*)?$/;
const DOMESTIC_COUNTRY_SLUGS = new Set(
  ALL_ENTRIES.filter((entry) => isDomesticLeague(entry) || isDomesticCup(entry)).map(
    ({ countryKey }) => getCountrySlug(countryKey, 'en'),
  ),
);
const PUBLIC_COMPETITION = new RegExp(
  `^/(fr|en|ar)/(?:leagues|competitions)/(?:(${[...DOMESTIC_COUNTRY_SLUGS].join('|')})/)?([^/]+)(/.*)?$`,
);
const LEGACY_AR_BOTOLA = encodeURI(BOTOLA_LEGACY_AR_HUB);

export function parseCompetitionPath(pathname: string) {
  const path = new URL(pathname, BASE_URL).pathname;
  const legacy = LEGACY_COMPETITION.exec(
    path === LEGACY_AR_BOTOLA || path.startsWith(`${LEGACY_AR_BOTOLA}/`)
      ? `/ar/competition/maroc/botola-pro${path.slice(LEGACY_AR_BOTOLA.length)}`
      : path,
  );
  const current = PUBLIC_COMPETITION.exec(path);
  if (!legacy && !current) return null;

  const locale = (legacy?.[1] ?? current?.[1]) as Locale;
  try {
    const tournament = decodeURIComponent(legacy?.[3] ?? current?.[3] ?? '');
    const entry = resolveCompetitionEntry(tournament);
    const country = legacy
      ? decodeURIComponent(legacy[2])
      : (current?.[2] ?? getCountrySlug(entry?.countryKey ?? '', 'en'));
    if (country.includes('/') || tournament.includes('/')) return null;
    return { locale, country, tournament, suffix: legacy?.[4] ?? current?.[4] ?? '', entry };
  } catch {
    return null;
  }
}

export function rewriteCompetitionPath(pathname: string, locale: Locale): string | null {
  const route = parseCompetitionPath(pathname);
  if (!route?.entry || !isCompetitionCountryAlias(route.entry, route.country)) return null;
  return `${canonicalCompetitionPath(route.entry, locale)}${route.suffix}`;
}

export function isCompetitionCountryAlias(entry: MegaMenuEntry, requested: string): boolean {
  const value = requested.normalize('NFC').toLowerCase();
  const namedSlug = getCountrySlug(entry.countryKey, 'en');
  if (countryDirectoryCodeFromSlug(namedSlug)?.toLowerCase() === value) return true;
  return locales.some((locale) => getCountrySlug(entry.countryKey, locale).toLowerCase() === value);
}

/** Canonical locale country and competition aliases, retaining the remainder of the URL. */
export function canonicalCompetitionRedirect(pathname: string): string | null {
  const route = parseCompetitionPath(pathname);
  if (!route?.entry) return null;
  const target = rewriteCompetitionPath(pathname, route.locale);
  return target && new URL(target, BASE_URL).pathname !== new URL(pathname, BASE_URL).pathname
    ? target
    : null;
}
