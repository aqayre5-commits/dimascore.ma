import { sql } from 'drizzle-orm';
import { fetchPlayers } from '@/lib/data/adapters/api-football/endpoints';
import type { RawPlayerEntry } from '@/lib/data/adapters/api-football/types';
import { ApiFootballError } from '@/lib/data/errors';
import { db } from '@/lib/db/client';
import { lionsAbroadSeasonRefresh, playerSeasonStats } from '@/lib/db/schema';
import { LIONS_ABROAD_ROSTER } from './lions-abroad-roster';

const MAX_BATCH_SIZE = 5;
const RETRY_MINUTES = 10;
const CLAIM_MINUTES = 10;

type ClubSeasonRow = {
  player_id: string | number;
  club_id: string | number;
  competition_id: string | number | null;
  season_year: number | null;
  players_coverage: boolean | null;
};

type RefreshTarget = {
  playerId: number;
  clubId: number;
  season: number;
  competitionIds: number[];
};

type RefreshScope = Pick<RefreshTarget, 'playerId' | 'clubId' | 'season'>;
type SeasonClaim = { target: RefreshTarget; attempted: boolean };
type ClaimRow = {
  player_id: string | number | null;
  club_id: string | number | null;
  season_year: number | null;
  pending: number;
};

function scopeKey({ playerId, clubId, season }: RefreshScope) {
  return `${playerId}/${clubId}/${season}`;
}

type Gap = {
  playerId: number;
  clubId: number;
  competitionId?: number;
  season?: number;
  reason:
    | 'no-active-club-season'
    | 'no-provider-coverage'
    | 'no-provider-stats'
    | 'partial-provider-stats';
  missing?: string[];
};

type SeasonStats = Record<string, string | number | boolean>;

async function loadClubSeasons(now: Date) {
  const currentTime = now.toISOString();
  const result = await db.execute<ClubSeasonRow>(sql`
    WITH lions AS (${LIONS_ABROAD_ROSTER}),
    clubs AS (
      SELECT DISTINCT club_id FROM lions
    ),
    active_seasons AS (
      SELECT competition_id, year FROM seasons
      WHERE is_current IS TRUE
        AND (start_date IS NULL
          OR start_date <= (${currentTime}::timestamptz AT TIME ZONE 'Africa/Casablanca')::date)
    ),
    club_seasons AS (
      SELECT clubs.club_id, f.competition_id, f.season_year
      FROM clubs JOIN fixtures f ON f.home_team_id = clubs.club_id
      JOIN active_seasons s ON s.competition_id = f.competition_id AND s.year = f.season_year
      UNION
      SELECT clubs.club_id, f.competition_id, f.season_year
      FROM clubs JOIN fixtures f ON f.away_team_id = clubs.club_id
      JOIN active_seasons s ON s.competition_id = f.competition_id AND s.year = f.season_year
      UNION
      SELECT clubs.club_id, t.competition_id, t.season_year
      FROM clubs JOIN standings t ON t.team_id = clubs.club_id
      JOIN active_seasons s ON s.competition_id = t.competition_id AND s.year = t.season_year
      UNION
      SELECT lions.club_id, pss.competition_id, pss.season_year
      FROM lions JOIN player_season_stats pss
        ON pss.player_id = lions.player_id AND pss.team_id = lions.club_id
      JOIN active_seasons s ON s.competition_id = pss.competition_id AND s.year = pss.season_year
    )
    SELECT lions.player_id, lions.club_id, cs.competition_id, cs.season_year,
      coverage.players AS players_coverage
    FROM lions LEFT JOIN club_seasons cs ON cs.club_id = lions.club_id
    LEFT JOIN league_coverage coverage
      ON coverage.league_id = cs.competition_id AND coverage.season = cs.season_year
    ORDER BY lions.player_id, cs.season_year, cs.competition_id
  `);
  return result.rows;
}

function readSeasonStats(
  entry: RawPlayerEntry,
  stat: RawPlayerEntry['statistics'][number],
): SeasonStats | null {
  const rating = stat.games?.rating;
  const ratingNumber = Number(rating);
  const performance = {
    appearances: stat.games?.appearences ?? stat.games?.appearances,
    lineups: stat.games?.lineups,
    minutes: stat.games?.minutes,
    rating: ratingNumber > 0 && ratingNumber <= 10 ? rating : null,
    goals: stat.goals?.total,
    assists: stat.goals?.assists,
    conceded: stat.goals?.conceded,
    saves: stat.goals?.saves,
    shotsTotal: stat.shots?.total,
    shotsOn: stat.shots?.on,
    passesTotal: stat.passes?.total,
    passesKey: stat.passes?.key,
    passAccuracy: stat.passes?.accuracy,
    tacklesTotal: stat.tackles?.total,
    blocks: stat.tackles?.blocks,
    interceptions: stat.tackles?.interceptions,
    duelsTotal: stat.duels?.total,
    duelsWon: stat.duels?.won,
    dribblesAttempts: stat.dribbles?.attempts,
    dribblesSuccess: stat.dribbles?.success,
    dribblesPast: stat.dribbles?.past,
    foulsDrawn: stat.fouls?.drawn,
    foulsCommitted: stat.fouls?.committed,
    yellowCards: stat.cards?.yellow,
    yellowRedCards: stat.cards?.yellowred,
    redCards: stat.cards?.red,
    penaltyWon: stat.penalty?.won,
    penaltyCommitted: stat.penalty?.commited ?? stat.penalty?.committed,
    penaltyScored: stat.penalty?.scored,
    penaltyMissed: stat.penalty?.missed,
    penaltySaved: stat.penalty?.saved,
    subsIn: stat.substitutes?.in,
    subsOut: stat.substitutes?.out,
    bench: stat.substitutes?.bench,
  };
  const observed = Object.entries(performance).filter(
    (entry): entry is [string, string | number] =>
      typeof entry[1] === 'number'
        ? Number.isFinite(entry[1]) && entry[1] >= 0
        : typeof entry[1] === 'string' && entry[1].trim().length > 0,
  );
  if (observed.length === 0) return null;
  const stats: SeasonStats = Object.fromEntries(observed);
  if (typeof stat.games?.captain === 'boolean') stats.captain = stat.games.captain;
  const metadata = {
    position: stat.games?.position,
    teamName: stat.team.name,
    teamLogo: stat.team.logo,
    playerName: entry.player.name,
    playerPhoto: entry.player.photo,
  };
  for (const [field, value] of Object.entries(metadata)) {
    if (typeof value === 'string' && value.trim()) stats[field] = value.trim();
  }
  return stats;
}

async function claimTargets(
  targets: Map<string, RefreshTarget>,
  now: Date,
  token: string,
  batchSize: number,
  batchIndex: number | null,
) {
  if (targets.size === 0) return { claims: [], pending: 0 };
  const clock = sql`${now.toISOString()}::timestamptz`;
  const retryBefore = sql`${clock} - make_interval(mins => ${RETRY_MINUTES}::int)`;
  const freshAfter = sql`${clock} - INTERVAL '24 hours'`;
  const candidates = sql.join(
    [...targets.values()].map(({ playerId, clubId, season }, index) => {
      const inBatch = batchIndex === null || Math.floor(index / batchSize) === batchIndex;
      return sql`(${playerId}::bigint, ${clubId}::bigint, ${season}::int, ${inBatch}::boolean)`;
    }),
    sql`, `,
  );
  // The conflict filter rechecks eligibility after acquiring the row lock.
  // A concurrent run can win the same pick, but cannot issue the same request.
  const result = await db.execute<ClaimRow>(sql`
    WITH candidates(player_id, club_id, season_year, in_batch) AS (VALUES ${candidates}),
    pending AS (
      SELECT c.*, state.attempted_at, state.claim_until
      FROM candidates c
      LEFT JOIN ${lionsAbroadSeasonRefresh} state USING (player_id, club_id, season_year)
      WHERE state.checked_at IS NULL OR state.checked_at <= ${freshAfter}
    ),
    picked AS (
      SELECT * FROM pending
      WHERE in_batch
        AND (attempted_at IS NULL OR attempted_at <= ${retryBefore})
        AND (claim_until IS NULL OR claim_until <= ${clock})
      ORDER BY attempted_at NULLS FIRST, player_id, club_id, season_year
      LIMIT ${batchSize}
    ),
    claimed AS (
      INSERT INTO ${lionsAbroadSeasonRefresh} AS state
        (player_id, club_id, season_year, claim_token, claim_until)
      SELECT player_id, club_id, season_year, ${token}::uuid,
        ${clock} + make_interval(mins => ${CLAIM_MINUTES}::int)
      FROM picked
      ORDER BY player_id, club_id, season_year
      ON CONFLICT (player_id, club_id, season_year) DO UPDATE
        SET claim_token = excluded.claim_token, claim_until = excluded.claim_until
      WHERE (state.checked_at IS NULL OR state.checked_at <= ${freshAfter})
        AND (state.attempted_at IS NULL OR state.attempted_at <= ${retryBefore})
        AND (state.claim_until IS NULL OR state.claim_until <= ${clock})
      RETURNING player_id, club_id, season_year
    )
    SELECT selected.player_id, selected.club_id, selected.season_year, counts.pending
    FROM (SELECT COUNT(*)::int AS pending FROM pending) counts
    LEFT JOIN (
      SELECT picked.* FROM picked JOIN claimed USING (player_id, club_id, season_year)
    ) selected ON TRUE
    ORDER BY selected.attempted_at NULLS FIRST, selected.player_id, selected.club_id, selected.season_year
  `);
  const claims: SeasonClaim[] = [];
  for (const row of result.rows) {
    if (row.player_id === null || row.club_id === null || row.season_year === null) continue;
    const target = targets.get(
      scopeKey({
        playerId: Number(row.player_id),
        clubId: Number(row.club_id),
        season: row.season_year,
      }),
    );
    if (target) claims.push({ target, attempted: false });
  }
  return { claims, pending: result.rows[0]?.pending ?? 0 };
}

async function completeClaim(
  scope: RefreshScope,
  token: string,
  now: Date,
  reported: Map<number, SeasonStats>,
) {
  const stats = Array.from(reported, ([competitionId, stats]) => ({
    competition_id: competitionId,
    stats,
  }));
  const clock = now.toISOString();
  // A stale claimant can neither mark the replacement checked nor write stale stats.
  const result = await db.execute<{ completed: boolean; rows_upserted: number }>(sql`
    WITH completed AS (
      UPDATE ${lionsAbroadSeasonRefresh}
      SET checked_at = ${clock}::timestamptz, attempted_at = ${clock}::timestamptz,
          claim_token = NULL, claim_until = NULL
      WHERE player_id = ${scope.playerId} AND club_id = ${scope.clubId} AND season_year = ${scope.season}
        AND claim_token = ${token}::uuid
      RETURNING player_id, club_id, season_year
    ),
    written AS (
      INSERT INTO ${playerSeasonStats} AS saved (player_id, team_id, competition_id, season_year, stats)
      SELECT completed.player_id, completed.club_id, reported.competition_id, completed.season_year, reported.stats
      FROM completed
      CROSS JOIN jsonb_to_recordset(${JSON.stringify(stats)}::jsonb) AS reported(competition_id bigint, stats jsonb)
      WHERE TRUE
      ON CONFLICT (player_id, team_id, competition_id, season_year) DO UPDATE
        SET stats = saved.stats || jsonb_strip_nulls(excluded.stats)
      RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM completed) AS completed, (SELECT COUNT(*)::int FROM written) AS rows_upserted
  `);
  return result.rows[0];
}

async function releaseClaims(claims: SeasonClaim[], token: string, now: Date) {
  if (claims.length === 0) return;
  const values = sql.join(
    claims.map(
      ({ target, attempted }) =>
        sql`(${target.playerId}::bigint, ${target.clubId}::bigint, ${target.season}::int, ${attempted}::boolean)`,
    ),
    sql`, `,
  );
  await db.execute(sql`
    UPDATE ${lionsAbroadSeasonRefresh} AS state
    SET claim_token = NULL, claim_until = NULL,
        attempted_at = CASE WHEN released.attempted THEN ${now.toISOString()}::timestamptz ELSE state.attempted_at END
    FROM (VALUES ${values}) AS released(player_id, club_id, season_year, attempted)
    WHERE state.player_id = released.player_id AND state.club_id = released.club_id
      AND state.season_year = released.season_year AND state.claim_token = ${token}::uuid
  `);
}

export async function refreshLionsAbroadSeasonStats(
  options: { now?: Date; batchIndex?: number; batchSize?: number } = {},
) {
  const now = options.now ?? new Date();
  const batchSize = options.batchSize ?? MAX_BATCH_SIZE;
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > MAX_BATCH_SIZE) {
    throw new RangeError(`Lions Abroad season batch size must be 1–${MAX_BATCH_SIZE}`);
  }

  const players = new Set<number>();
  const targetsByPlayerSeason = new Map<string, RefreshTarget>();
  const coverageGaps: Gap[] = [];
  for (const row of await loadClubSeasons(now)) {
    const playerId = Number(row.player_id);
    const clubId = Number(row.club_id);
    players.add(playerId);
    if (row.season_year == null || row.competition_id == null) {
      coverageGaps.push({ playerId, clubId, reason: 'no-active-club-season' });
      continue;
    }
    const season = Number(row.season_year);
    const competitionId = Number(row.competition_id);
    if (row.players_coverage === false) {
      coverageGaps.push({
        playerId,
        clubId,
        season,
        competitionId,
        reason: 'no-provider-coverage',
      });
      continue;
    }
    const key = scopeKey({ playerId, clubId, season });
    let target = targetsByPlayerSeason.get(key);
    if (!target) {
      target = { playerId, clubId, season, competitionIds: [] };
      targetsByPlayerSeason.set(key, target);
    }
    target.competitionIds.push(competitionId);
  }

  const totalBatches = Math.ceil(targetsByPlayerSeason.size / batchSize);
  const batchIndex = options.batchIndex ?? null;
  if (
    batchIndex !== null &&
    (!Number.isInteger(batchIndex) || batchIndex < 0 || batchIndex >= totalBatches)
  ) {
    throw new RangeError(
      `Lions Abroad season batch index is outside the ${totalBatches} available batches`,
    );
  }
  const token = crypto.randomUUID();
  const { claims, pending } = await claimTargets(
    targetsByPlayerSeason,
    now,
    token,
    batchSize,
    batchIndex,
  );
  const failures: Array<{ playerId: number; season: number; kind: 'provider' | 'write' }> = [];
  const outstanding = new Set(claims);
  let attempted = 0;
  let checked = 0;
  let rowsUpserted = 0;

  try {
    for (const claim of claims) {
      const { playerId, clubId, season, competitionIds } = claim.target;
      claim.attempted = true;
      attempted++;
      let observation: Awaited<ReturnType<typeof fetchPlayers>>;
      try {
        observation = await fetchPlayers({ id: playerId, season });
      } catch (error) {
        failures.push({ playerId, season, kind: 'provider' });
        if (error instanceof ApiFootballError && error.statusCode === 429) break;
        continue;
      }
      const providerErrors = Object.keys(observation?.errors ?? {});
      if (providerErrors.length > 0 || !Array.isArray(observation?.response)) {
        failures.push({ playerId, season, kind: 'provider' });
        if (providerErrors.some((key) => /rate.?limit|quota|requests/i.test(key))) break;
        continue;
      }

      const reported = new Map<number, SeasonStats>();
      for (const entry of observation.response) {
        if (entry?.player?.id !== playerId || !Array.isArray(entry.statistics)) continue;
        for (const stat of entry.statistics) {
          if (
            stat?.team?.id !== clubId ||
            stat?.league?.season !== season ||
            !competitionIds.includes(stat.league.id)
          ) {
            continue;
          }
          const stats = readSeasonStats(entry, stat);
          if (stats) {
            const competitionId = stat.league.id;
            reported.set(competitionId, { ...reported.get(competitionId), ...stats });
          }
        }
      }

      for (const competitionId of competitionIds) {
        const stats = reported.get(competitionId);
        const scope = { playerId, clubId, season, competitionId };
        if (!stats) {
          coverageGaps.push({ ...scope, reason: 'no-provider-stats' });
        } else {
          const missing = ['appearances', 'minutes', 'goals', 'assists'].filter(
            (field) => stats[field] == null,
          );
          if (missing.length > 0)
            coverageGaps.push({ ...scope, reason: 'partial-provider-stats', missing });
        }
      }

      try {
        const completion = await completeClaim(
          claim.target,
          token,
          options.now ?? new Date(),
          reported,
        );
        if (!completion?.completed) {
          failures.push({ playerId, season, kind: 'write' });
          continue;
        }
        outstanding.delete(claim);
        checked++;
        rowsUpserted += completion.rows_upserted;
      } catch {
        failures.push({ playerId, season, kind: 'write' });
      }
    }
  } finally {
    await releaseClaims([...outstanding], token, options.now ?? new Date());
  }

  return {
    totalPlayers: players.size,
    eligiblePlayerSeasons: targetsByPlayerSeason.size,
    batchIndex,
    totalBatches,
    attempted,
    deferred: claims.length - attempted,
    pending: Math.max(0, pending - checked),
    checked,
    rowsUpserted,
    failed: failures.length,
    failures,
    coverageGaps,
  };
}
