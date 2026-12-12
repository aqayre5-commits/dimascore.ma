import type { TrackerEdition } from '@/lib/competitions/standings-tracker';
import { POSITION_HISTORY_STYLES } from './position-history-model';

export type TrackerRange = 'recent' | 'whole';

export type TrackerComparisonQuery = {
  chartClubs?: string | string[];
  chartRange?: string | string[];
  chartRound?: string | string[];
};

export interface TrackerComparison {
  clubIds: number[];
  round: number;
  range: TrackerRange;
}

export const TRACKER_CLUB_LIMIT = POSITION_HISTORY_STYLES.length;

function positiveInteger(value: string | string[] | undefined): number | null {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}

export function resolveTrackerComparison(
  edition: TrackerEdition,
  query: TrackerComparisonQuery,
): TrackerComparison {
  const latest = edition.weeks.at(-1);
  const maxRound = latest?.number ?? 1;
  const teams = new Set(edition.teams.map(({ id }) => id));
  const ids = new Set<number>();
  if (typeof query.chartClubs === 'string') {
    for (const item of query.chartClubs.split(',', TRACKER_CLUB_LIMIT + 1)) {
      const id = positiveInteger(item);
      if (id != null && teams.has(id)) ids.add(id);
      if (ids.size === TRACKER_CLUB_LIMIT) break;
    }
  }

  const requestedRound = positiveInteger(query.chartRound);
  const defaultClub = latest?.rows.find(({ teamId }) => teams.has(teamId))?.teamId;
  const fallback = defaultClub ?? edition.teams[0]?.id;
  return {
    clubIds: ids.size ? [...ids] : fallback == null ? [] : [fallback],
    round: requestedRound != null && requestedRound <= maxRound ? requestedRound : maxRound,
    range: query.chartRange === 'whole' ? 'whole' : 'recent',
  };
}

export function trackerComparisonQuery(search: URLSearchParams): TrackerComparisonQuery {
  return {
    chartClubs:
      search.getAll('chartClubs').length > 1 ? undefined : (search.get('chartClubs') ?? undefined),
    chartRange:
      search.getAll('chartRange').length > 1 ? undefined : (search.get('chartRange') ?? undefined),
    chartRound:
      search.getAll('chartRound').length > 1 ? undefined : (search.get('chartRound') ?? undefined),
  };
}

export function setTrackerComparisonParams(
  search: URLSearchParams,
  comparison: TrackerComparison,
  seasonStart: number,
) {
  search.set('season', String(seasonStart));
  search.set('chartClubs', comparison.clubIds.join(','));
  search.set('chartMetric', 'rank');
  search.set('chartRound', String(comparison.round));
  if (comparison.range === 'whole') search.set('chartRange', 'whole');
  else search.delete('chartRange');
}

export function trackerComparisonHref(
  sourceHref: string,
  comparison: TrackerComparison,
  seasonStart: number,
) {
  const url = new URL(sourceHref, 'https://dimascore.invalid');
  setTrackerComparisonParams(url.searchParams, comparison, seasonStart);
  return url.pathname + url.search;
}

export function trackerSnapshot(edition: TrackerEdition, teamId: number, round: number) {
  return edition.weeks
    .find(({ number }) => number === round)
    ?.rows.find((row) => row.teamId === teamId);
}

export function trackerSnapshotDelta(edition: TrackerEdition, teamId: number, round: number) {
  const selected = trackerSnapshot(edition, teamId, round);
  const previous = trackerSnapshot(edition, teamId, round - 1);
  return selected && previous ? previous.rank - selected.rank : null;
}
