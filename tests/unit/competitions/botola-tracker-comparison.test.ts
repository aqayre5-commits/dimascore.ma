import { describe, expect, it } from 'vitest';
import {
  resolveTrackerComparison,
  trackerComparisonHref,
  trackerComparisonPreset,
  trackerComparisonQuery,
  trackerPresetClubIds,
  trackerSnapshotDelta,
} from '@/components/league/tracker/botola-tracker-comparison';
import type { TrackerEdition, TrackerRow } from '@/lib/competitions/standings-tracker';

const teams = [14, 29, 37, 42, 61].map((id) => ({
  id,
  name: String(id),
  logo: null,
}));

function row(teamId: number, rank: number, points: number): TrackerRow {
  return {
    teamId,
    rank,
    points,
    played: 2,
    goalDifference: 0,
    previousRank: null,
  };
}

const edition: TrackerEdition = {
  teams,
  weeks: [
    { number: 1, cutoff: '2026-09-27', rows: [row(14, 2, 1)], results: [] },
    {
      number: 3,
      cutoff: '2026-10-11',
      rows: [row(14, 1, 7), row(29, 2, 5), row(37, 3, 3), row(42, 4, 0)],
      results: [],
    },
    {
      number: 4,
      cutoff: '2026-10-18',
      rows: [row(29, 1, 8), row(14, 2, 7), row(37, 3, 4), row(42, 4, 2), row(61, 5, 0)],
      results: [],
    },
  ],
};

describe('Botola Tracker comparison', () => {
  it('defaults to the top four from the latest snapshot', () => {
    expect(resolveTrackerComparison(edition, {})).toEqual({
      clubIds: [29, 14, 37, 42],
      round: 4,
      range: 'recent',
    });
  });

  it('uses ordered standings for both presets and identifies restored custom selections', () => {
    const top = trackerPresetClubIds(edition, 'top');
    const bottom = trackerPresetClubIds(edition, 'bottom');
    expect(top).toEqual([29, 14, 37, 42]);
    expect(bottom).toEqual([14, 37, 42, 61]);
    expect(trackerComparisonPreset(edition, top)).toBe('top');
    expect(trackerComparisonPreset(edition, bottom)).toBe('bottom');
    expect(trackerComparisonPreset(edition, [29, 61, 37, 42])).toBe('custom');
  });

  it('opens old points links with the same clubs and round in the rank chart', () => {
    const params = new URLSearchParams(
      'chartClubs=29,900,29,37,14&chartMetric=points&chartRound=2',
    );
    expect(resolveTrackerComparison(edition, trackerComparisonQuery(params))).toEqual({
      clubIds: [29, 37, 14],
      round: 2,
      range: 'recent',
    });
    expect(resolveTrackerComparison(edition, { chartClubs: '29,37,14,42,61' }).clubIds).toEqual([
      29, 37, 14, 42,
    ]);
    expect(
      resolveTrackerComparison(edition, {
        chartClubs: ['14', '29'],
        chartRound: '5',
      }),
    ).toEqual({ clubIds: [29, 14, 37, 42], round: 4, range: 'recent' });
  });

  it('retains the season, clubs, round and range in copied links', () => {
    const selected = { clubIds: [29, 42], round: 2, range: 'whole' as const };
    const source = '/ar/football/morocco/botola-pro/tracker?season=2026&chartMetric=points';
    const href = trackerComparisonHref(source, selected, 2026);
    const url = new URL(href, 'https://dimascore.ma');
    expect(url.pathname).toBe('/ar/football/morocco/botola-pro/tracker');
    expect(url.searchParams.get('season')).toBe('2026');
    expect(url.searchParams.get('chartMetric')).toBe('rank');
    expect(resolveTrackerComparison(edition, trackerComparisonQuery(url.searchParams))).toEqual(
      selected,
    );
    expect(
      trackerComparisonQuery(new URLSearchParams('chartRound=1&chartRound=3')).chartRound,
    ).toBeUndefined();
  });

  it('displays rank deltas only between adjacent snapshots with values for that club', () => {
    expect(trackerSnapshotDelta(edition, 14, 1)).toBeNull();
    expect(trackerSnapshotDelta(edition, 14, 3)).toBeNull();
    expect(trackerSnapshotDelta(edition, 14, 4)).toBe(-1);
  });
});
