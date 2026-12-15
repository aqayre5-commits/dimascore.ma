import { PgDialect } from 'drizzle-orm/pg-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NormalizedFixturePlayer, NormalizedFixtureWithDetails } from '@/lib/data/types';
import { syncLionsAbroadMatchStats } from '@/lib/ingestion/lions-abroad-match-stats';

const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  getFixturesWithDetails: vi.fn(),
  getFixturePlayers: vi.fn(),
  writeFixturePlayerStats: vi.fn(),
}));

vi.mock('@/lib/ingestion/fixture-player-stats', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ingestion/fixture-player-stats')>()),
  writeFixturePlayerStats: mocks.writeFixturePlayerStats,
}));

const db = { execute: mocks.execute } as unknown as Parameters<typeof syncLionsAbroadMatchStats>[1];
const provider = {
  getFixturesWithDetails: mocks.getFixturesWithDetails,
  getFixturePlayers: mocks.getFixturePlayers,
};
const dialect = new PgDialect();
const claimedAt = '2026-12-05 15:53:00.000123+00';

function fixture(id: number, playerId: number, appeared = false) {
  return {
    id,
    home_team_id: 101,
    away_team_id: 102,
    home_goals: 2,
    away_goals: 0,
    claimed_at: claimedAt,
    tracked: [{ playerId, teamId: 101, appeared, goals: null, assists: null }],
  };
}

function playerFeed(
  playerId: number,
  minutes: number,
  goals: number | null,
): NormalizedFixturePlayer {
  type Stats = NormalizedFixturePlayer['players'][number]['statistics'][number];
  return {
    team: { id: 101, name: 'Home', logo: null },
    players: [
      {
        player: { id: playerId, name: 'Player', photo: null },
        statistics: [{ minutes, rating: null, goals: { total: goals, assists: null } } as Stats],
      },
    ],
  };
}

function detail(
  id: number,
  starters: number[] = [],
  players: NormalizedFixturePlayer[] = [],
): NormalizedFixtureWithDetails {
  return {
    id,
    events: [],
    lineups: [
      {
        team: { id: 101, name: 'Home', logo: null },
        formation: null,
        coach: { id: null, name: null, photo: null },
        startXI: starters.map((id) => ({
          player: { id, name: 'Player', number: 10, pos: null, grid: null },
        })),
        substitutes: [{ player: { id: 99, name: 'Substitute', number: 20, pos: null } }],
      },
    ],
    statistics: [],
    players,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.execute.mockResolvedValue({ rows: [] });
  mocks.getFixturesWithDetails.mockResolvedValue([]);
  mocks.getFixturePlayers.mockResolvedValue([]);
  mocks.writeFixturePlayerStats.mockResolvedValue(1);
});

describe('Lions Abroad match statistics refresh', () => {
  it('limits claims, reserves older fixtures, and excludes unsupported competitions', async () => {
    await expect(syncLionsAbroadMatchStats(provider, db)).resolves.toMatchObject({
      checked: 0,
      providerRequests: 0,
    });
    const query = dialect.sqlToQuery(mocks.execute.mock.calls[0][0]);
    expect(query.sql).toContain('coverage.statistics_players IS TRUE');
    expect(query.sql).toContain('PARTITION BY recent ORDER BY attempted_at NULLS FIRST');
    expect(query.sql).toContain('ON CONFLICT (fixture_id) DO UPDATE');
    expect(query.params.slice(-3)).toEqual([8, 2, 10]);
    expect(provider.getFixturesWithDetails).not.toHaveBeenCalled();
  });

  it('releases only this run’s precise claims when the entire batch fails', async () => {
    mocks.execute.mockResolvedValueOnce({ rows: [fixture(11, 1), fixture(12, 2)] });
    provider.getFixturesWithDetails.mockRejectedValueOnce(new Error('Provider batch unavailable'));

    await expect(syncLionsAbroadMatchStats(provider, db)).resolves.toMatchObject({
      checked: 2,
      pending: 2,
      failed: 2,
      providerRequests: 1,
    });
    expect(provider.getFixturePlayers).not.toHaveBeenCalled();
    expect(mocks.writeFixturePlayerStats).not.toHaveBeenCalled();
    expect(mocks.execute).toHaveBeenCalledTimes(2);
    const release = dialect.sqlToQuery(mocks.execute.mock.calls[1][0]);
    expect(release.params).toEqual([11, claimedAt, 12, claimedAt]);
    expect(release.sql).toContain('DELETE FROM fixture_rating_retries AS retry');
    expect(release.sql).toContain(
      'retry.fixture_id = claim.fixture_id AND retry.attempted_at = claim.attempted_at',
    );
  });

  it('distinguishes a confirmed appearance with missing stats from a player omitted from the squad', async () => {
    const fullXI = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    mocks.execute.mockResolvedValue({ rows: [fixture(11, 1), fixture(12, 100), fixture(13, 1)] });
    provider.getFixturesWithDetails.mockResolvedValue([
      detail(11, fullXI),
      detail(12, fullXI),
      detail(13, [], [playerFeed(1, 0, null)]),
    ]);

    const result = await syncLionsAbroadMatchStats(provider, db);
    expect(result).toMatchObject({
      checked: 3,
      recovered: 2,
      pending: 1,
      failed: 0,
      providerRequests: 2,
      fixtures: [
        {
          fixtureId: 11,
          state: 'pending',
          players: [{ playerId: 1, state: 'appearance-stats-missing' }],
        },
        { fixtureId: 12, state: 'complete', players: [{ playerId: 100, state: 'not-listed' }] },
        { fixtureId: 13, state: 'complete', players: [{ playerId: 1, state: 'did-not-play' }] },
      ],
    });
    expect(provider.getFixturesWithDetails).toHaveBeenCalledExactlyOnceWith({ ids: [11, 12, 13] });
    expect(provider.getFixturePlayers).toHaveBeenCalledExactlyOnceWith({ fixture: 11 });
    expect(mocks.writeFixturePlayerStats).not.toHaveBeenCalled();
  });

  it('refreshes a previously recorded goal total from a corrected player feed and preserves omitted assists', async () => {
    mocks.execute.mockResolvedValue({
      rows: [
        {
          ...fixture(14, 1, true),
          tracked: [{ playerId: 1, teamId: 101, appeared: true, goals: 1, assists: 1 }],
        },
      ],
    });
    const match = detail(14, [1], [playerFeed(1, 90, 1)]);
    match.events = [40, 80].map((elapsed) => ({
      time: { elapsed, extra: null },
      team: { id: 101, name: 'Home', logo: null },
      player: { id: 1, name: 'Player' },
      assist: { id: null, name: null },
      type: 'Goal',
      detail: 'Normal Goal',
      comments: null,
    }));
    provider.getFixturesWithDetails.mockResolvedValue([match]);
    provider.getFixturePlayers.mockResolvedValue([playerFeed(1, 90, 2)]);

    const result = await syncLionsAbroadMatchStats(provider, db);
    expect(result).toMatchObject({ recovered: 1, pending: 0, playerStats: 1 });
    expect(mocks.writeFixturePlayerStats).toHaveBeenCalledExactlyOnceWith(
      db,
      14,
      [
        {
          team: { id: 101, name: 'Home', logo: null },
          players: [
            {
              player: { id: 1, name: 'Player', photo: null },
              statistics: [{ minutes: 90, rating: null, goals: { total: 2, assists: 1 } }],
            },
          ],
        },
      ],
      [101, 102],
    );
  });
});
