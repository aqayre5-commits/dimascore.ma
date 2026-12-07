import { sql } from 'drizzle-orm';
import { TEAM_IDS } from '@/lib/constants/canonical-ids';

const moroccoSeniorTeams = sql`${TEAM_IDS.MOROCCO_MEN}, ${TEAM_IDS.MOROCCO_WOMEN}`;

/** Current Moroccan players with a confirmed foreign club association. */
export const LIONS_ABROAD_ROSTER = sql`
  WITH senior_appearances AS (
    SELECT DISTINCT stats.player_id
    FROM fixtures f
    JOIN fixture_player_stats stats ON stats.fixture_id = f.id
      AND stats.team_id IN (${moroccoSeniorTeams})
      AND stats.team_id IN (f.home_team_id, f.away_team_id)
      AND stats.minutes_played > 0
    WHERE f.status_code IN ('FT', 'AET', 'PEN')
      AND (f.home_team_id IN (${moroccoSeniorTeams}) OR f.away_team_id IN (${moroccoSeniorTeams}))
  ),
  players_with_direct_club AS (
    SELECT p.id AS player_id, club.id AS direct_club_id
    FROM players p
    LEFT JOIN teams club ON club.id = p.current_team_id AND club.is_national IS FALSE
      AND club.id NOT IN (${moroccoSeniorTeams})
    WHERE p.slug IS NOT NULL AND (
      p.nationality_code = 'MA' OR (
        p.nationality_code IS NULL AND (
          EXISTS (
            SELECT 1 FROM squad_members national_squad
            WHERE national_squad.player_id = p.id
              AND national_squad.team_id IN (${moroccoSeniorTeams})
          ) OR EXISTS (
            SELECT 1 FROM tournament_squads tournament_squad
            WHERE tournament_squad.player_id = p.id
              AND tournament_squad.team_id IN (${moroccoSeniorTeams})
          ) OR p.id IN (SELECT player_id FROM senior_appearances)
        )
      )
    )
  ),
  club_squad_memberships AS (
    SELECT p.player_id, member.team_id
    FROM players_with_direct_club p
    JOIN squad_members member ON member.player_id = p.player_id
    JOIN teams club ON club.id = member.team_id AND club.is_national IS FALSE
      AND club.id NOT IN (${moroccoSeniorTeams})
    WHERE p.direct_club_id IS NULL
  ),
  squad_clubs AS (
    SELECT player_id, COUNT(*) AS club_count, MIN(team_id) AS only_club_id
    FROM club_squad_memberships
    GROUP BY player_id
  ),
  latest_club_appearances AS (
    SELECT DISTINCT ON (member.player_id) member.player_id, member.team_id
    FROM club_squad_memberships member
    JOIN squad_clubs clubs ON clubs.player_id = member.player_id AND clubs.club_count > 1
    JOIN fixture_player_stats stats ON stats.player_id = member.player_id
      AND stats.team_id = member.team_id AND stats.minutes_played > 0
    JOIN fixtures f ON f.id = stats.fixture_id
      AND stats.team_id IN (f.home_team_id, f.away_team_id)
    WHERE f.status_code IN ('FT', 'AET', 'PEN')
    ORDER BY member.player_id, f.kickoff_at DESC, f.id DESC
  )
  SELECT p.player_id, club.id AS club_id
  FROM players_with_direct_club p
  LEFT JOIN squad_clubs squads ON squads.player_id = p.player_id
  LEFT JOIN latest_club_appearances last_played ON last_played.player_id = p.player_id
  JOIN teams club ON club.id = COALESCE(
    p.direct_club_id,
    CASE WHEN squads.club_count = 1 THEN squads.only_club_id ELSE last_played.team_id END
  )
  WHERE club.country_code <> 'MA'
`;
