import { sql } from 'drizzle-orm';
import { fetchPlayers } from '@/lib/data/adapters/api-football/endpoints';
import type { RawPlayerEntry } from '@/lib/data/adapters/api-football/types';
import { ApiFootballError } from '@/lib/data/errors';
import { db } from '@/lib/db/client';
import { playerSeasonStats } from '@/lib/db/schema';
import { LIONS_ABROAD_ROSTER } from './lions-abroad-roster';

const MAX_BATCH_SIZE = 5;
const SLOTS_PER_DAY = 96;
const SLOT_MS = 15 * 60 * 1000;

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

function dueBatch(now: Date, totalBatches: number) {
  if (totalBatches === 0) return null;
  const cycleSlots = Math.max(SLOTS_PER_DAY, totalBatches);
  const slot = Math.floor(now.getTime() / SLOT_MS) % cycleSlots;
  const index = Math.floor((slot * totalBatches) / cycleSlots);
  const previous = Math.floor(((slot - 1) * totalBatches) / cycleSlots);
  return index === previous ? null : index;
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
    const key = `${playerId}/${season}`;
    let target = targetsByPlayerSeason.get(key);
    if (!target) {
      target = { playerId, clubId, season, competitionIds: [] };
      targetsByPlayerSeason.set(key, target);
    }
    target.competitionIds.push(competitionId);
  }

  const targets = [...targetsByPlayerSeason.values()];
  const totalBatches = Math.ceil(targets.length / batchSize);
  const batchIndex = options.batchIndex ?? dueBatch(now, totalBatches);
  if (
    batchIndex !== null &&
    (!Number.isInteger(batchIndex) || batchIndex < 0 || batchIndex >= totalBatches)
  ) {
    throw new RangeError(
      `Lions Abroad season batch index is outside the ${totalBatches} available batches`,
    );
  }
  const batch =
    batchIndex === null ? [] : targets.slice(batchIndex * batchSize, (batchIndex + 1) * batchSize);
  const failures: Array<{ playerId: number; season: number; kind: 'provider' | 'write' }> = [];
  let attempted = 0;
  let rowsUpserted = 0;

  for (const { playerId, clubId, season, competitionIds } of batch) {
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

    if (reported.size === 0) continue;
    const rows = Array.from(reported, ([competitionId, stats]) => ({
      playerId,
      teamId: clubId,
      competitionId,
      seasonYear: season,
      stats,
    }));
    try {
      await db
        .insert(playerSeasonStats)
        .values(rows)
        .onConflictDoUpdate({
          target: [
            playerSeasonStats.playerId,
            playerSeasonStats.teamId,
            playerSeasonStats.competitionId,
            playerSeasonStats.seasonYear,
          ],
          set: { stats: sql`${playerSeasonStats.stats} || jsonb_strip_nulls(excluded.stats)` },
        });
      rowsUpserted += rows.length;
    } catch {
      failures.push({ playerId, season, kind: 'write' });
    }
  }

  return {
    totalPlayers: players.size,
    eligiblePlayerSeasons: targets.length,
    batchIndex,
    totalBatches,
    attempted,
    deferred: batch.length - attempted,
    rowsUpserted,
    failed: failures.length,
    failures,
    coverageGaps,
  };
}
