import { describe, expect, it } from 'vitest';
import {
  resolveTrackerComparison,
  trackerComparisonHref,
  trackerComparisonQuery,
  trackerMetricAxis,
  trackerSnapshotDelta,
} from '@/components/league/tracker/botola-tracker-comparison';
import type { TrackerEdition, TrackerRow } from '@/lib/competitions/standings-tracker';

const teams = [14, 29, 37, 42].map((id) => ({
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
      rows: [row(29, 1, 8), row(14, 2, 7), row(37, 3, 4), row(42, 4, 2)],
      results: [],
    },
  ],
};

describe('Botola Tracker comparison', () => {
  it('defaults to the latest snapshot and three real clubs', () => {
    expect(resolveTrackerComparison(edition, {})).toEqual({
      clubIds: [29, 14, 37],
      metric: 'rank',
      round: 4,
    });
  });

  it('keeps validated unique clubs and allows missing rounds as explicit gaps', () => {
    expect(
      resolveTrackerComparison(edition, {
        chartClubs: '29,900,29,37',
        chartMetric: 'points',
        chartRound: '2',
      }),
    ).toEqual({ clubIds: [29, 37], metric: 'points', round: 2 });
    expect(
      resolveTrackerComparison(edition, {
        chartClubs: ['14', '29'],
        chartMetric: 'wrong',
        chartRound: '5',
      }),
    ).toEqual({ clubIds: [29, 14, 37], metric: 'rank', round: 4 });
  });

  it('retains the season and selection in copied links and rejects duplicated query keys', () => {
    const selected = { clubIds: [29, 42], metric: 'points' as const, round: 2 };
    const source = '/ar/football/morocco/botola-pro/tracker?season=2026';
    const href = trackerComparisonHref(source, selected, 2026);
    const url = new URL(href, 'https://dimascore.ma');
    expect(url.pathname).toBe('/ar/football/morocco/botola-pro/tracker');
    expect(url.searchParams.get('season')).toBe('2026');
    expect(resolveTrackerComparison(edition, trackerComparisonQuery(url.searchParams))).toEqual(
      selected,
    );
    expect(
      trackerComparisonQuery(new URLSearchParams('chartRound=1&chartRound=3')).chartRound,
    ).toBeUndefined();
  });

  it('displays deltas only between adjacent snapshots with values for that club', () => {
    expect(trackerSnapshotDelta(edition, 14, 1, 'rank')).toBeNull();
    expect(trackerSnapshotDelta(edition, 14, 3, 'rank')).toBeNull();
    expect(trackerSnapshotDelta(edition, 14, 4, 'rank')).toBe(-1);
    expect(trackerSnapshotDelta(edition, 29, 4, 'points')).toBe(3);
    expect(trackerSnapshotDelta(edition, 42, 4, 'points')).toBe(2);
  });

  it('covers all ranks and uses observed cumulative points, including deductions', () => {
    expect(trackerMetricAxis('rank', 16, [1, 2, 3])).toEqual({
      min: 1,
      max: 16,
      ticks: Array.from({ length: 16 }, (_, index) => index + 1),
    });
    const points = trackerMetricAxis('points', 16, [-3, 12, 72]);
    expect(points.min).toBeLessThanOrEqual(-3);
    expect(points.max).toBeGreaterThanOrEqual(72);
    expect(points.ticks).toContain(0);
  });
});
