import { PgDialect } from 'drizzle-orm/pg-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchPlayers } from '@/lib/data/adapters/api-football/endpoints';
import { db } from '@/lib/db/client';
import { playerSeasonStats } from '@/lib/db/schema';
import { refreshLionsAbroadSeasonStats } from '@/lib/ingestion/lions-abroad-season-stats';

vi.mock('@/lib/data/adapters/api-football/endpoints', () => ({ fetchPlayers: vi.fn() }));
vi.mock('@/lib/db/client', () => ({ db: { execute: vi.fn(), insert: vi.fn() } }));

const values = vi.fn();
const upsert = vi.fn();
const execute = vi.mocked(db.execute);
const fetchStats = vi.mocked(fetchPlayers);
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
  execute.mockResolvedValue({ rows } as unknown as Awaited<ReturnType<typeof db.execute>>);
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
    vi.mocked(db.insert).mockReturnValue({ values } as unknown as ReturnType<typeof db.insert>);
    values.mockReturnValue({ onConflictDoUpdate: upsert });
    upsert.mockResolvedValue(undefined);
  });

  it('shares one request per player and season, writing only active covered club scopes', async () => {
    provideScopes(
      scope(181421, 140),
      scope(181421, 143),
      scope(181421, 999, 2026, false),
      scope(777, null),
    );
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
      batchIndex: 0,
      totalBatches: 1,
      attempted: 1,
      failed: 0,
      rowsUpserted: 2,
      coverageGaps: [
        { playerId: 181421, competitionId: 999, reason: 'no-provider-coverage' },
        { playerId: 777, reason: 'no-active-club-season' },
      ],
    });
    expect(fetchStats).toHaveBeenCalledExactlyOnceWith({ id: 181421, season: 2026 });
    expect(db.insert).toHaveBeenCalledExactlyOnceWith(playerSeasonStats);
    expect(values.mock.calls[0][0]).toEqual(
      [140, 143].map((competitionId) => ({
        playerId: 181421,
        teamId: 543,
        competitionId,
        seasonYear: 2026,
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
    const [{ target, set }] = upsert.mock.calls[0];
    expect(target).toEqual([
      playerSeasonStats.playerId,
      playerSeasonStats.teamId,
      playerSeasonStats.competitionId,
      playerSeasonStats.seasonYear,
    ]);
    expect(new PgDialect().sqlToQuery(set.stats).sql).toBe(
      '"player_season_stats"."stats" || jsonb_strip_nulls(excluded.stats)',
    );
  });

  it('reports absent and partial observations without turning missing values into zero', async () => {
    provideScopes(scope(181421, 140), scope(181421, 143, 2025, null));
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
    expect(values.mock.calls[0][0][0].stats).toMatchObject({ appearances: 0, assists: 0 });
    expect(values.mock.calls[0][0][0].stats).not.toHaveProperty('minutes');
    expect(values.mock.calls[0][0][0].stats).not.toHaveProperty('goals');
  });

  it('rotates bounded batches through the whole roster during one day', async () => {
    provideScopes(...Array.from({ length: 12 }, (_, index) => scope(index + 1, 140)));
    fetchStats.mockResolvedValue(providerResponse(0));

    for (const hour of [0, 8, 16]) {
      const slot = new Date(now);
      slot.setUTCHours(hour);
      await refreshLionsAbroadSeasonStats({ now: slot });
    }
    expect(fetchStats.mock.calls.map(([params]) => params.id)).toEqual(
      Array.from({ length: 12 }, (_, index) => index + 1),
    );

    const gapSlot = new Date('2026-12-07T00:23:00Z');
    const result = await refreshLionsAbroadSeasonStats({ now: gapSlot });
    expect(result).toMatchObject({ attempted: 0, batchIndex: null, totalBatches: 3 });
    expect(fetchStats).toHaveBeenCalledTimes(12);
  });

  it('stops provider calls when quota is reached and reports the deferred members', async () => {
    provideScopes(scope(1, 140), scope(2, 140), scope(3, 140));
    fetchStats.mockResolvedValue({
      ...providerResponse(0),
      errors: { requests: 'Daily request limit exceeded' },
    });

    const result = await refreshLionsAbroadSeasonStats({ now });
    expect(result).toMatchObject({
      attempted: 1,
      deferred: 2,
      failed: 1,
      failures: [{ playerId: 1, season: 2026, kind: 'provider' }],
    });
    expect(fetchStats).toHaveBeenCalledTimes(1);
    expect(db.insert).not.toHaveBeenCalled();
  });
});
