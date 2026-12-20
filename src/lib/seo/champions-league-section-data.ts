import { sql, type SQL } from 'drizzle-orm';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { db } from '@/lib/db/client';
import type { ChampionsLeagueSection } from './champions-league-sections';

function statsCoverage(competitionId: SQL | number, seasonYear: SQL | number) {
  return sql`
    (
      EXISTS (
        SELECT 1 FROM player_season_stats stats
        JOIN players p ON p.id = stats.player_id
        WHERE stats.competition_id = ${competitionId} AND stats.season_year = ${seasonYear}
          AND (
            (stats.stats->>'goals' ~ '^[0-9]{1,9}$' AND stats.stats->>'goals' ~ '[1-9]')
            OR (stats.stats->>'assists' ~ '^[0-9]{1,9}$' AND stats.stats->>'assists' ~ '[1-9]')
          )
      )
      OR EXISTS (
        SELECT 1 FROM fixtures f
        JOIN fixture_events e ON e.fixture_id = f.id
        WHERE f.competition_id = ${competitionId} AND f.season_year = ${seasonYear}
          AND e.type = 'Goal'
          AND e.detail IN ('Normal Goal', 'Penalty')
          AND e.comments IS DISTINCT FROM 'Penalty Shootout'
          AND EXISTS (SELECT 1 FROM players p WHERE p.id IN (e.player_id, e.assist_player_id))
      )
    )
  `;
}

/** The Stats document is published when its season has a scorer or assist leaderboard. */
export const championsLeagueStatsSeasonCondition = statsCoverage(
  sql`seasons.competition_id`,
  sql`seasons.year`,
);

const AVAILABILITY_TTL_MS = 60_000;
const availability = new Map<string, { expiresAt: number; hasData: boolean }>();

export async function hasChampionsLeagueSectionData(
  competitionId: number,
  seasonYear: number,
  tab: ChampionsLeagueSection,
): Promise<boolean> {
  if (competitionId !== LEAGUE_IDS.CHAMPIONS_LEAGUE) return false;
  const key = `${seasonYear}:${tab}`;
  const cached = availability.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.hasData;

  const condition =
    tab === 'stats'
      ? statsCoverage(competitionId, seasonYear)
      : sql`EXISTS (
          SELECT 1 FROM fixtures
          WHERE competition_id = ${competitionId} AND season_year = ${seasonYear}
        )`;
  const result = await db.execute(sql`SELECT 1 WHERE ${condition}`);
  const hasData = result.rows.length > 0;
  availability.set(key, { hasData, expiresAt: Date.now() + AVAILABILITY_TTL_MS });
  return hasData;
}
