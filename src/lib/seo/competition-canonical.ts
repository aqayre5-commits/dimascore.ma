/**
 * Canonical competition path for a locale, and a 301 target when the request used
 * another locale's country or tournament slug (for example /en/.../maroc/botola-pro).
 */

import {
  BOTOLA_AR_HUB_PATH,
  BOTOLA_AR_RENDER_HUB,
  BOTOLA_COMPETITION_HUB,
} from './botola-calendar-urls';
import { botolaRoundPath, BOTOLA_URL_SEASON } from './botola-round-urls';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { defaultLocale, locales, type Locale } from '@/lib/i18n/config';
import { buildCompetitionHref, type MegaMenuEntry } from '@/lib/constants/competitions-mega-menu';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { getCountrySlug } from '@/lib/constants/country-slugs';
import { getCupContentForSeason } from '@/lib/constants/cup-content';
import { BASE_URL } from '@/lib/constants/site';

export function canonicalCompetitionPath(entry: MegaMenuEntry, locale: Locale): string {
  return buildCompetitionHref(entry, locale);
}

/** An edition with its own localized hub always uses that slug. Other past editions add a year. */
export function competitionRouteBase(entry: MegaMenuEntry, locale: Locale): string {
  return locale === 'ar' && entry.competitionId === LEAGUE_IDS.BOTOLA_PRO_1
    ? BOTOLA_AR_RENDER_HUB
    : canonicalCompetitionPath(entry, locale);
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
  return year === currentYear ? base : `${competitionRouteBase(entry, locale)}/${year}`;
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

const COMPETITION_PATH_RE = /^\/(fr|en|ar)\/competition\/([^/]+)\/([^/]+)(\/.*)?$/;

export function parseCompetitionPath(pathname: string) {
  const path = new URL(pathname, BASE_URL).pathname;
  const nativePath = path === BOTOLA_AR_HUB_PATH ? BOTOLA_AR_RENDER_HUB : pathname;
  const match = COMPETITION_PATH_RE.exec(nativePath);
  if (!match) return null;
  const [, locale, rawCountry, rawTournament, suffix = ''] = match;
  try {
    const country = decodeURIComponent(rawCountry);
    const tournament = decodeURIComponent(rawTournament);
    if (country.includes('/') || tournament.includes('/')) return null;
    return {
      locale: locale as Locale,
      country,
      tournament,
      suffix,
      entry: resolveCompetitionEntry(tournament),
    };
  } catch {
    return null;
  }
}

export function rewriteCompetitionPath(pathname: string, locale: Locale): string | null {
  const route = parseCompetitionPath(pathname);
  if (!route?.entry) return null;
  const base = route.suffix
    ? competitionRouteBase(route.entry, locale)
    : canonicalCompetitionPath(route.entry, locale);
  return `${base}${route.suffix}`;
}

export function isCompetitionCountryAlias(entry: MegaMenuEntry, requested: string): boolean {
  const value = requested.normalize('NFC').toLowerCase();
  return locales.some((locale) => getCountrySlug(entry.countryKey, locale).toLowerCase() === value);
}

/** Canonical locale country and competition aliases, retaining the remainder of the URL. */
export function canonicalCompetitionRedirect(pathname: string): string | null {
  const route = parseCompetitionPath(pathname);
  if (!route?.entry) return null;
  const target = rewriteCompetitionPath(pathname, route.locale)!;
  const source =
    new URL(pathname, BASE_URL).pathname === BOTOLA_AR_HUB_PATH
      ? BOTOLA_COMPETITION_HUB.ar
      : `/${route.locale}/competition/${route.country}/${route.tournament}${route.suffix}`;
  return target === source ? null : target;
}
