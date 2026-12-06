import { BOTOLA_AR_HUB_PATH } from './botola-calendar-urls';
import { BOTOLA_URL_SEASON, botolaRoundPath, parseBotolaRoundPath } from './botola-round-urls';
import { BOTOLA_SEASON_OPENER_COMPETITION_ID } from './botola-season-opener';
import { type Locale } from '@/lib/i18n/config';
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
  competitionRouteBase,
  isCompetitionCountryAlias,
  parseCompetitionPath,
} from './competition-canonical';
import { COMPETITION_TAB_WORDS } from './competition-tab-redirects';
import { lookupCompetitionRounds, lookupSeasonSnapshot } from './competition-season-lookup';
import { competitionRoundSlugs, supportsCompetitionBracket } from './competition-rounds';
import type { SeasonSnapshot } from './competition-season-redirect';

type Resolution =
  | { kind: 'missing' }
  | { kind: 'unavailable' }
  | { kind: 'redirect'; pathname: string; dropSeasonQuery: boolean; status: 301 | 307 | 308 };

const MISSING = { kind: 'missing' } as const;
const COMPETITION_PREFIX = /^\/(fr|en|ar)\/competition(?:\/|$)/;
const LEAF = /^(?:\/(\d{4}))?(?:\/(bracket|round\/([^/]+)))?$/;
// Next appends a base-36 suffix to metadata files inside a route group.
const OPEN_GRAPH_IMAGE = /^\/opengraph-image(?:-[a-z0-9]{1,6})?(?:\/[^/]+)?$/;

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
): Promise<Resolution | null> {
  const botolaRound = parseBotolaRoundPath(pathname);
  if (!botolaRound && !COMPETITION_PREFIX.test(pathname) && pathname !== BOTOLA_AR_HUB_PATH) {
    return null;
  }
  const competitionPath = botolaRound
    ? `/${botolaRound.locale}/competition/maroc/botola-pro/${BOTOLA_URL_SEASON}/round/${botolaRound.round}`
    : pathname;
  const route = parseCompetitionPath(competitionPath);
  if (!route?.entry || !isCompetitionCountryAlias(route.entry, route.country)) return MISSING;
  const { entry, locale, suffix } = route;
  const competitionId = entry.competitionId;
  const base = canonicalCompetitionPath(entry, locale);
  const redirect = (
    target: string,
    dropSeasonQuery = false,
    status: 301 | 307 | 308 = 308,
  ): Resolution | null =>
    dropSeasonQuery || !samePath(pathname, target)
      ? { kind: 'redirect', pathname: target, dropSeasonQuery, status }
      : null;

  const isOldTab = COMPETITION_TAB_WORDS.some((tab) => suffix === `/${tab}`);
  const routeBase = competitionRouteBase(entry, locale);
  if (OPEN_GRAPH_IMAGE.test(suffix)) return redirect(`${routeBase}${suffix}`);
  if (suffix === '/tracker') {
    return supportsLeagueStandingsTracker(competitionId)
      ? redirect(`${routeBase}/tracker`, false, 301)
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
  if (!explicit && !section)
    return redirect(base, false, isOldTab || routeBase === base ? 301 : 308);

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

    let canonicalSection = bracket ? '/bracket' : '';
    if (round && season != null) {
      const roundAlias = resolveRedirectRoundSlug(competitionId, round, season);
      if (
        round === KNOCKOUT_OPEN_SLUG &&
        !roundAlias &&
        supportsCompetitionBracket(competitionId)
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
        if (competitionId === BOTOLA_SEASON_OPENER_COMPETITION_ID && season === BOTOLA_URL_SEASON) {
          return redirect(botolaRoundPath(locale, canonicalRound), false, seasonPath ? 308 : 307);
        }
        canonicalSection = `/round/${canonicalRound}`;
      }
    }

    // Keep a bookmarked annual year URL routable through a season rollover. Its rendered
    // canonical points to the equivalent base during the current season.
    const stableYear = seasonPath && !dedicated && season === currentYear ? null : currentYear;
    const canonicalBase =
      canonicalSection && season === stableYear && routeBase !== base && !dedicated
        ? routeBase
        : competitionEditionPath(entry, locale, season, stableYear);
    return redirect(`${canonicalBase}${canonicalSection}`, querySeason != null);
  } catch {
    // A failed data check cannot establish a real 404.
    return { kind: 'unavailable' };
  }
}
