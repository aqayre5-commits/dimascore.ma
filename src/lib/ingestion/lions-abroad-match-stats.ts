import { sql } from 'drizzle-orm';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import type { DataProvider } from '@/lib/data/provider';
import type { NormalizedFixturePlayer, NormalizedFixtureWithDetails } from '@/lib/data/types';
import type * as schema from '@/lib/db/schema';
import { eventKind, isGoalKind, isShootout } from '@/lib/match/match-view';
import { normalizeFixturePlayerRating, writeFixturePlayerStats } from './fixture-player-stats';
import { LIONS_ABROAD_ROSTER } from './lions-abroad-roster';

type DB = NeonHttpDatabase<typeof schema>;
type MatchStatsProvider = Pick<DataProvider, 'getFixturesWithDetails' | 'getFixturePlayers'>;
type PlayerRow = NormalizedFixturePlayer['players'][number];
type Observation = PlayerRow['statistics'][number];

interface TrackedPlayer {
  playerId: number;
  teamId: number;
  appeared: boolean;
  goals: number | null;
  assists: number | null;
}

type FixtureRow = {
  id: number | string;
  home_team_id: number | string;
  away_team_id: number | string;
  home_goals: number | string;
  away_goals: number | string;
  claimed_at: string;
  tracked: TrackedPlayer[];
};

type PlayerState =
  | 'recorded'
  | 'did-not-play'
  | 'not-listed'
  | 'appearance-stats-missing'
  | 'not-reported';
interface PlayerResult {
  playerId: number;
  teamId: number;
  state: PlayerState;
  goalConflict?: { events: number; playerFeed: number | null };
}

interface FixtureResult {
  fixtureId: number;
  state: 'complete' | 'pending' | 'failed';
  missingTeams: number[];
  players: PlayerResult[];
  error?: 'batch-request' | 'individual-request' | 'write';
}

const BATCH_LIMIT = 10;
const RECENT_SLOTS = 8;
const OLDER_SLOTS = BATCH_LIMIT - RECENT_SLOTS;

async function claimFixtures(db: DB) {
  const result = await db.execute<FixtureRow>(sql`
    WITH lions AS (${LIONS_ABROAD_ROSTER}),
    eligible AS (
      SELECT f.id, f.home_team_id, f.away_team_id, f.kickoff_at, retry.attempted_at,
        COALESCE(f.home_score_et, f.home_score, f.home_score_ft) AS home_goals,
        COALESCE(f.away_score_et, f.away_score, f.away_score_ft) AS away_goals,
        f.kickoff_at > NOW() - INTERVAL '48 hours' AS recent
      FROM fixtures f
      JOIN league_coverage coverage
        ON coverage.league_id = f.competition_id AND coverage.season = f.season_year
      LEFT JOIN fixture_rating_retries retry ON retry.fixture_id = f.id
      WHERE coverage.statistics_players IS TRUE
        AND f.status_code IN ('FT', 'AET', 'PEN')
        AND f.kickoff_at > NOW() - INTERVAL '14 days'
        AND f.kickoff_at <= NOW()
        AND COALESCE(f.home_score_et, f.home_score, f.home_score_ft) IS NOT NULL
        AND COALESCE(f.away_score_et, f.away_score, f.away_score_ft) IS NOT NULL
        AND f.home_team_id <> f.away_team_id
        AND EXISTS (SELECT 1 FROM lions l WHERE l.club_id IN (f.home_team_id, f.away_team_id))
        AND (retry.attempted_at IS NULL OR retry.attempted_at <= NOW() - INTERVAL '15 minutes')
        AND (
          retry.attempted_at IS NULL
          OR retry.attempted_at < f.events_observed_at
          OR retry.attempted_at <= NOW() - CASE
            WHEN f.kickoff_at > NOW() - INTERVAL '12 hours' THEN INTERVAL '45 minutes'
            WHEN f.kickoff_at > NOW() - INTERVAL '48 hours' THEN INTERVAL '4 hours'
            ELSE INTERVAL '48 hours'
          END
        )
    ), ranked AS (
      SELECT *, ROW_NUMBER() OVER (
        PARTITION BY recent ORDER BY attempted_at NULLS FIRST, kickoff_at DESC, id
      ) AS rank
      FROM eligible
    ), picked AS (
      SELECT *, rank <= CASE WHEN recent THEN ${RECENT_SLOTS}::bigint
        ELSE ${OLDER_SLOTS}::bigint END AS reserved
      FROM ranked
      ORDER BY reserved DESC, recent DESC, rank
      LIMIT ${BATCH_LIMIT}
    ), claimed AS (
      INSERT INTO fixture_rating_retries (fixture_id, attempted_at)
      SELECT id, NOW() FROM picked WHERE true ORDER BY id
      ON CONFLICT (fixture_id) DO UPDATE SET attempted_at = EXCLUDED.attempted_at
      WHERE fixture_rating_retries.attempted_at <= NOW() - INTERVAL '15 minutes'
      RETURNING fixture_id, attempted_at
    )
    SELECT p.id, p.home_team_id, p.away_team_id, p.home_goals, p.away_goals,
      claimed.attempted_at::text AS claimed_at, matches.tracked
    FROM picked p
    JOIN claimed ON claimed.fixture_id = p.id
    CROSS JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object(
        'playerId', l.player_id,
        'teamId', l.club_id,
        'appeared', COALESCE(stats.minutes_played > 0 OR stats.rating > 0 AND stats.rating <= 10, false),
        'goals', stats.stats->'goals'->'total',
        'assists', stats.stats->'goals'->'assists'
      ) ORDER BY l.player_id) AS tracked
      FROM lions l
      LEFT JOIN fixture_player_stats stats
        ON stats.fixture_id = p.id AND stats.team_id = l.club_id AND stats.player_id = l.player_id
      WHERE l.club_id IN (p.home_team_id, p.away_team_id)
    ) matches
    ORDER BY p.reserved DESC, p.recent DESC, p.rank
  `);
  return result.rows;
}

async function releaseFailedBatchClaims(db: DB, fixtures: FixtureRow[]) {
  const claims = sql.join(
    fixtures.map(({ id, claimed_at }) => sql`(${Number(id)}::bigint, ${claimed_at}::timestamptz)`),
    sql`, `,
  );
  await db
    .execute(
      sql`
      DELETE FROM fixture_rating_retries AS retry
      USING (VALUES ${claims}) AS claim(fixture_id, attempted_at)
      WHERE retry.fixture_id = claim.fixture_id AND retry.attempted_at = claim.attempted_at
    `,
    )
    .catch(() => console.error('Lions Abroad fixture stats could not release failed batch claims'));
}

function numericStat(value: unknown): number | null {
  const number = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return typeof number === 'number' && Number.isSafeInteger(number) && number >= 0 ? number : null;
}

function hasAppearanceStats(stats: Observation | undefined) {
  return Boolean(
    stats && ((numericStat(stats.minutes) ?? 0) > 0 || normalizeFixturePlayerRating(stats.rating)),
  );
}

function getEventEvidence(fixture: FixtureRow, detail?: NormalizedFixtureWithDetails) {
  const teams = new Set([Number(fixture.home_team_id), Number(fixture.away_team_id)]);
  const appeared = new Set<string>();
  const goals = new Map<string, number>();
  const completeLineups = new Map<number, Set<number>>();
  const score = new Map([...teams].map((teamId) => [teamId, 0]));

  for (const lineup of detail?.lineups ?? []) {
    if (!teams.has(lineup.team.id)) continue;
    for (const { player } of lineup.startXI) appeared.add(`${lineup.team.id}:${player.id}`);
    const starters = new Set(lineup.startXI.map(({ player }) => player.id).filter((id) => id > 0));
    const substitutes = lineup.substitutes.map(({ player }) => player.id).filter((id) => id > 0);
    if (starters.size === 11 && substitutes.length > 0) {
      completeLineups.set(lineup.team.id, new Set([...starters, ...substitutes]));
    }
  }

  for (const event of detail?.events ?? []) {
    const teamId = event.team.id;
    if (!teams.has(teamId) || isShootout(event)) continue;
    const kind = eventKind(event);

    if (kind === 'substitution') {
      if (event.player.id != null) appeared.add(`${teamId}:${event.player.id}`);
      if (event.assist.id != null) appeared.add(`${teamId}:${event.assist.id}`);
    }
    if (!isGoalKind(kind)) continue;

    score.set(teamId, (score.get(teamId) ?? 0) + 1);
    if (kind === 'ownGoal') continue;
    if (event.player.id != null) {
      const key = `${teamId}:${event.player.id}`;
      appeared.add(key);
      goals.set(key, (goals.get(key) ?? 0) + 1);
    }
    if (event.assist.id != null) appeared.add(`${teamId}:${event.assist.id}`);
  }

  const scoreReconciles =
    score.get(Number(fixture.home_team_id)) === Number(fixture.home_goals) &&
    score.get(Number(fixture.away_team_id)) === Number(fixture.away_goals);
  return { appeared, completeLineups, goals: scoreReconciles ? goals : new Map<string, number>() };
}

function inspectFeed(
  fixture: FixtureRow,
  groups: NormalizedFixturePlayer[],
  detail?: NormalizedFixtureWithDetails,
) {
  const tracked = fixture.tracked ?? [];
  const teamIds = new Set(tracked.map(({ teamId }) => teamId));
  const appearanceTeams = new Set<number>();
  const evidence = getEventEvidence(fixture, detail);
  const reported = new Map<string, { team: NormalizedFixturePlayer['team']; row: PlayerRow }>();
  for (const group of groups) {
    if (!teamIds.has(group.team?.id)) continue;
    for (const row of group.players ?? []) {
      const latest = row.statistics?.[0];
      if (!latest) continue;
      const key = `${group.team.id}:${row.player.id}`;
      if (hasAppearanceStats(latest)) {
        appearanceTeams.add(group.team.id);
        const earlier = reported.get(key)?.row.statistics[0];
        reported.set(key, {
          team: group.team,
          row: {
            ...row,
            statistics: [
              {
                ...latest,
                minutes: latest.minutes ?? earlier?.minutes ?? null,
                rating: normalizeFixturePlayerRating(latest.rating) ?? earlier?.rating ?? null,
                goals: {
                  total: numericStat(latest.goals?.total) ?? earlier?.goals.total ?? null,
                  assists: numericStat(latest.goals?.assists) ?? earlier?.goals.assists ?? null,
                },
              },
            ],
          },
        });
      } else if (latest.minutes === 0 && !reported.has(key)) {
        reported.set(key, { team: group.team, row });
      }
    }
  }

  const players: PlayerResult[] = [];
  const writable = new Map<number, NormalizedFixturePlayer>();
  for (const { playerId, teamId, appeared, goals, assists } of tracked) {
    const key = `${teamId}:${playerId}`;
    const observed = reported.get(key);
    const stats = observed?.row.statistics[0];
    if (!observed || !stats || !hasAppearanceStats(stats)) {
      const listed = evidence.completeLineups.get(teamId)?.has(playerId);
      players.push({
        playerId,
        teamId,
        state:
          appeared || evidence.appeared.has(key)
            ? 'appearance-stats-missing'
            : stats?.minutes === 0
              ? 'did-not-play'
              : listed === false
                ? 'not-listed'
                : 'not-reported',
      });
      continue;
    }

    const providerGoals = numericStat(stats.goals.total);
    const eventGoals = evidence.goals.get(key);
    const conflict = eventGoals != null && (providerGoals == null || providerGoals < eventGoals);
    players.push({
      playerId,
      teamId,
      state: 'recorded',
      ...(conflict ? { goalConflict: { events: eventGoals, playerFeed: providerGoals } } : {}),
    });
    // A tracked player’s final count can change. Preserve previously reported values when the
    // latest payload omits them or when a complete event feed contradicts a lower aggregate.
    const group = writable.get(teamId) ?? { team: observed.team, players: [] };
    group.players.push({
      ...observed.row,
      statistics: [
        {
          ...stats,
          minutes: stats.minutes === 0 ? null : stats.minutes,
          goals: {
            total: (conflict ? null : providerGoals) ?? numericStat(goals),
            assists: numericStat(stats.goals.assists) ?? numericStat(assists),
          },
        },
      ],
    });
    writable.set(teamId, group);
  }

  const expectedTeams = new Set(
    players
      .filter(({ state }) => state !== 'not-listed' && state !== 'did-not-play')
      .map(({ teamId }) => teamId),
  );
  const missingTeams = [...expectedTeams].filter((teamId) => !appearanceTeams.has(teamId));
  const pending =
    missingTeams.length > 0 ||
    players.some(({ state, goalConflict }) => state === 'appearance-stats-missing' || goalConflict);
  return { writable: [...writable.values()], missingTeams, players, pending };
}

/** One IDs request per run, with at most one dedicated player endpoint fallback. */
export async function syncLionsAbroadMatchStats(provider: MatchStatsProvider, db: DB) {
  const fixtures = await claimFixtures(db);
  const results: FixtureResult[] = [];
  let failed = 0;
  let playerStats = 0;
  let providerRequests = 0;
  let detailed: NormalizedFixtureWithDetails[] = [];

  if (fixtures.length) {
    providerRequests++;
    try {
      detailed = await provider.getFixturesWithDetails({
        ids: fixtures.map(({ id }) => Number(id)),
      });
    } catch (error) {
      // No fixture reached the writer. Only release claims still owned by this invocation.
      await releaseFailedBatchClaims(db, fixtures);
      console.error(
        'Lions Abroad fixture stats batch failed:',
        error instanceof Error ? error.message : 'Unknown error',
      );
      return {
        checked: fixtures.length,
        recovered: 0,
        pending: fixtures.length,
        playerStats,
        providerRequests,
        failed: fixtures.length,
        fixtures: fixtures.map(
          (fixture): FixtureResult => ({
            fixtureId: Number(fixture.id),
            state: 'failed',
            missingTeams: [],
            players: [],
            error: 'batch-request',
          }),
        ),
      };
    }
  }

  const byId = new Map(detailed.map((entry) => [entry.id, entry]));
  for (const fixture of fixtures) {
    const fixtureId = Number(fixture.id);
    const detail = byId.get(fixtureId);
    const groups = detail?.players ?? [];
    let inspected = inspectFeed(fixture, groups, detail);
    let error: FixtureResult['error'];
    if (inspected.pending && providerRequests === 1) {
      providerRequests++;
      try {
        const fallback = await provider.getFixturePlayers({ fixture: fixtureId });
        inspected = inspectFeed(fixture, [...groups, ...fallback], detail);
      } catch (cause) {
        failed++;
        error = 'individual-request';
        console.error(
          'Lions Abroad fixture stats fallback failed:',
          fixtureId,
          cause instanceof Error ? cause.message : 'Unknown error',
        );
      }
    }

    let state: FixtureResult['state'] = inspected.pending ? 'pending' : 'complete';
    if (inspected.writable.length) {
      try {
        playerStats += await writeFixturePlayerStats(db, fixtureId, inspected.writable, [
          Number(fixture.home_team_id),
          Number(fixture.away_team_id),
        ]);
      } catch (cause) {
        failed++;
        error = 'write';
        state = 'failed';
        console.error(
          'Lions Abroad fixture stats write failed:',
          fixtureId,
          cause instanceof Error ? cause.message : 'Unknown error',
        );
      }
    }

    results.push({
      fixtureId,
      state,
      missingTeams: inspected.missingTeams,
      players: inspected.players,
      ...(error ? { error } : {}),
    });
  }

  const recovered = results.filter(({ state }) => state === 'complete').length;
  return {
    checked: fixtures.length,
    recovered,
    pending: fixtures.length - recovered,
    playerStats,
    providerRequests,
    failed,
    fixtures: results,
  };
}
