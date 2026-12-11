import type { TrackerEdition } from '@/lib/competitions/standings-tracker';

export type TrackerMetric = 'rank' | 'points';

export type TrackerComparisonQuery = {
  chartClubs?: string | string[];
  chartMetric?: string | string[];
  chartRound?: string | string[];
};

export interface TrackerComparison {
  clubIds: number[];
  metric: TrackerMetric;
  round: number;
}

export const TRACKER_CLUB_LIMIT = 3;

export const BOTOLA_CHART_SERIES = [
  { color: '#006f4d', dash: '', marker: 'circle' },
  { color: '#b82440', dash: '8 4', marker: 'square' },
  { color: '#3853c8', dash: '2 5', marker: 'diamond' },
] as const;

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
  const defaults = latest?.rows.map(({ teamId }) => teamId) ?? edition.teams.map(({ id }) => id);
  return {
    clubIds: ids.size ? [...ids] : defaults.slice(0, TRACKER_CLUB_LIMIT),
    metric: query.chartMetric === 'points' ? 'points' : 'rank',
    round: requestedRound != null && requestedRound <= maxRound ? requestedRound : maxRound,
  };
}

export function trackerComparisonQuery(search: URLSearchParams): TrackerComparisonQuery {
  return {
    chartClubs:
      search.getAll('chartClubs').length > 1 ? undefined : (search.get('chartClubs') ?? undefined),
    chartMetric:
      search.getAll('chartMetric').length > 1
        ? undefined
        : (search.get('chartMetric') ?? undefined),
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
  search.set('chartMetric', comparison.metric);
  search.set('chartRound', String(comparison.round));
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

export function trackerSnapshotDelta(
  edition: TrackerEdition,
  teamId: number,
  round: number,
  metric: TrackerMetric,
) {
  const selected = trackerSnapshot(edition, teamId, round);
  const previous = trackerSnapshot(edition, teamId, round - 1);
  if (!selected || !previous) return null;
  return metric === 'rank' ? previous.rank - selected.rank : selected.points - previous.points;
}

export function trackerMetricAxis(metric: TrackerMetric, rankCount: number, values: number[]) {
  if (metric === 'rank') {
    return {
      min: 1,
      max: Math.max(2, rankCount),
      ticks: Array.from({ length: rankCount }, (_, index) => index + 1),
    };
  }

  const min = Math.min(0, ...values);
  const max = Math.max(0, min + 1, ...values);
  const quantum = Math.pow(10, Math.floor(Math.log10((max - min) / 6)));
  const step = Math.max(1, Math.ceil((max - min) / 6 / quantum) * quantum);
  const floor = Math.floor(min / step) * step;
  const ceiling = Math.ceil(max / step) * step;
  return {
    min: floor,
    max: ceiling,
    ticks: Array.from({ length: (ceiling - floor) / step + 1 }, (_, index) => floor + index * step),
  };
}
