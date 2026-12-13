import { sql } from 'drizzle-orm';
import { cacheLife } from 'next/cache';
import { db } from '@/lib/db/client';
import {
  getMoroccanPlayerPerformances,
  type MoroccanPerformance,
} from '@/lib/db/queries/right-rail';
import { arabicCompetitionName } from '@/lib/i18n/localized-names';
import { LIONS_ABROAD_ROSTER } from '@/lib/ingestion/lions-abroad-roster';
import { usableLogoUrl } from '@/lib/logos/status';
import { resolveTeamLogo } from '@/lib/constants/team-logos';
import { TEAM_IDS } from '@/lib/constants/canonical-ids';
import { LIONS_ABROAD_PILOT_PLAYERS } from '@/lib/lions-abroad/affiliation';

const SEASON_LEADER_LIMIT = 20;

export interface LionsAbroadFixture {
  id: number;
  kickoffAt: string;
  statusCode: string;
  minute: number | null;
  homeTeamId: number | null;
  awayTeamId: number | null;
  homeScore: number | null;
  awayScore: number | null;
  homeTeamName: string;
  awayTeamName: string;
  homeTeamSlug: string | null;
  awayTeamSlug: string | null;
  homeTeamLogoUrl?: string | null;
  awayTeamLogoUrl?: string | null;
  competitionId: number | null;
  competitionName: string;
  players: {
    playerId: number;
    playerName: string;
    playerSlug: string;
    photoUrl: string | null;
    clubName: string;
    clubSlug: string | null;
    clubCountryCode?: string | null;
    minutes: number | null;
    goals: number | null;
    assists: number | null;
    rating: number | null;
  }[];
}

export interface LionsAbroadHubData {
  fixtures: LionsAbroadFixture[];
  performances: MoroccanPerformance[];
  observedAt: number;
}

export interface LionsAbroadSeasonLeader {
  playerId: number;
  playerName: string;
  playerSlug: string;
  clubId: number;
  clubName: string;
  clubSlug: string | null;
  clubCountryCode?: string | null;
  appearances: number;
  minutes: number | null;
  goals: number | null;
  assists: number | null;
  rating: number | null;
}

function numberOrNull(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

async function loadLionsAbroadFixtures(
  locale: string,
  includePlayerStats: boolean,
): Promise<LionsAbroadFixture[]> {
  const result = await db.execute(sql`
    WITH roster AS (${LIONS_ABROAD_ROSTER}),
    lions AS (
      SELECT
        p.id AS player_id,
        COALESCE(p.name->>${locale}, p.name->>'en', p.name->>'fr') AS player_name,
        p.slug AS player_slug,
        p.photo_url,
        p.photo_status,
        roster.club_id,
        COALESCE(club.name->>${locale}, club.name->>'en', 'Unknown') AS club_name,
        club.slug AS club_slug,
        club.country_code AS club_country_code
      FROM roster
      JOIN players p ON p.id = roster.player_id
      JOIN teams club ON club.id = roster.club_id
    )
    SELECT
      f.id,
      f.kickoff_at,
      f.status_code,
      f.minute,
      f.home_team_id,
      f.away_team_id,
      f.home_score,
      f.away_score,
      f.competition_id,
      COALESCE(c.name->>${locale}, c.name->>'en', '') AS competition_name,
      COALESCE(ht.name->>${locale}, ht.name->>'en', 'TBD') AS home_team_name,
      COALESCE(at.name->>${locale}, at.name->>'en', 'TBD') AS away_team_name,
      ht.slug AS home_team_slug,
      at.slug AS away_team_slug,
      ht.logo_url AS home_team_logo_url,
      at.logo_url AS away_team_logo_url,
      ht.logo_status AS home_team_logo_status,
      at.logo_status AS away_team_logo_status,
      l.player_id,
      l.player_name,
      l.player_slug,
      l.photo_url,
      l.photo_status,
      l.club_name,
      l.club_slug,
      l.club_country_code,
      ps.minutes_played,
      ps.stats->'goals'->>'total' AS goals,
      ps.stats->'goals'->>'assists' AS assists,
      CASE WHEN ps.rating > 0 AND ps.rating <= 10 THEN ps.rating END AS rating
    FROM fixtures f
    JOIN lions l ON l.club_id IN (f.home_team_id, f.away_team_id)
    LEFT JOIN competitions c ON c.id = f.competition_id
    LEFT JOIN teams ht ON ht.id = f.home_team_id
    LEFT JOIN teams at ON at.id = f.away_team_id
    LEFT JOIN fixture_player_stats ps
      ON ${includePlayerStats} AND ps.fixture_id = f.id
      AND ps.player_id = l.player_id AND ps.team_id = l.club_id
    WHERE f.kickoff_at >= NOW() - INTERVAL '6 hours'
      AND f.kickoff_at < NOW() + INTERVAL '8 days'
    ORDER BY f.kickoff_at ASC, l.player_name ASC
  `);

  const byId = new Map<number, LionsAbroadFixture>();
  for (const row of result.rows as Array<Record<string, unknown>>) {
    const id = Number(row.id);
    let fixture = byId.get(id);
    if (!fixture) {
      const kickoff = row.kickoff_at;
      fixture = {
        id,
        kickoffAt: kickoff instanceof Date ? kickoff.toISOString() : String(kickoff),
        statusCode: String(row.status_code),
        minute: row.minute == null ? null : Number(row.minute),
        homeTeamId: row.home_team_id == null ? null : Number(row.home_team_id),
        awayTeamId: row.away_team_id == null ? null : Number(row.away_team_id),
        homeScore: row.home_score == null ? null : Number(row.home_score),
        awayScore: row.away_score == null ? null : Number(row.away_score),
        homeTeamName: String(row.home_team_name),
        awayTeamName: String(row.away_team_name),
        homeTeamSlug: (row.home_team_slug as string | null) ?? null,
        awayTeamSlug: (row.away_team_slug as string | null) ?? null,
        homeTeamLogoUrl: resolveTeamLogo(
          row.home_team_id == null ? null : Number(row.home_team_id),
          (row.home_team_logo_url as string | null) ?? null,
          row.home_team_logo_status as import('@/lib/logos/status').LogoStatus | null,
        ),
        awayTeamLogoUrl: resolveTeamLogo(
          row.away_team_id == null ? null : Number(row.away_team_id),
          (row.away_team_logo_url as string | null) ?? null,
          row.away_team_logo_status as import('@/lib/logos/status').LogoStatus | null,
        ),
        competitionId: row.competition_id == null ? null : Number(row.competition_id),
        competitionName:
          arabicCompetitionName(
            row.competition_id == null
              ? null
              : { id: Number(row.competition_id), name: { en: String(row.competition_name) } },
            locale,
          ) ?? String(row.competition_name),
        players: [],
      };
      byId.set(id, fixture);
    }
    fixture.players.push({
      playerId: Number(row.player_id),
      playerName: String(row.player_name),
      playerSlug: String(row.player_slug),
      photoUrl: usableLogoUrl(
        (row.photo_url as string | null) ?? null,
        (row.photo_status as import('@/lib/logos/status').LogoStatus | null) ?? null,
      ),
      clubName: String(row.club_name),
      clubSlug: row.club_slug as string | null,
      clubCountryCode: row.club_country_code as string | null,
      minutes: numberOrNull(row.minutes_played),
      goals: numberOrNull(row.goals),
      assists: numberOrNull(row.assists),
      rating: numberOrNull(row.rating),
    });
  }
  return [...byId.values()];
}

export async function getLionsAbroadHubData(locale = 'en'): Promise<LionsAbroadHubData> {
  'use cache';
  cacheLife('minutes');
  const [fixtures, performances] = await Promise.all([
    loadLionsAbroadFixtures(locale, true),
    getMoroccanPlayerPerformances(db, 7, 24, locale, { foreignClubOnly: true }),
  ]);
  return { fixtures, performances, observedAt: Date.now() };
}

export interface LionsAbroadAppearance {
  id: number;
  kickoffAt: string;
  homeSlug: string;
  awaySlug: string;
}

export interface LionsAbroadEvidence {
  playerId: number;
  clubId: number;
  clubAppearance?: LionsAbroadAppearance;
  moroccoAppearance?: LionsAbroadAppearance;
}

export async function getLionsAbroadPilotEvidence(): Promise<LionsAbroadEvidence[]> {
  'use cache';
  cacheLife('minutes');
  const result = await db.execute(sql`
    WITH roster AS (${LIONS_ABROAD_ROSTER})
    SELECT roster.player_id, roster.club_id, played.fixture_id, played.kickoff_at,
      played.home_slug, played.away_slug, sides.for_morocco
    FROM roster
    CROSS JOIN LATERAL (VALUES
      (roster.club_id, FALSE),
      (${TEAM_IDS.MOROCCO_MEN}::bigint, TRUE)
    ) AS sides(team_id, for_morocco)
    JOIN LATERAL (
      SELECT f.id AS fixture_id, f.kickoff_at, home.slug AS home_slug, away.slug AS away_slug
      FROM fixture_player_stats ps
      JOIN fixtures f ON f.id = ps.fixture_id AND ps.team_id IN (f.home_team_id, f.away_team_id)
      JOIN teams home ON home.id = f.home_team_id
      JOIN teams away ON away.id = f.away_team_id
      WHERE ps.player_id = roster.player_id AND ps.team_id = sides.team_id
        AND ps.minutes_played > 0 AND f.status_code IN ('FT', 'AET', 'PEN')
        AND f.kickoff_at <= NOW()
      ORDER BY f.kickoff_at DESC, f.id DESC
      LIMIT 1
    ) played ON TRUE
    WHERE roster.player_id IN (${LIONS_ABROAD_PILOT_PLAYERS[0]}, ${LIONS_ABROAD_PILOT_PLAYERS[1]})
  `);

  const evidence = new Map<number, LionsAbroadEvidence>();
  for (const row of result.rows) {
    if (
      typeof row.home_slug !== 'string' ||
      !row.home_slug ||
      typeof row.away_slug !== 'string' ||
      !row.away_slug
    )
      continue;
    const kickoffAt = new Date(row.kickoff_at as string | Date);
    if (!Number.isFinite(kickoffAt.getTime())) continue;
    const playerId = Number(row.player_id);
    const entry = evidence.get(playerId) ?? { playerId, clubId: Number(row.club_id) };
    const appearance = {
      id: Number(row.fixture_id),
      kickoffAt: kickoffAt.toISOString(),
      homeSlug: row.home_slug,
      awaySlug: row.away_slug,
    };
    if (row.for_morocco === true) entry.moroccoAppearance = appearance;
    else entry.clubAppearance = appearance;
    evidence.set(playerId, entry);
  }
  return [...evidence.values()];
}

/** Results from active seasons, limited to finished foreign club appearances with stored data. */
export async function getLionsAbroadSeasonLeaders(
  locale: string,
): Promise<LionsAbroadSeasonLeader[]> {
  'use cache';
  cacheLife('minutes');
  const result = await db.execute(sql`
    WITH roster AS (${LIONS_ABROAD_ROSTER}),
    totals AS (
      SELECT
        roster.player_id,
        COUNT(*) AS appearances,
        SUM(ps.minutes_played) AS minutes,
        SUM(CASE WHEN ps.stats->'goals'->>'total' ~ '^[0-9]{1,3}$'
          THEN (ps.stats->'goals'->>'total')::int END) AS goals,
        SUM(CASE WHEN ps.stats->'goals'->>'assists' ~ '^[0-9]{1,3}$'
          THEN (ps.stats->'goals'->>'assists')::int END) AS assists,
        AVG(ps.rating) FILTER (WHERE ps.rating > 0 AND ps.rating <= 10) AS rating
      FROM roster
      JOIN fixture_player_stats ps ON ps.player_id = roster.player_id
      JOIN fixtures f ON f.id = ps.fixture_id AND ps.team_id IN (f.home_team_id, f.away_team_id)
      JOIN seasons s ON s.competition_id = f.competition_id AND s.year = f.season_year
      JOIN teams played_for ON played_for.id = ps.team_id
      WHERE played_for.country_code <> 'MA' AND played_for.is_national IS NOT TRUE
        AND s.is_current IS TRUE
        AND (s.start_date IS NULL OR s.start_date <= (NOW() AT TIME ZONE 'Africa/Casablanca')::date)
        AND f.status_code IN ('FT', 'AET', 'PEN')
        AND (ps.minutes_played > 0 OR ps.rating > 0 AND ps.rating <= 10)
      GROUP BY roster.player_id
    )
    SELECT
      totals.*,
      club.id AS club_id,
      COALESCE(p.name->>${locale}, p.name->>'en', p.name->>'fr') AS player_name,
      p.slug AS player_slug,
      COALESCE(club.name->>${locale}, club.name->>'en', club.name->>'fr') AS club_name,
      club.slug AS club_slug,
      club.country_code AS club_country_code
    FROM totals
    JOIN roster USING (player_id)
    JOIN players p ON p.id = totals.player_id
    JOIN teams club ON club.id = roster.club_id
    ORDER BY COALESCE(totals.goals, 0) + COALESCE(totals.assists, 0) DESC,
      totals.minutes DESC NULLS LAST, totals.appearances DESC, p.id
    LIMIT ${SEASON_LEADER_LIMIT}
  `);

  return result.rows.map((row) => ({
    playerId: Number(row.player_id),
    playerName: String(row.player_name),
    playerSlug: String(row.player_slug),
    clubId: Number(row.club_id),
    clubName: String(row.club_name),
    clubSlug: row.club_slug as string | null,
    clubCountryCode: row.club_country_code as string | null,
    appearances: Number(row.appearances),
    minutes: numberOrNull(row.minutes),
    goals: numberOrNull(row.goals),
    assists: numberOrNull(row.assists),
    rating: numberOrNull(row.rating),
  }));
}

/**
 * Moroccan players at either club, per fixture id (the Lions Abroad window, 8 days). Used by the
 * Top matches score; fixture discovery does not read the per-player performance table here.
 */
export async function getLionsAbroadFixtureCounts(): Promise<Record<number, number>> {
  'use cache';
  cacheLife('minutes');
  const fixtures = await loadLionsAbroadFixtures('en', false);
  return Object.fromEntries(fixtures.map((f) => [f.id, f.players.length]));
}
