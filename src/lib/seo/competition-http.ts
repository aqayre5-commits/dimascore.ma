import { PREMIER_LEAGUE_ID } from '@/lib/competitions/premier-league-featured';
import { premierLeagueCalendarPath } from './premier-league-calendar-urls';
import { CHAMPIONS_LEAGUE_ID, championsLeagueLinkPath } from './champions-league-link-urls';
import type { Locale } from '@/lib/i18n/config';
import { BOTOLA_URL_SEASON, botolaRoundPath, parseBotolaRoundPath } from './botola-round-urls';
import { botolaPublicPath } from './botola-public-routes';
import { BOTOLA_SEASON_OPENER_COMPETITION_ID } from './botola-season-opener';
import { supportsLeagueStandingsTracker } from '@/lib/competitions/standings-tracker-policy';
import { findEditionYearBySlug, getCupContentForSeason } from '@/lib/constants/cup-content';
import {
  allowedSeasons,
  publicEditionYears,
  seasonRetention,
} from '@/lib/competitions/allowed-seasons';
import {
  isThirdPlaceRound,
  KNOCKOUT_OPEN_SLUG,
  THIRD_PLACE_SLUG,
} from '@/lib/competitions/group-stage';
import { resolveRedirectRoundSlug } from '@/lib/competitions/round-redirect';
import {
  canonicalCompetitionPath,
  competitionEditionPath,
  isCompetitionCountryAlias,
  parseCompetitionPath,
} from './competition-canonical';
import { isDomesticLeague } from '@/lib/constants/competitions-mega-menu';
import { COMPETITION_TAB_WORDS, parseLeagueSection } from './competition-tab-redirects';
import { lookupCompetitionRounds, lookupSeasonSnapshot } from './competition-season-lookup';
import { competitionRoundSlugs, supportsCompetitionBracket } from './competition-rounds';
import type { SeasonSnapshot } from './competition-season-redirect';

type Resolution =
  | { kind: 'missing' }
  | { kind: 'unavailable' }
  | { kind: 'view'; pathname: string; locale: Locale }
  | { kind: 'redirect'; pathname: string; dropSeasonQuery: boolean; status: 301 | 307 | 308 };

const MISSING = { kind: 'missing' } as const;
const COMPETITION_PREFIX = /^\/(fr|en|ar)\/(?:competition|competitions|leagues)(?:\/|$)/;
const LEAF = /^(?:\/(\d{4}))?(?:\/(bracket|round\/([^/]+)))?$/;
const CHAMPIONS_LEAGUE_SECTION = /^\/(?:([1-9]\d{3})\/)?(calendar|fixtures|stats)$/;
// Next appends a base-36 suffix to metadata files inside a route group.
const OPEN_GRAPH_IMAGE = /^\/opengraph-image(?:-[a-z0-9]{1,6})?(?:\/[^/]+)?$/;

async function loadChampionsLeagueSection(year: number, section: 'calendar' | 'fixtures' | 'stats') {
  if (section === 'calendar') {
    const { hasChampionsLeagueCalendarData } = await import('./champions-league-calendar-data');
    return hasChampionsLeagueCalendarData(year);
  }
  const { hasChampionsLeagueSectionData } = await import('./champions-league-section-data');
  return hasChampionsLeagueSectionData(CHAMPIONS_LEAGUE_ID, year, section);
}

export function competitionPublicSeasons(
  competitionId: number,
  snapshot: SeasonSnapshot,
  now = new Date(),
) {
  const currentYear =
    seasonRetention(competitionId) === 'latest-only'
      ? (allowedSeasons(competitionId, snapshot.availableSeasons, now)[0] ?? null)
      : snapshot.currentSeasonYear;
  return {
    currentYear,
    years: publicEditionYears(competitionId, snapshot.availableSeasons, currentYear, now),
  };
}

function samePath(a: string, b: string): boolean {
  return (
    new URL(a, 'https://dimascore.invalid').pathname ===
    new URL(b, 'https://dimascore.invalid').pathname
  );
}

/** Resolve aliases and missing editions/sections before the partial prerender writes headers. */
export async function resolveCompetitionRequest(
  pathname: string,
  query: URLSearchParams,
  loadSeasons: typeof lookupSeasonSnapshot = lookupSeasonSnapshot,
  loadRounds: typeof lookupCompetitionRounds = lookupCompetitionRounds,
  loadChampionsLeagueData: typeof loadChampionsLeagueSection = loadChampionsLeagueSection,
): Promise<Resolution | null> {
  const botolaRound = parseBotolaRoundPath(pathname);
  if (!botolaRound && !COMPETITION_PREFIX.test(pathname) && !parseCompetitionPath(pathname)) {
    return null;
  }
  const competitionPath = botolaRound
    ? `/${botolaRound.locale}/competition/maroc/botola-pro/${BOTOLA_URL_SEASON}/round/${botolaRound.round}`
    : pathname;
  const route = parseCompetitionPath(competitionPath);
  if (!route?.entry || !isCompetitionCountryAlias(route.entry, route.country)) return MISSING;
  const { entry, locale, suffix } = route;
  const competitionId = entry.competitionId;
  const isBotola = competitionId === BOTOLA_SEASON_OPENER_COMPETITION_ID;
  const migratingBotola = isBotola && !samePath(pathname, botolaPublicPath(locale, suffix));
  const base = canonicalCompetitionPath(entry, locale);
  const redirect = (
    target: string,
    dropSeasonQuery = false,
    status: 301 | 307 | 308 = 308,
  ): Resolution | null =>
    dropSeasonQuery || !samePath(pathname, target)
      ? {
          kind: 'redirect',
          pathname: target,
          dropSeasonQuery,
          status: migratingBotola && status !== 307 ? 301 : status,
        }
      : null;

  const calendar = /^\/([1-9]\d{3})\/calendar$/.exec(suffix);
  if (competitionId === PREMIER_LEAGUE_ID && calendar) {
    const year = Number(calendar[1]);
    try {
      const { years } = competitionPublicSeasons(competitionId, await loadSeasons(competitionId));
      if (!years.includes(year)) return MISSING;
      const { type, rounds } = await loadRounds(competitionId, year);
      if (type !== 'League' || !rounds.some(({ roundNumber }) => (roundNumber ?? 0) > 0)) {
        return MISSING;
      }
      return redirect(premierLeagueCalendarPath(locale, year), query.has('season'));
    } catch {
      return { kind: 'unavailable' };
    }
  }

  const championsSection =
    competitionId === CHAMPIONS_LEAGUE_ID ? CHAMPIONS_LEAGUE_SECTION.exec(suffix) : null;
  if (championsSection) {
    const section = championsSection[2] as 'calendar' | 'fixtures' | 'stats';
    const requestedYear = championsSection[1] ?? query.get('season');
    if (requestedYear != null && !/^[1-9]\d{3}$/.test(requestedYear)) return MISSING;
    try {
      const { currentYear, years } = competitionPublicSeasons(competitionId, await loadSeasons(competitionId));
      const year = requestedYear == null ? currentYear : Number(requestedYear);
      if (year == null || !years.includes(year)) return MISSING;
      if (await loadChampionsLeagueData(year, section)) {
        const target = championsLeagueLinkPath(locale, year, currentYear, section);
        const floatingAlias =
          section === 'calendar' ? requestedYear == null : year === currentYear && requestedYear != null;
        const rendererYear = section !== 'calendar' && year === currentYear ? 'current' : year;
        return redirect(target, query.has('season'), floatingAlias ? 307 : 308) ?? {
          kind: 'view',
          pathname: `/${locale}/champions-league-view/${section}/${rendererYear}`,
          locale,
        };
      }
      // Undated Fixtures and Stats aliases still lead to the hub without section data.
    } catch {
      return { kind: 'unavailable' };
    }
  }

  const leagueSection = isDomesticLeague(entry) && parseLeagueSection(suffix);
  if (leagueSection) {
    const selected = leagueSection.year ?? query.get('season');
    const section = `/${leagueSection.tab}`;
    if (selected == null)
      return redirect(competitionEditionPath(entry, locale, null, null, section));
    if (!/^[1-9]\d{3}$/.test(String(selected))) return MISSING;
    try {
      const { currentYear, years } = competitionPublicSeasons(
        competitionId,
        await loadSeasons(competitionId),
      );
      const year = Number(selected);
      if (!years.includes(year)) return MISSING;
      return redirect(
        competitionEditionPath(entry, locale, year, currentYear, section),
        query.has('season'),
        year === currentYear ? 307 : 308,
      );
    } catch {
      return { kind: 'unavailable' };
    }
  }
  const isOldTab = COMPETITION_TAB_WORDS.some((tab) => suffix === `/${tab}`);
  if (OPEN_GRAPH_IMAGE.test(suffix)) return redirect(`${base}${suffix}`);
  if (suffix === '/tracker') {
    return supportsLeagueStandingsTracker(competitionId)
      ? redirect(competitionEditionPath(entry, locale, null, null, suffix), false, 301)
      : MISSING;
  }
  const leaf = LEAF.exec(isOldTab ? '' : suffix);
  if (!leaf) return MISSING;

  const [, seasonPath, section, rawRound] = leaf;
  const bracket = section === 'bracket';
  if (bracket && !supportsCompetitionBracket(competitionId)) return MISSING;

  const canTakeQuerySeason = !seasonPath && (!section || bracket);
  const querySeason = canTakeQuerySeason ? query.get('season') : null;
  if (querySeason != null && !/^\d{4}$/.test(querySeason)) return MISSING;
  const explicit = seasonPath ?? querySeason;
  if (!explicit && !section) {
    return route.editionHubAlias ? null : redirect(base, false, isOldTab ? 301 : 308);
  }

  let round: string | undefined;
  try {
    round = rawRound ? decodeURIComponent(rawRound) : undefined;
  } catch {
    return MISSING;
  }
  if (round && !/^[\w-]+$/.test(round)) return MISSING;

  try {
    const snapshot = await loadSeasons(competitionId);
    const { currentYear, years } = competitionPublicSeasons(competitionId, snapshot);
    const namedYear = findEditionYearBySlug(competitionId, entry.slugs.en);
    const season = explicit ? Number(explicit) : (namedYear ?? currentYear);
    if (explicit && (season == null || !years.includes(season))) return MISSING;
    const dedicated = season == null ? undefined : getCupContentForSeason(competitionId, season);
    if (season == null && section) return MISSING;
    if (section && season != null && !years.includes(season) && !dedicated) return MISSING;
    if (bracket && season != null && !supportsCompetitionBracket(competitionId, season))
      return MISSING;

    let canonicalSection = bracket ? '/bracket' : '';
    if (round && season != null) {
      const roundAlias = resolveRedirectRoundSlug(competitionId, round, season);
      if (
        round === KNOCKOUT_OPEN_SLUG &&
        !roundAlias &&
        supportsCompetitionBracket(competitionId, season)
      ) {
        canonicalSection = '/bracket';
      } else {
        const rounds = await loadRounds(competitionId, season);
        const numericAlias =
          rounds.type === 'League' ? /^(?:round-|matchday-)?(\d+)$/.exec(round) : null;
        const normalized = numericAlias ? String(Number(numericAlias[1])) : (roundAlias ?? round);
        const { available } = competitionRoundSlugs(competitionId, season, rounds);
        const canonicalRound =
          isThirdPlaceRound(normalized) && available.has(THIRD_PLACE_SLUG)
            ? THIRD_PLACE_SLUG
            : normalized;
        if (!available.has(canonicalRound)) return MISSING;
        if (isBotola) {
          return redirect(
            botolaRoundPath(locale, canonicalRound, season),
            false,
            seasonPath ? 308 : 307,
          );
        }
        canonicalSection = `/round/${canonicalRound}`;
      }
    }

    // Keep a bookmarked annual year URL routable through a season rollover. Its rendered
    // canonical points to the equivalent base during the current season.
    const stableYear = seasonPath && !dedicated && season === currentYear ? null : currentYear;
    return redirect(
      competitionEditionPath(entry, locale, season, stableYear, canonicalSection),
      querySeason != null,
    );
  } catch {
    // A failed data check cannot establish a real 404.
    return { kind: 'unavailable' };
  }
}
