import type { TrackerEdition } from '@/lib/competitions/standings-tracker';
import { POSITION_HISTORY_STYLES, type BotolaComparisonPreset } from './position-history-model';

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

export function trackerPresetClubIds(
  edition: TrackerEdition,
  preset: Exclude<BotolaComparisonPreset, 'custom'>,
): number[] {
  const teams = new Set(edition.teams.map(({ id }) => id));
  const rankedIds = (edition.weeks.at(-1)?.rows ?? []).flatMap(({ teamId }) =>
    teams.has(teamId) ? [teamId] : [],
  );
  if (!rankedIds.length) return [...teams].slice(0, TRACKER_CLUB_LIMIT);
  return preset === 'bottom'
    ? rankedIds.slice(-TRACKER_CLUB_LIMIT)
    : rankedIds.slice(0, TRACKER_CLUB_LIMIT);
}

export function trackerComparisonPreset(
  edition: TrackerEdition,
  clubIds: readonly number[],
): BotolaComparisonPreset {
  for (const preset of ['top', 'bottom'] as const) {
    const ranked = trackerPresetClubIds(edition, preset);
    if (ranked.length === clubIds.length && ranked.every((id, index) => id === clubIds[index])) {
      return preset;
    }
  }
  return 'custom';
}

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
  return {
    clubIds: ids.size ? [...ids] : trackerPresetClubIds(edition, 'top'),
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

export function trackerComparisonClubs(edition: TrackerEdition, clubIds: readonly number[]) {
  const teams = new Map(edition.teams.map((team) => [team.id, team]));
  return clubIds.flatMap((teamId, index) => {
    const team = teams.get(teamId);
    if (!team) return [];
    return [
      {
        team,
        id: teamId,
        style: POSITION_HISTORY_STYLES[index],
        snapshots: edition.weeks.map(({ number, rows }) => {
          const row = rows.find((item) => item.teamId === teamId);
          return {
            round: number,
            rank: row?.rank ?? null,
            points: row?.points ?? null,
            played: row?.played ?? null,
          };
        }),
      },
    ];
  });
}

export function trackerSnapshotDelta(edition: TrackerEdition, teamId: number, round: number) {
  const selected = trackerSnapshot(edition, teamId, round);
  const previous = trackerSnapshot(edition, teamId, round - 1);
  return selected && previous ? previous.rank - selected.rank : null;
}
