/**
 * Canonical competition path for a locale, and a redirect target when the request used
 * another locale's country or tournament slug (for example /en/.../maroc/botola-pro).
 */

import { BOTOLA_LEGACY_AR_HUB, resolveBotolaCalendarPath } from './botola-calendar-urls';
import { parseBotolaSectionPath } from './botola-section-urls';
import {
  botolaPublicPath,
  localizeFootballSuffix,
  normalizeFootballSuffix,
  parseBotolaPublicPath,
} from './botola-public-routes';
import { usesLocalizedFootballRoute } from './regional-league-routes';
import { isBotolaTrackerPath } from './botola-tracker-paths';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { defaultLocale, locales, type Locale } from '@/lib/i18n/config';
import {
  ALL_ENTRIES,
  buildCompetitionHref,
  buildCompetitionSeriesHref,
  competitionGeography,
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
  suffix = '',
): string {
  if (entry.competitionId === LEAGUE_IDS.BOTOLA_PRO_1) {
    const includeYear = year != null && (year !== currentYear || suffix.startsWith('/round/'));
    return botolaPublicPath(locale, `${includeYear ? `/${year}` : ''}${suffix}`);
  }
  if (usesLocalizedFootballRoute(entry.competitionId)) {
    const yearPath = year != null && year !== currentYear ? `/${year}` : '';
    return `${canonicalCompetitionPath(entry, locale)}${yearPath}${localizeFootballSuffix(locale, suffix)}`;
  }
  if (year == null) return `${canonicalCompetitionPath(entry, locale)}${suffix}`;
  const dedicated = getCupContentForSeason(entry.competitionId, year);
  if (dedicated) return `${new URL(dedicated.urls[locale]).pathname}${suffix}`;
  const series = buildCompetitionSeriesHref(entry, locale);
  const path = year === currentYear && !entry.editionYear ? series : `${series}/${year}`;
  return `${path}${suffix}`;
}

export function competitionAlternates(
  entry: MegaMenuEntry,
  locale: Locale,
  year: number | null = null,
  currentYear: number | null = null,
  suffix = '',
) {
  const languages: Record<string, string> = Object.fromEntries(
    locales.map((loc) => [
      loc,
      new URL(competitionEditionPath(entry, loc, year, currentYear, suffix), BASE_URL).href,
    ]),
  );
  languages['x-default'] = languages[defaultLocale];
  return { canonical: languages[locale], languages };
}

const AR_FOOTBALL = encodeURI('كرة-القدم');
const FOOTBALL_COMPETITION = new RegExp(
  `^/(fr|en|ar)/(?:football|${AR_FOOTBALL})/([^/]+)/([^/]+)(/.*)?$`,
  'i',
);
const SCOPED_COMPETITION = /^\/(fr|en|ar)\/competition\/([^/]+)\/([^/]+)(\/.*)?$/;
const COMPETITION_GEOGRAPHIES = new Set([
  ...ALL_ENTRIES.map(competitionGeography),
  'international',
]);
const LEGACY_COMPETITION = new RegExp(
  `^/(fr|en|ar)/(?:leagues|competitions)/(?:(${[...COMPETITION_GEOGRAPHIES].join('|')})/)?([^/]+)(/.*)?$`,
);
const LEGACY_AR_BOTOLA = encodeURI(BOTOLA_LEGACY_AR_HUB);

export function parseCompetitionPath(pathname: string) {
  const path = new URL(pathname, BASE_URL).pathname;
  const botola = parseBotolaPublicPath(path);
  const regional = botola ? null : FOOTBALL_COMPETITION.exec(path);
  const scoped = SCOPED_COMPETITION.exec(
    botola
      ? `/${botola.locale}/competition/morocco/botola-pro${botola.suffix}`
      : path === LEGACY_AR_BOTOLA || path.startsWith(`${LEGACY_AR_BOTOLA}/`)
        ? `/ar/competition/maroc/botola-pro${path.slice(LEGACY_AR_BOTOLA.length)}`
        : path,
  );
  const legacy = LEGACY_COMPETITION.exec(path);
  if (!scoped && !regional && !legacy) return null;

  const locale = (scoped?.[1] ?? regional?.[1] ?? legacy?.[1]) as Locale;
  try {
    const tournament = decodeURIComponent(scoped?.[3] ?? regional?.[3] ?? legacy?.[3] ?? '');
    let entry = resolveCompetitionEntry(tournament);
    if (regional && (!entry || !usesLocalizedFootballRoute(entry.competitionId))) return null;
    const geography = scoped ?? regional;
    const country = geography
      ? decodeURIComponent(geography[2])
      : (legacy?.[2] ?? getCountrySlug(entry?.countryKey ?? '', 'en'));
    if (country.includes('/') || tournament.includes('/')) return null;

    let suffix = scoped?.[4] ?? regional?.[4] ?? legacy?.[4] ?? '';
    if (
      !botola &&
      entry &&
      (entry.competitionId === LEAGUE_IDS.BOTOLA_PRO_1 ||
        usesLocalizedFootballRoute(entry.competitionId))
    ) {
      suffix = normalizeFootballSuffix(locale, suffix);
    }
    let editionHubAlias = false;
    if (entry?.editionYear && tournament === entry.publicSlug) {
      const [, year, rest] = /^\/(\d{4})(\/.*)?$/.exec(suffix) ?? [];
      const competitionId = entry.competitionId;
      const namedEdition =
        year &&
        ALL_ENTRIES.find(
          (candidate) =>
            candidate.publicSlug === tournament &&
            candidate.competitionId === competitionId &&
            candidate.editionYear === Number(year),
        );
      if (namedEdition) {
        entry = namedEdition;
        suffix = rest ?? '';
      } else {
        // The yearless entry point shows the latest named edition using its canonical metadata.
        editionHubAlias = path === buildCompetitionSeriesHref(entry, locale);
      }
    }
    return { locale, country, tournament, suffix, entry, editionHubAlias };
  } catch {
    return null;
  }
}

/** Let the edge resolve a competition alias before applying the trailing-slash redirect. */
export function competitionPathWithoutTrailingSlash(pathname: string): string | null {
  if (!/^\/(ar|fr|en)\/.+\/$/.test(pathname)) return null;
  const normalized = pathname.replace(/\/+$/, '');
  if (
    parseCompetitionPath(normalized)?.entry ||
    resolveBotolaCalendarPath(normalized) ||
    isBotolaTrackerPath(normalized) ||
    parseBotolaSectionPath(normalized.slice(3), normalized.slice(1, 3) as Locale)
  ) {
    return normalized;
  }
  return null;
}

export function rewriteCompetitionPath(pathname: string, locale: Locale): string | null {
  const route = parseCompetitionPath(pathname);
  if (!route?.entry || !isCompetitionCountryAlias(route.entry, route.country)) return null;
  if (route.entry.competitionId === LEAGUE_IDS.BOTOLA_PRO_1) {
    return botolaPublicPath(locale, route.suffix);
  }
  if (usesLocalizedFootballRoute(route.entry.competitionId)) {
    return competitionEditionPath(route.entry, locale, null, null, route.suffix);
  }
  if (route.entry.editionYear) {
    const [, year, suffix] = /^\/(\d{4})(\/.*)?$/.exec(route.suffix) ?? [];
    if (year) {
      return `${competitionEditionPath(route.entry, locale, Number(year), null)}${suffix ?? ''}`;
    }
  }
  return `${canonicalCompetitionPath(route.entry, locale)}${route.suffix}`;
}

export function isCompetitionCountryAlias(entry: MegaMenuEntry, requested: string): boolean {
  const value = requested.normalize('NFC').toLowerCase();
  const namedSlug = getCountrySlug(entry.countryKey, 'en');
  const geography = competitionGeography(entry);
  if (value === geography || (geography === 'world' && value === 'international')) return true;
  if (countryDirectoryCodeFromSlug(namedSlug)?.toLowerCase() === value) return true;
  return locales.some((locale) => getCountrySlug(entry.countryKey, locale).toLowerCase() === value);
}

/** Canonical locale country and competition aliases, retaining the remainder of the URL. */
export function canonicalCompetitionRedirect(pathname: string): string | null {
  const route = parseCompetitionPath(pathname);
  if (!route?.entry || route.editionHubAlias) return null;
  const target = rewriteCompetitionPath(pathname, route.locale);
  return target && new URL(target, BASE_URL).pathname !== new URL(pathname, BASE_URL).pathname
    ? target
    : null;
}
