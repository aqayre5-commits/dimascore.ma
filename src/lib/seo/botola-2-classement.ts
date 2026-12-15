import {
  botola2CompetitionPath,
  botolaSectionPath,
  parseBotolaSectionPath,
} from './botola-section-urls';
import { locales, defaultLocale, type Locale } from '@/lib/i18n/config';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { getLeagueAbout } from '@/lib/constants/league-about-content';
import {
  botolaClassementTableHash,
  botolaClassementTableHashAliases,
} from '@/lib/seo/botola-classement';

/** Botola 2 (API-Football / site SoT). */
export const BOTOLA_2_COMPETITION_ID = LEAGUE_IDS.BOTOLA_2;

/**
 * Locale-canonical slugs for the Botola 2 classement-primary landing.
 * AR uses the Latin FR slug (IMP-001). EN is a distinct English slug.
 * Distinct from Pro (`classement-botola-pro`) so the two landings never collide.
 */
export const BOTOLA_2_CLASSEMENT_SLUGS = {
  fr: 'classement-botola-2',
  en: 'botola-2-standings',
  ar: 'classement-botola-2',
} as const satisfies Record<Locale, string>;

const SLUG_SET = new Set<string>(Object.values(BOTOLA_2_CLASSEMENT_SLUGS));

export const BOTOLA_2_COMPETITION_HUB: Record<Locale, string> = {
  fr: botola2CompetitionPath('fr'),
  en: botola2CompetitionPath('en'),
  ar: botola2CompetitionPath('ar'),
};

export function botola2ClassementSlug(locale: Locale): string {
  return BOTOLA_2_CLASSEMENT_SLUGS[locale];
}

export function botola2ClassementPath(locale: Locale): string {
  return botolaSectionPath(locale, 'second-division-standings');
}

export function isBotola2ClassementSlug(slug: string | undefined): boolean {
  return slug != null && SLUG_SET.has(slug);
}

/**
 * Language-switcher rewrite: any Botola 2 classement slug maps to the target
 * locale's canonical path.
 */
export function rewriteBotola2ClassementPath(pathname: string, newLocale: Locale): string | null {
  return parseBotolaSectionPath(pathname.replace(/^\/(?:ar|fr|en)(?=\/)/, '')) ===
    'second-division-standings'
    ? botola2ClassementPath(newLocale)
    : null;
}

export function botola2ClassementHreflang(baseUrl: string): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const loc of locales) {
    languages[loc] = `${baseUrl}${botola2ClassementPath(loc)}`;
  }
  languages['x-default'] = `${baseUrl}${botola2ClassementPath(defaultLocale)}`;
  return languages;
}

/** Same in-page hashes as Pro classement / competition Classement (LANG-006). */
export const botola2ClassementTableHash = botolaClassementTableHash;
export const botola2ClassementTableHashAliases = botolaClassementTableHashAliases;

export function botola2CompetitionFixturesHref(locale: Locale): string {
  return botola2CompetitionPath(locale, '/fixtures');
}

export function botola2CompetitionStandingsHref(locale: Locale): string {
  return botola2ClassementPath(locale);
}

/** Product SoT season label — never invent 2026/27. */
export function botola2SeasonLabel(seasonYear: number | null | undefined): string {
  return seasonYear != null ? formatSeasonLabel(seasonYear) : '';
}

/**
 * DATA-007: Overview header must not invent club counts.
 * Prefer standings rows, then About/LNFP fact — never the inflated fixture union.
 */
export function botola2HeaderTeamsCount(
  standingTeamIds: Array<number | null | undefined>,
  aboutTeamsValue?: string | null,
): number | undefined {
  const fromStandings = new Set(
    standingTeamIds.filter((id): id is number => typeof id === 'number' && Number.isFinite(id)),
  ).size;
  if (fromStandings > 0) return fromStandings;
  const parsed = aboutTeamsValue != null ? Number.parseInt(aboutTeamsValue, 10) : Number.NaN;
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  return undefined;
}

export function botola2AboutTeamsValue(): string | null {
  return (
    getLeagueAbout(BOTOLA_2_COMPETITION_ID)?.facts.find((f) => f.labelKey === 'teams')?.value.en ??
    null
  );
}
