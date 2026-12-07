import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchPlayers } from '@/lib/data/adapters/api-football/endpoints';
import { db } from '@/lib/db/client';
import { refreshLionsAbroadSeasonStats } from '@/lib/ingestion/lions-abroad-season-stats';

vi.mock('@/lib/data/adapters/api-football/endpoints', () => ({ fetchPlayers: vi.fn() }));
vi.mock('@/lib/db/client', () => ({ db: { execute: vi.fn() } }));

const execute = vi.mocked(db.execute);
const fetchStats = vi.mocked(fetchPlayers);
const dialect = new PgDialect();
const now = new Date('2026-12-07T00:08:00Z');

function scope(
  playerId: number,
  competitionId: number | null,
  season = 2026,
  covered: boolean | null = true,
) {
  return {
    player_id: String(playerId),
    club_id: '543',
    competition_id: competitionId,
    season_year: competitionId == null ? null : season,
    players_coverage: covered,
  };
}

function provideScopes(...rows: ReturnType<typeof scope>[]) {
  respondToQuery(rows);
}

function respondToQuery(rows: object[]) {
  execute.mockResolvedValueOnce({ rows } as unknown as Awaited<ReturnType<typeof db.execute>>);
}

function provideClaims(targets: Array<[number, number]>, pending = targets.length) {
  respondToQuery(
    targets.length
      ? targets.map(([playerId, season]) => ({
          player_id: String(playerId),
          club_id: '543',
          season_year: season,
          pending,
        }))
      : [{ player_id: null, club_id: null, season_year: null, pending }],
  );
}

function provideCompletion(rows = 0, completed = true) {
  respondToQuery([{ completed, rows_upserted: rows }]);
}

function queryAt(index: number) {
  return dialect.sqlToQuery(execute.mock.calls[index][0] as SQL);
}

function writtenStats(index: number) {
  const parameter = queryAt(index).params.find(
    (value): value is string => typeof value === 'string' && value.startsWith('['),
  );
  return JSON.parse(parameter!) as Array<{ competition_id: number; stats: object }>;
}

function statistics(competitionId: number, season = 2026, club = 543) {
  return {
    team: { id: club, name: 'Club', logo: null },
    league: { id: competitionId, season },
    games: { appearences: 12, lineups: 10, minutes: 932, rating: '7.18', captain: false },
    goals: { total: 5, assists: 0 },
    dribbles: { success: 21, past: 1 },
    penalty: { won: 0, commited: 1 },
  };
}

function providerResponse(playerId: number, ...stats: (object | null)[]) {
  return {
    errors: [],
    response: [{ player: { id: playerId, name: 'Player' }, statistics: stats }],
  } as unknown as Awaited<ReturnType<typeof fetchPlayers>>;
}

describe('Lions Abroad season stats refresh', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('shares one request per player and season, writing only active covered club scopes', async () => {
    provideScopes(
      scope(181421, 140),
      scope(181421, 143),
      scope(181421, 999, 2026, false),
      scope(777, null),
    );
    provideClaims([[181421, 2026]]);
    provideCompletion(2);
    fetchStats.mockResolvedValue(
      providerResponse(
        181421,
        statistics(140),
        statistics(143),
        statistics(999),
        statistics(140, 2025),
        statistics(140, 2026, 131),
        { ...statistics(140), goals: { total: null, assists: null }, games: { minutes: null } },
      ),
    );

    const result = await refreshLionsAbroadSeasonStats({ now });
    expect(result).toMatchObject({
      totalPlayers: 2,
      eligiblePlayerSeasons: 1,
      batchIndex: null,
      totalBatches: 1,
      attempted: 1,
      failed: 0,
      checked: 1,
      pending: 0,
      rowsUpserted: 2,
      coverageGaps: [
        { playerId: 181421, competitionId: 999, reason: 'no-provider-coverage' },
        { playerId: 777, reason: 'no-active-club-season' },
      ],
    });
    expect(fetchStats).toHaveBeenCalledExactlyOnceWith({ id: 181421, season: 2026 });
    expect(writtenStats(2)).toEqual(
      [140, 143].map((competitionId) => ({
        competition_id: competitionId,
        stats: {
          appearances: 12,
          lineups: 10,
          minutes: 932,
          rating: '7.18',
          goals: 5,
          assists: 0,
          dribblesSuccess: 21,
          dribblesPast: 1,
          penaltyWon: 0,
          penaltyCommitted: 1,
          captain: false,
          playerName: 'Player',
          teamName: 'Club',
        },
      })),
    );
    const completion = queryAt(2);
    expect(completion.sql).toContain(
      'ON CONFLICT (player_id, team_id, competition_id, season_year) DO UPDATE',
    );
    expect(completion.sql).toContain(
      'SET stats = saved.stats || jsonb_strip_nulls(excluded.stats)',
    );
    expect(completion.sql).toContain('FROM completed');
    expect(completion.sql).toMatch(/AND claim_token = \$\d+::uuid/);
    expect(completion.params).toEqual(expect.arrayContaining([181421, 543, 2026]));
  });

  it('reports absent and partial observations without turning missing values into zero', async () => {
    provideScopes(scope(181421, 140), scope(181421, 143, 2025, null));
    provideClaims([
      [181421, 2026],
      [181421, 2025],
    ]);
    provideCompletion(1);
    provideCompletion();
    fetchStats
      .mockResolvedValueOnce(
        providerResponse(181421, {
          ...statistics(140),
          games: { appearences: 0, minutes: null },
          goals: { total: null, assists: 0 },
          penalty: null,
        }),
      )
      .mockResolvedValueOnce(providerResponse(181421, null, statistics(143, 2026)));

    const result = await refreshLionsAbroadSeasonStats({ now, batchIndex: 0 });
    expect(fetchStats.mock.calls).toEqual([
      [{ id: 181421, season: 2026 }],
      [{ id: 181421, season: 2025 }],
    ]);
    expect(result.coverageGaps).toEqual([
      {
        playerId: 181421,
        clubId: 543,
        season: 2026,
        competitionId: 140,
        reason: 'partial-provider-stats',
        missing: ['minutes', 'goals'],
      },
      {
        playerId: 181421,
        clubId: 543,
        season: 2025,
        competitionId: 143,
        reason: 'no-provider-stats',
      },
    ]);
    expect(result).toMatchObject({ batchIndex: 0, checked: 2, pending: 0, rowsUpserted: 1 });
    expect(writtenStats(2)[0].stats).toMatchObject({ appearances: 0, assists: 0 });
    expect(writtenStats(2)[0].stats).not.toHaveProperty('minutes');
    expect(writtenStats(2)[0].stats).not.toHaveProperty('goals');
    expect(writtenStats(3)).toEqual([]);
    expect(queryAt(3).sql).toContain('SET checked_at =');
  });

  it('claims at most five oldest due scopes in any slot and suppresses fresh checks', async () => {
    const roster = Array.from({ length: 7 }, (_, index) => scope(index + 1, 140));
    provideScopes(...roster);
    provideClaims(
      [
        [1, 2026],
        [2, 2026],
        [3, 2026],
        [4, 2026],
        [5, 2026],
      ],
      7,
    );
    for (let i = 0; i < 5; i++) provideCompletion();
    fetchStats.mockResolvedValue(providerResponse(0));

    const first = await refreshLionsAbroadSeasonStats({ now });
    expect(first).toMatchObject({ attempted: 5, checked: 5, pending: 2 });
    expect(queryAt(1).sql).toContain(
      'ORDER BY attempted_at NULLS FIRST, player_id, club_id, season_year',
    );
    expect(queryAt(1).sql).toContain("INTERVAL '24 hours'");
    expect(queryAt(1).sql).toMatch(/WHERE \(state.checked_at IS NULL OR state.checked_at <= .*\)/);
    expect(queryAt(1).sql).toContain('ON CONFLICT (player_id, club_id, season_year) DO UPDATE');
    expect(queryAt(1).params).toContain(5);

    provideScopes(...roster);
    provideClaims([
      [6, 2026],
      [7, 2026],
    ]);
    provideCompletion();
    provideCompletion();
    const second = await refreshLionsAbroadSeasonStats({ now: new Date('2026-12-07T00:23:00Z') });
    expect(second).toMatchObject({ attempted: 2, checked: 2, pending: 0 });
    expect(fetchStats.mock.calls.map(([params]) => params.id)).toEqual([1, 2, 3, 4, 5, 6, 7]);

    provideScopes(...roster);
    provideClaims([]);
    const fresh = await refreshLionsAbroadSeasonStats({ now: new Date('2026-12-07T00:38:00Z') });
    expect(fresh).toMatchObject({ attempted: 0, checked: 0, pending: 0 });
    expect(fetchStats).toHaveBeenCalledTimes(7);
  });

  it('releases quota-deferred scopes without cooling them down', async () => {
    const roster = [scope(1, 140), scope(2, 140), scope(3, 140)];
    provideScopes(...roster);
    provideClaims([
      [1, 2026],
      [2, 2026],
      [3, 2026],
    ]);
    respondToQuery([]);
    fetchStats.mockResolvedValueOnce({
      ...providerResponse(0),
      errors: { requests: 'Daily request limit exceeded' },
    });

    const result = await refreshLionsAbroadSeasonStats({ now });
    expect(result).toMatchObject({
      attempted: 1,
      deferred: 2,
      pending: 3,
      checked: 0,
      failed: 1,
      failures: [{ playerId: 1, season: 2026, kind: 'provider' }],
    });
    expect(fetchStats).toHaveBeenCalledTimes(1);
    const released = queryAt(2);
    expect(released.sql).toContain('CASE WHEN released.attempted THEN');
    expect(released.params.slice(1, -1)).toEqual([
      1,
      543,
      2026,
      true,
      2,
      543,
      2026,
      false,
      3,
      543,
      2026,
      false,
    ]);
    expect(released.sql).toMatch(/state.claim_token = \$\d+::uuid/);

    provideScopes(...roster);
    provideClaims([
      [2, 2026],
      [3, 2026],
      [1, 2026],
    ]);
    provideCompletion();
    provideCompletion();
    provideCompletion();
    fetchStats.mockResolvedValue(providerResponse(0));
    const retry = await refreshLionsAbroadSeasonStats({ now: new Date('2026-12-07T00:23:00Z') });
    expect(retry).toMatchObject({ attempted: 3, checked: 3, pending: 0 });
    expect(fetchStats.mock.calls.map(([params]) => params.id)).toEqual([1, 2, 3, 1]);
  });

  it('keeps a failed conditional write pending and releases only its own claim', async () => {
    provideScopes(scope(1, 140));
    provideClaims([[1, 2026]]);
    provideCompletion(0, false);
    respondToQuery([]);
    fetchStats.mockResolvedValue(providerResponse(1, statistics(140)));

    const result = await refreshLionsAbroadSeasonStats({ now });
    expect(result).toMatchObject({
      attempted: 1,
      checked: 0,
      failed: 1,
      pending: 1,
      rowsUpserted: 0,
      failures: [{ playerId: 1, season: 2026, kind: 'write' }],
    });
    expect(queryAt(2).params.at(-2)).toBe(queryAt(3).params.at(-1));
  });
});
