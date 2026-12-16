import {
  resolveTrackerComparison,
  setTrackerComparisonParams,
  trackerComparisonClubs,
  trackerComparisonHref,
  type TrackerComparisonQuery,
} from '@/components/league/tracker/botola-tracker-comparison';
import { positionHistoryFirstRound } from '@/components/league/tracker/position-history-model';
import {
  trackerShareImageAlt,
  type TrackerShareSnapshot,
} from '@/components/league/tracker/tracker-share-export';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { getStandingsTrackerEdition } from '@/lib/competitions/standings-tracker-data';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { BASE_URL } from '@/lib/constants/site';
import type { Locale } from '@/lib/i18n/config';
import { botolaTrackerPath } from '@/lib/seo/botola-tracker-paths';
import { OG_SIZE } from './og-size';

export async function getBotolaTrackerShare(
  locale: Locale,
  year: number,
  query: TrackerComparisonQuery,
) {
  // The ordinary season page keeps its season artwork. Share links carry both comparison fields.
  if (typeof query.chartClubs !== 'string' || typeof query.chartRound !== 'string') return null;
  const edition = await getStandingsTrackerEdition(LEAGUE_IDS.BOTOLA_PRO_1, year, locale);
  if (!edition) return null;
  const comparison = resolveTrackerComparison(edition, query);
  const observed = edition.weeks.find(({ number }) => number === comparison.round);
  const clubs = trackerComparisonClubs(edition, comparison.clubIds);
  const firstRound = positionHistoryFirstRound(comparison.round, comparison.range);
  if (
    !observed ||
    !clubs.some(({ snapshots }) =>
      snapshots.some(
        ({ round, rank }) => round >= firstRound && round <= comparison.round && rank != null,
      ),
    )
  )
    return null;

  const sourceHref = botolaTrackerPath(locale, year);
  const comparisonHref = trackerComparisonHref(sourceHref, comparison, year);
  const snapshot: TrackerShareSnapshot = {
    locale,
    theme: 'light',
    season: formatSeasonLabel(year),
    seasonStart: year,
    metric: 'rank',
    firstRound,
    selectedRound: comparison.round,
    maxRound: edition.weeks.at(-1)!.number,
    rankCount: edition.teams.length,
    cutoff: observed.cutoff,
    sourceHref,
    comparisonHref,
    clubs: clubs.map(({ id, team, snapshots }) => ({ id, name: team.name, snapshots })),
  };
  const image = new URL('/api/v1/botola/tracker-image', BASE_URL);
  image.searchParams.set('locale', locale);
  setTrackerComparisonParams(image.searchParams, comparison, year);
  return {
    snapshot,
    url: new URL(comparisonHref, BASE_URL).href,
    image: { url: image.href, alt: trackerShareImageAlt(snapshot), type: 'image/png', ...OG_SIZE },
  };
}
