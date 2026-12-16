import { sql } from 'drizzle-orm';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import { resolveTeamLogo } from '@/lib/constants/team-logos';
import { teamLabel } from '@/lib/i18n/localized-names';
import type { Locale } from '@/lib/i18n/config';
import type { LogoStatus } from '@/lib/logos/status';
import type * as schema from '../schema';
import { officialPlayerDisplayName, type LeagueStatsClub } from './league';

export interface PremierLeagueCleanSheets {
  leaders: {
    id: number;
    slug: string;
    name: string;
    team: string;
    teamLogo: string | null;
    club?: LeagueStatsClub;
    value: number;
  }[];
  complete: boolean;
}

type FixtureSideRow = {
  fixture_id: string;
  team_id: string | null;
  goals_for: number | null;
  goals_against: number | null;
  player_id: string | null;
  minutes_played: number | null;
  match_duration: number | null;
  was_replaced_or_sent_off: boolean;
  player_slug: string | null;
  first_name: string | null;
  last_name: string | null;
  player_name: Record<string, string> | null;
  team_name: Record<string, string> | null;
  team_slug: string | null;
  team_country_code: string | null;
  team_is_national: boolean | null;
  team_logo: string | null;
  team_logo_status: LogoStatus | null;
};

/** Official-style goalkeeper clean sheets require a full match with no goals conceded. */
export async function getCompetitionCleanSheets(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
  locale: Locale,
): Promise<PremierLeagueCleanSheets> {
  const { rows } = await db.execute<FixtureSideRow>(sql`
    SELECT f.id AS fixture_id, side.team_id, side.goals_for, side.goals_against,
      p.id AS player_id, keeper.minutes_played, p.slug AS player_slug,
      CASE
        WHEN f.status_code = 'AET'
          OR (f.status_code = 'PEN' AND (f.home_score_et IS NOT NULL OR f.away_score_et IS NOT NULL))
        THEN 120
        ELSE 90
      END AS match_duration,
      p.firstname AS first_name, p.lastname AS last_name, p.name AS player_name,
      t.name AS team_name, t.slug AS team_slug, t.country_code AS team_country_code,
      t.is_national AS team_is_national, t.logo_url AS team_logo, t.logo_status AS team_logo_status,
      EXISTS (
        SELECT 1 FROM fixture_events e
        WHERE e.fixture_id = f.id
          AND (
            (lower(e.type) = 'subst' AND (e.player_id = p.id OR e.assist_player_id = p.id))
            OR (e.player_id = p.id AND lower(e.type) = 'card'
                AND (lower(e.detail) LIKE '%red%' OR lower(e.detail) LIKE '%second yellow%'))
          )
      ) AS was_replaced_or_sent_off
    FROM fixtures f
    CROSS JOIN LATERAL (
      VALUES (f.home_team_id, f.home_score, f.away_score),
             (f.away_team_id, f.away_score, f.home_score)
    ) AS side(team_id, goals_for, goals_against)
    LEFT JOIN fixture_player_stats keeper ON keeper.fixture_id = f.id
      AND keeper.team_id = side.team_id
      AND side.goals_against = 0
      AND lower(keeper.position) IN ('g', 'goalkeeper')
      AND keeper.minutes_played > 0
    LEFT JOIN players p ON p.id = keeper.player_id
    LEFT JOIN teams t ON t.id = keeper.team_id
    WHERE f.competition_id = ${competitionId}
      AND f.season_year = ${seasonYear}
      AND f.status_code IN ('FT', 'AET', 'PEN')
    ORDER BY f.kickoff_at DESC, f.id DESC, side.team_id, p.id
  `);

  const possibleCleanSheets = new Map<string, FixtureSideRow[]>();
  let complete = rows.length > 0;
  for (const row of rows) {
    if (row.goals_for == null || row.goals_against == null || row.team_id == null) {
      complete = false;
      continue;
    }
    if (row.goals_against !== 0) continue;
    const key = `${row.fixture_id}:${row.team_id}`;
    const appearances = possibleCleanSheets.get(key) ?? [];
    if (row.player_id != null && row.player_slug != null) appearances.push(row);
    possibleCleanSheets.set(key, appearances);
  }

  const byKeeper = new Map<number, PremierLeagueCleanSheets['leaders'][number]>();
  for (const appearances of possibleCleanSheets.values()) {
    if (appearances.length > 1 || appearances.some((row) => row.was_replaced_or_sent_off)) {
      // Multiple keepers or a recorded substitution/send-off rules out a full match.
      continue;
    }
    const keeper = appearances[0];
    if (!keeper || (keeper.minutes_played ?? 0) < (keeper.match_duration ?? 90)) {
      complete = false;
      continue;
    }

    const id = Number(keeper.player_id);
    const leader = byKeeper.get(id);
    if (leader) {
      leader.value++;
      continue;
    }
    // Credit the season once per keeper, showing the club of the most recent credited match.
    const teamId = Number(keeper.team_id);
    byKeeper.set(id, {
      id,
      slug: keeper.player_slug!,
      name: officialPlayerDisplayName({
        firstname: keeper.first_name,
        lastname: keeper.last_name,
        nameI18n: keeper.player_name,
        locale,
        fallback: keeper.player_slug!,
      }),
      team: teamLabel({ id: teamId, name: keeper.team_name }, locale),
      teamLogo: resolveTeamLogo(teamId, keeper.team_logo, keeper.team_logo_status),
      club:
        keeper.team_slug && !keeper.team_is_national
          ? { slug: keeper.team_slug, countryCode: keeper.team_country_code }
          : undefined,
      value: 1,
    });
  }

  const leaders = [...byKeeper.values()].sort((a, b) => b.value - a.value || a.id - b.id);
  return { leaders, complete };
}
