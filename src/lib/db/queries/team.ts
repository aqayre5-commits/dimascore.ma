import { cache } from 'react';
import { eq, and, or, asc, desc, gte, inArray } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from '../schema';
import type { FixtureWithTeams, StandingRow } from '../queries';
import { hydrateFixtures, getTeamsMap } from '../queries-hydrate';
import { resolveCompetitionLogo } from '@/lib/constants/competition-logos';
import { usableLogoUrl, type LogoStatus } from '@/lib/logos/status';
import { countryFlagSrc, flagImageSrc, nationalFlagCountry } from '@/lib/logos/flag-src';
import { resolveTeamLogo } from '@/lib/constants/team-logos';
import { parseTrailingId } from '@/lib/seo/entity-slug';

// ── Types ──

export interface TeamDetail {
  id: number;
  slug: string;
  name: Record<string, string>;
  shortName: Record<string, string>;
  code: string | null;
  countryCode: string | null;
  founded: number | null;
  logoUrl: string | null;
  logoStatus: LogoStatus | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  isNational: boolean | null;
  isWomen: boolean | null;
  venue: { id: number; name: string | null; city: string | null; capacity: number | null } | null;
  coach: { id: number; name: string; photoUrl: string | null } | null;
}

export interface SquadPlayer {
  id: number;
  slug: string;
  name: Record<string, string>;
  firstname: string | null;
  lastname: string | null;
  position: string | null;
  shirtNumber: number | null;
  photoUrl: string | null;
  photoStatus?: import('@/lib/logos/status').LogoStatus | null;
  birthDate: string | null;
  nationalityCode: string | null;
  injured: boolean | null;
}

function sanitizeSquadPlayers<
  T extends {
    photoUrl: string | null;
    photoStatus?: import('@/lib/logos/status').LogoStatus | null;
  },
>(rows: T[]): T[] {
  return rows.map((r) => ({ ...r, photoUrl: usableLogoUrl(r.photoUrl, r.photoStatus ?? null) }));
}

// ── Q1: Team by slug ──

// Cached per-request so generateMetadata and the page body share one DB query.
export const getTeamBySlug = cache(getTeamBySlugImpl);
async function getTeamBySlugImpl(
  db: NeonHttpDatabase<typeof schema>,
  slug: string,
): Promise<TeamDetail | null> {
  // Resolve by the stable trailing ID so a stale/renamed name-part still finds the team (the page
  // then 301s to the canonical slug). Fall back to an exact slug match for any legacy id-less slug.
  const trailingId = parseTrailingId(slug);
  const teamParent = alias(schema.teams, 'team_parent');
  const rows = await db
    .select({
      id: schema.teams.id,
      slug: schema.teams.slug,
      name: schema.teams.name,
      shortName: schema.teams.shortName,
      code: schema.teams.code,
      countryCode: schema.teams.countryCode,
      founded: schema.teams.founded,
      logoUrl: schema.teams.logoUrl,
      logoStatus: schema.teams.logoStatus,
      parentLogoUrl: teamParent.logoUrl,
      parentLogoStatus: teamParent.logoStatus,
      primaryColor: schema.teams.primaryColor,
      secondaryColor: schema.teams.secondaryColor,
      isNational: schema.teams.isNational,
      isWomen: schema.teams.isWomen,
      venueId: schema.teams.venueId,
    })
    .from(schema.teams)
    .leftJoin(teamParent, eq(schema.teams.parentTeamId, teamParent.id))
    .where(trailingId != null ? eq(schema.teams.id, trailingId) : eq(schema.teams.slug, slug))
    .limit(1);

  if (rows.length === 0) return null;
  const team = rows[0];

  // Batch: fetch venue + coach in parallel
  const [venue, coach] = await Promise.all([
    team.venueId
      ? db
          .select({
            id: schema.venues.id,
            name: schema.venues.name,
            city: schema.venues.city,
            capacity: schema.venues.capacity,
          })
          .from(schema.venues)
          .where(eq(schema.venues.id, team.venueId))
          .limit(1)
          .then((r) => r[0] ?? null)
      : null,
    db
      .select({
        id: schema.coaches.id,
        name: schema.coaches.name,
        photoUrl: schema.coaches.photoUrl,
      })
      .from(schema.coaches)
      .where(eq(schema.coaches.currentTeamId, team.id))
      .limit(1)
      .then((r) => r[0] ?? null),
  ]);

  const nationalCountry = nationalFlagCountry(team.id, team.isNational, team.countryCode);
  const useFlag = team.isNational || !!nationalCountry;
  const ownLogo = useFlag
    ? countryFlagSrc(nationalCountry)
    : resolveTeamLogo(team.id, team.logoUrl, team.logoStatus);
  const parentLogo = useFlag ? null : usableLogoUrl(team.parentLogoUrl, team.parentLogoStatus);
  return {
    id: team.id,
    slug: team.slug,
    name: team.name,
    shortName: team.shortName,
    code: team.code,
    countryCode: nationalCountry ?? team.countryCode,
    founded: team.founded,
    logoUrl: ownLogo ?? parentLogo,
    logoStatus: ownLogo
      ? 'ok'
      : parentLogo
        ? (team.parentLogoStatus ?? 'ok')
        : (team.logoStatus ?? 'missing'),
    primaryColor: team.primaryColor ?? null,
    secondaryColor: team.secondaryColor ?? null,
    isNational: team.isNational,
    isWomen: team.isWomen,
    venue,
    coach,
  };
}

// ── Q2: Team fixtures (upcoming + recent) ──

export async function getTeamFixtures(
  db: NeonHttpDatabase<typeof schema>,
  teamId: number,
  limit = 10,
): Promise<FixtureWithTeams[]> {
  const rows = await db
    .select()
    .from(schema.fixtures)
    .where(or(eq(schema.fixtures.homeTeamId, teamId), eq(schema.fixtures.awayTeamId, teamId)))
    .orderBy(asc(schema.fixtures.kickoffAt))
    .limit(limit);

  return hydrateFixtures(db, rows);
}

// ── Q2b: Team fixtures with competition info (for grouped match list) ──

export interface CompetitionSnapshot {
  id: number;
  name: Record<string, string>;
  logoUrl: string | null;
}

export interface FixtureWithCompetition extends FixtureWithTeams {
  competition: CompetitionSnapshot | null;
}

export async function getTeamFixturesWithCompetition(
  db: NeonHttpDatabase<typeof schema>,
  teamId: number,
  limit = 40,
): Promise<FixtureWithCompetition[]> {
  const rows = await db
    .select()
    .from(schema.fixtures)
    .where(or(eq(schema.fixtures.homeTeamId, teamId), eq(schema.fixtures.awayTeamId, teamId)))
    .orderBy(asc(schema.fixtures.kickoffAt))
    .limit(limit);

  const hydrated = await hydrateFixtures(db, rows);

  // Hydrate competition names
  const compIds = [
    ...new Set(rows.map((r) => r.competitionId).filter((id): id is number => id != null)),
  ];
  const compsMap = await getCompetitionsMap(db, compIds);

  return hydrated.map((f, i) => ({
    ...f,
    competition: rows[i].competitionId ? (compsMap.get(rows[i].competitionId!) ?? null) : null,
  }));
}

async function getCompetitionsMap(
  db: NeonHttpDatabase<typeof schema>,
  compIds: number[],
): Promise<Map<number, CompetitionSnapshot>> {
  if (compIds.length === 0) return new Map();
  const comps = await db
    .select({
      id: schema.competitions.id,
      name: schema.competitions.name,
      logoUrl: schema.competitions.logoUrl,
    })
    .from(schema.competitions)
    .where(inArray(schema.competitions.id, compIds));

  const map = new Map<number, CompetitionSnapshot>();
  for (const c of comps) map.set(c.id, { ...c, logoUrl: resolveCompetitionLogo(c.id, c.logoUrl) });
  return map;
}

// ── Q3: Team squad ──

export async function getTeamSquad(
  db: NeonHttpDatabase<typeof schema>,
  teamId: number,
): Promise<SquadPlayer[]> {
  // Use squad_members junction table (supports players in multiple squads)
  // Fall back to currentTeamId if no squad_members rows exist
  const memberRows = await db
    .select({
      id: schema.players.id,
      slug: schema.players.slug,
      name: schema.players.name,
      firstname: schema.players.firstname,
      lastname: schema.players.lastname,
      position: schema.players.position,
      shirtNumber: schema.players.shirtNumber,
      photoUrl: schema.players.photoUrl,
      photoStatus: schema.players.photoStatus,
      birthDate: schema.players.birthDate,
      nationalityCode: schema.players.nationalityCode,
      injured: schema.players.injured,
    })
    .from(schema.squadMembers)
    .innerJoin(schema.players, eq(schema.squadMembers.playerId, schema.players.id))
    .where(eq(schema.squadMembers.teamId, teamId))
    .orderBy(
      sql`CASE ${schema.players.position}
        WHEN 'Goalkeeper' THEN 1
        WHEN 'Defender' THEN 2
        WHEN 'Midfielder' THEN 3
        WHEN 'Attacker' THEN 4
        ELSE 5
      END`,
      asc(schema.players.shirtNumber),
    );

  if (memberRows.length > 0) return sanitizeSquadPlayers(memberRows);

  // Fallback for teams not yet synced to squad_members
  return sanitizeSquadPlayers(
    await db
      .select({
        id: schema.players.id,
        slug: schema.players.slug,
        name: schema.players.name,
        firstname: schema.players.firstname,
        lastname: schema.players.lastname,
        position: schema.players.position,
        shirtNumber: schema.players.shirtNumber,
        photoUrl: schema.players.photoUrl,
        photoStatus: schema.players.photoStatus,
        birthDate: schema.players.birthDate,
        nationalityCode: schema.players.nationalityCode,
        injured: schema.players.injured,
      })
      .from(schema.players)
      .where(eq(schema.players.currentTeamId, teamId))
      .orderBy(
        sql`CASE position
        WHEN 'Goalkeeper' THEN 1
        WHEN 'Defender' THEN 2
        WHEN 'Midfielder' THEN 3
        WHEN 'Attacker' THEN 4
        ELSE 5
      END`,
        asc(schema.players.shirtNumber),
      ),
  );
}

// ── Curated tournament squad (e.g. official World Cup 2026 roster) ──

export interface TeamTournamentSquad {
  players: SquadPlayer[];
  competitionId: number;
  competitionName: Record<string, string>;
  seasonYear: number;
}

export async function getTeamTournamentSquad(
  db: NeonHttpDatabase<typeof schema>,
  teamId: number,
): Promise<TeamTournamentSquad | null> {
  // Most recent curated roster for this team (e.g. World Cup 2026).
  const latest = await db
    .select({
      competitionId: schema.tournamentSquads.competitionId,
      seasonYear: schema.tournamentSquads.seasonYear,
    })
    .from(schema.tournamentSquads)
    .where(eq(schema.tournamentSquads.teamId, teamId))
    .orderBy(desc(schema.tournamentSquads.seasonYear))
    .limit(1);

  if (latest.length === 0) return null;
  const { competitionId, seasonYear } = latest[0];

  const playersRaw = await db
    .select({
      id: schema.players.id,
      slug: schema.players.slug,
      name: schema.players.name,
      firstname: schema.players.firstname,
      lastname: schema.players.lastname,
      position: schema.players.position,
      shirtNumber: schema.players.shirtNumber,
      photoUrl: schema.players.photoUrl,
      photoStatus: schema.players.photoStatus,
      birthDate: schema.players.birthDate,
      nationalityCode: schema.players.nationalityCode,
      injured: schema.players.injured,
    })
    .from(schema.tournamentSquads)
    .innerJoin(schema.players, eq(schema.tournamentSquads.playerId, schema.players.id))
    .where(
      and(
        eq(schema.tournamentSquads.teamId, teamId),
        eq(schema.tournamentSquads.competitionId, competitionId),
        eq(schema.tournamentSquads.seasonYear, seasonYear),
      ),
    )
    .orderBy(
      sql`CASE ${schema.players.position}
        WHEN 'Goalkeeper' THEN 1
        WHEN 'Defender' THEN 2
        WHEN 'Midfielder' THEN 3
        WHEN 'Attacker' THEN 4
        ELSE 5
      END`,
      asc(schema.players.shirtNumber),
    );
  const players = sanitizeSquadPlayers(playersRaw);

  if (players.length === 0) return null;

  const comp = await db
    .select({ name: schema.competitions.name })
    .from(schema.competitions)
    .where(eq(schema.competitions.id, competitionId))
    .limit(1);

  return {
    players,
    competitionId,
    competitionName: comp[0]?.name ?? { en: '' },
    seasonYear,
  };
}

// ── Key players (top contributors by goals+assists, recent seasons) ──

export interface KeyPlayer {
  id: number;
  name: Record<string, string>;
  position: string | null;
  photoUrl: string | null;
  photoStatus?: import('@/lib/logos/status').LogoStatus | null;
  clubName: Record<string, string> | null;
  clubLogoUrl: string | null;
  clubLogoStatus?: import('@/lib/logos/status').LogoStatus | null;
  goals: number;
  assists: number;
}

export async function getTeamKeyPlayers(
  db: NeonHttpDatabase<typeof schema>,
  teamId: number,
  limit = 4,
): Promise<KeyPlayer[]> {
  // Recent window = the two most recent seasons we have stats for this team.
  const maxRow = await db.execute(
    sql`SELECT max(season_year) AS m FROM player_season_stats WHERE team_id = ${teamId}`,
  );
  const maxSeason = Number((maxRow.rows[0] as { m: string | null })?.m ?? 0);
  if (!maxSeason) return [];
  const cutoff = maxSeason - 1;

  const rows = await db.execute(
    sql`SELECT p.id, p.name, p.position, p.photo_url AS "photoUrl", p.photo_status AS "photoStatus",
               ct.name AS "clubName", COALESCE(ct.logo_url, ctp.logo_url) AS "clubLogoUrl",
               COALESCE(ct.logo_status, ctp.logo_status) AS "clubLogoStatus",
               SUM(COALESCE((pss.stats->>'goals')::int, 0)) AS goals,
               SUM(COALESCE((pss.stats->>'assists')::int, 0)) AS assists
        FROM player_season_stats pss
        JOIN players p ON p.id = pss.player_id
        JOIN squad_members sm ON sm.team_id = ${teamId} AND sm.player_id = p.id
        LEFT JOIN teams ct ON ct.id = p.current_team_id
        LEFT JOIN teams ctp ON ctp.id = ct.parent_team_id
        WHERE pss.team_id = ${teamId} AND pss.season_year >= ${cutoff}
        GROUP BY p.id, p.name, p.position, p.photo_url, p.photo_status, ct.name, ct.logo_url, ct.logo_status, ctp.logo_url, ctp.logo_status
        HAVING SUM(COALESCE((pss.stats->>'goals')::int, 0))
             + SUM(COALESCE((pss.stats->>'assists')::int, 0)) > 0
        ORDER BY (SUM(COALESCE((pss.stats->>'goals')::int, 0))
                + SUM(COALESCE((pss.stats->>'assists')::int, 0))) DESC,
                 SUM(COALESCE((pss.stats->>'goals')::int, 0)) DESC
        LIMIT ${limit}`,
  );

  return (
    rows.rows as {
      id: string;
      name: Record<string, string>;
      position: string | null;
      photoUrl: string | null;
      photoStatus: import('@/lib/logos/status').LogoStatus | null;
      clubName: Record<string, string> | null;
      clubLogoUrl: string | null;
      clubLogoStatus: import('@/lib/logos/status').LogoStatus | null;
      goals: string;
      assists: string;
    }[]
  ).map((r) => ({
    id: Number(r.id),
    name: r.name,
    position: r.position,
    photoUrl: usableLogoUrl(r.photoUrl, r.photoStatus),
    photoStatus: r.photoStatus ?? null,
    clubName: r.clubName,
    clubLogoUrl: usableLogoUrl(r.clubLogoUrl, r.clubLogoStatus),
    clubLogoStatus: r.clubLogoStatus ?? null,
    goals: Number(r.goals),
    assists: Number(r.assists),
  }));
}

// ── Tournament top scorers & assists (team's current/upcoming tournament) ──

export interface TournamentScorerRow {
  playerId: number | null;
  name: string;
  photo: string | null;
  teamName: string | null;
  teamLogo: string | null;
  value: number;
}

export interface TournamentScorers {
  competitionName: Record<string, string>;
  scorers: TournamentScorerRow[];
  assisters: TournamentScorerRow[];
}

function mapScorerRows(
  rows: {
    player_id: string | null;
    name: string | null;
    photo: string | null;
    photo_status: string | null;
    team_id: string | number | null;
    team_name: string | null;
    team_country_code: string | null;
    team_is_national: boolean | null;
    team_logo: string | null;
    team_logo_status: string | null;
    value: string;
  }[],
): TournamentScorerRow[] {
  return rows.map((r) => ({
    playerId: r.player_id != null ? Number(r.player_id) : null,
    name: r.name ?? '—',
    photo: usableLogoUrl(
      r.photo,
      (r.photo_status as import('@/lib/logos/status').LogoStatus | null) ?? null,
    ),
    teamName: r.team_name,
    teamLogo: flagImageSrc({
      teamId: r.team_id == null ? null : Number(r.team_id),
      countryCode: r.team_country_code,
      isNational: r.team_is_national,
      logoUrl: r.team_logo,
      logoStatus: r.team_logo_status as LogoStatus | null,
    }),
    value: Number(r.value),
  }));
}

export async function getTeamTournamentScorers(
  db: NeonHttpDatabase<typeof schema>,
  teamId: number,
  locale: string,
  limit = 5,
): Promise<TournamentScorers | null> {
  // Prefer the team's curated tournament (e.g. World Cup 2026) — the same signal the Squad tab
  // uses (getTeamTournamentSquad) — so national teams show their tournament scorers even when
  // their next fixture is a different competition (e.g. Morocco's upcoming AFCON qualifiers).
  // Fall back to the nearest upcoming/live fixture for teams without a curated squad (clubs →
  // their league).
  //
  // Anchor to the newest squad season that actually HAS goal events: at season rollover a
  // pre-season squad row lands for an edition with zero events, and picking it purely by
  // season_year would blank a populated scorer card while the real data sits one edition back.
  // `has_events DESC, season_year DESC` = newest-with-data, else newest (a legitimate empty state).
  let compId: number;
  let season: number;
  const squad = await db.execute(
    sql`WITH squad_seasons AS (
          SELECT DISTINCT competition_id, season_year
          FROM tournament_squads
          WHERE team_id = ${teamId}
        )
        SELECT s.competition_id, s.season_year,
               EXISTS (
                 SELECT 1 FROM fixture_events e
                 JOIN fixtures f ON f.id = e.fixture_id
                 WHERE f.competition_id = s.competition_id
                   AND f.season_year = s.season_year
                   AND e.team_id = ${teamId}
                   AND e.type = 'Goal'
               ) AS has_events
        FROM squad_seasons s
        ORDER BY has_events DESC, s.season_year DESC
        LIMIT 1`,
  );
  if (squad.rows.length > 0) {
    const sq = squad.rows[0] as { competition_id: string | number; season_year: string | number };
    compId = Number(sq.competition_id);
    season = Number(sq.season_year);
  } else {
    const fx = await db.execute(
      sql`SELECT competition_id, season_year FROM fixtures
          WHERE (home_team_id = ${teamId} OR away_team_id = ${teamId})
            AND status_code NOT IN ('FT','AET','PEN','PST','CANC','ABD','AWD','WO')
            AND kickoff_at >= NOW() - interval '3 hours'
          ORDER BY kickoff_at ASC LIMIT 1`,
    );
    if (fx.rows.length === 0) return null;
    const fxRow = fx.rows[0] as { competition_id: string | null; season_year: string | null };
    if (fxRow.competition_id == null || fxRow.season_year == null) return null;
    compId = Number(fxRow.competition_id);
    season = Number(fxRow.season_year);
  }

  const nameRow = await db.execute(sql`SELECT name FROM competitions WHERE id = ${compId} LIMIT 1`);
  if (nameRow.rows.length === 0) return null;
  const competitionName = (nameRow.rows[0] as { name: Record<string, string> }).name;

  // Computed from this edition's goal events (fixture_events), the same accurate source the
  // competition page uses (getEditionTopScorers/getEditionTopAssists), scoped to this team.
  // Own goals excluded; penalties count. Names/teams come from the localized players/teams tables.
  const scorerRows = await db.execute(
    sql`SELECT p.id AS player_id, p.photo_url AS photo, p.photo_status,
               COALESCE(p.name->>${locale}, p.name->>'en') AS name,
               t.id AS team_id, t.is_national AS team_is_national,
               COALESCE(t.country_code, tp.country_code) AS team_country_code,
               COALESCE(t.name->>${locale}, t.name->>'en') AS team_name,
               COALESCE(t.logo_url, tp.logo_url) AS team_logo,
               COALESCE(t.logo_status, tp.logo_status) AS team_logo_status,
               COUNT(*)::int AS value
        FROM fixture_events e
        JOIN fixtures f ON f.id = e.fixture_id
        JOIN players p ON p.id = e.player_id
        LEFT JOIN teams t ON t.id = e.team_id
        LEFT JOIN teams tp ON tp.id = t.parent_team_id
        WHERE f.competition_id = ${compId} AND f.season_year = ${season} AND e.team_id = ${teamId}
          AND e.type = 'Goal' AND e.detail IN ('Normal Goal', 'Penalty')
          AND e.comments IS DISTINCT FROM 'Penalty Shootout'
        GROUP BY p.id, t.id, tp.country_code, tp.logo_url, tp.logo_status
        ORDER BY value DESC, p.slug
        LIMIT ${limit}`,
  );
  const assistRows = await db.execute(
    sql`SELECT p.id AS player_id, p.photo_url AS photo, p.photo_status,
               COALESCE(p.name->>${locale}, p.name->>'en') AS name,
               t.id AS team_id, t.is_national AS team_is_national,
               COALESCE(t.country_code, tp.country_code) AS team_country_code,
               COALESCE(t.name->>${locale}, t.name->>'en') AS team_name,
               COALESCE(t.logo_url, tp.logo_url) AS team_logo,
               COALESCE(t.logo_status, tp.logo_status) AS team_logo_status,
               COUNT(*)::int AS value
        FROM fixture_events e
        JOIN fixtures f ON f.id = e.fixture_id
        JOIN players p ON p.id = e.assist_player_id
        LEFT JOIN teams t ON t.id = e.team_id
        LEFT JOIN teams tp ON tp.id = t.parent_team_id
        WHERE f.competition_id = ${compId} AND f.season_year = ${season} AND e.team_id = ${teamId}
          AND e.type = 'Goal' AND e.detail IN ('Normal Goal', 'Penalty')
          AND e.comments IS DISTINCT FROM 'Penalty Shootout'
          AND e.assist_player_id IS NOT NULL
        GROUP BY p.id, t.id, tp.country_code, tp.logo_url, tp.logo_status
        ORDER BY value DESC, p.slug
        LIMIT ${limit}`,
  );

  return {
    competitionName,
    scorers: mapScorerRows(scorerRows.rows as Parameters<typeof mapScorerRows>[0]),
    assisters: mapScorerRows(assistRows.rows as Parameters<typeof mapScorerRows>[0]),
  };
}

// ── Q4: Team standings (find team's primary competition, fetch standings) ──

export async function getTeamStandings(
  db: NeonHttpDatabase<typeof schema>,
  teamId: number,
): Promise<{ competitionId: number; seasonYear: number; standings: StandingRow[] } | null> {
  // Find the team's most recent standings entry
  const standingRow = await db
    .select({
      competitionId: schema.standings.competitionId,
      seasonYear: schema.standings.seasonYear,
    })
    .from(schema.standings)
    .where(eq(schema.standings.teamId, teamId))
    .orderBy(desc(schema.standings.seasonYear))
    .limit(1);

  if (standingRow.length === 0) return null;

  const { competitionId, seasonYear } = standingRow[0];
  if (competitionId == null) return null;

  // Fetch full standings for that competition/season
  const rows = await db
    .select()
    .from(schema.standings)
    .where(
      and(
        eq(schema.standings.competitionId, competitionId),
        eq(schema.standings.seasonYear, seasonYear),
      ),
    )
    .orderBy(asc(schema.standings.groupLabel), asc(schema.standings.rank));

  // Hydrate team snapshots
  const teamIds = [...new Set(rows.map((r) => r.teamId).filter((id): id is number => id != null))];
  const teamsMap = await getTeamsMap(db, teamIds);

  const standings: StandingRow[] = rows.map((r) => ({
    groupLabel: r.groupLabel.replace(/^Group\s+/i, ''),
    teamId: r.teamId,
    rank: r.rank,
    points: r.points,
    played: r.played,
    won: r.won,
    drawn: r.drawn,
    lost: r.lost,
    goalsFor: r.goalsFor,
    goalsAgainst: r.goalsAgainst,
    goalDiff: r.goalDiff,
    form: r.form,
    description: r.description,
    team: r.teamId ? (teamsMap.get(r.teamId) ?? null) : null,
  }));

  return { competitionId, seasonYear, standings };
}

// ── Q4b: Teams in same competition (for team tiles) ──

export interface CompetitionTeamTile {
  id: number;
  slug: string;
  isNational: boolean | null;
  name: Record<string, string>;
  shortName: Record<string, string>;
  logoUrl: string | null;
}

export async function getTeamsInSameCompetition(
  db: NeonHttpDatabase<typeof schema>,
  teamId: number,
): Promise<{ competitionName: Record<string, string> | null; teams: CompetitionTeamTile[] }> {
  // Find the team's primary competition — prefer domestic league over cup/continental
  const standingRow = await db
    .select({
      competitionId: schema.standings.competitionId,
      seasonYear: schema.standings.seasonYear,
    })
    .from(schema.standings)
    .innerJoin(schema.competitions, eq(schema.standings.competitionId, schema.competitions.id))
    .where(eq(schema.standings.teamId, teamId))
    .orderBy(
      sql`CASE WHEN ${schema.competitions.type} = 'League' THEN 0 ELSE 1 END`,
      desc(schema.standings.seasonYear),
    )
    .limit(1);

  if (standingRow.length === 0 || standingRow[0].competitionId == null) {
    return { competitionName: null, teams: [] };
  }

  const { competitionId, seasonYear } = standingRow[0];

  // Get competition name
  const compRow = await db
    .select({ name: schema.competitions.name })
    .from(schema.competitions)
    .where(eq(schema.competitions.id, competitionId))
    .limit(1);
  const competitionName = compRow[0]?.name ?? null;

  // Get all team IDs from standings in this comp/season
  const standingsRows = await db
    .select({ teamId: schema.standings.teamId })
    .from(schema.standings)
    .where(
      and(
        eq(schema.standings.competitionId, competitionId),
        eq(schema.standings.seasonYear, seasonYear),
      ),
    )
    .orderBy(asc(schema.standings.rank));

  // Dedup: a team can hold >1 standings row in the same comp/season (e.g. WC group
  // stage + "Ranking of third-placed teams"). Set preserves first-seen (best rank).
  const teamIds = [
    ...new Set(standingsRows.map((r) => r.teamId).filter((id): id is number => id != null)),
  ];

  if (teamIds.length === 0) return { competitionName, teams: [] };

  // Fetch team details
  const tMap = await getTeamsMap(db, teamIds);

  // Preserve rank order
  const teams: CompetitionTeamTile[] = teamIds
    .map((id) => {
      const t = tMap.get(id);
      if (!t) return null;
      return {
        id: t.id,
        slug: t.slug,
        isNational: t.isNational,
        name: t.name,
        shortName: t.shortName,
        logoUrl: t.logoUrl,
      };
    })
    .filter((t): t is CompetitionTeamTile => t != null);

  return { competitionName, teams };
}

// ── Q5: All standings for team (grouped by competition) ──

export interface TeamCompetitionStandings {
  competitions: CompetitionSnapshot[];
  seasons: number[];
  standingsByCompSeason: Record<string, StandingRow[]>; // key: `${compId}-${season}`
}

export async function getTeamAllStandings(
  db: NeonHttpDatabase<typeof schema>,
  teamId: number,
): Promise<TeamCompetitionStandings> {
  // Find ALL competition/season pairs this team has standings in
  const compSeasons = await db
    .select({
      competitionId: schema.standings.competitionId,
      seasonYear: schema.standings.seasonYear,
    })
    .from(schema.standings)
    .where(eq(schema.standings.teamId, teamId))
    .groupBy(schema.standings.competitionId, schema.standings.seasonYear)
    .orderBy(desc(schema.standings.seasonYear));

  if (compSeasons.length === 0) return { competitions: [], seasons: [], standingsByCompSeason: {} };

  const compIds = [
    ...new Set(compSeasons.map((c) => c.competitionId).filter((id): id is number => id != null)),
  ];
  const seasons = [...new Set(compSeasons.map((c) => c.seasonYear))].sort((a, b) => b - a);
  const compsMap = await getCompetitionsMap(db, compIds);

  const competitions: CompetitionSnapshot[] = compIds
    .map((id) => compsMap.get(id))
    .filter((c): c is CompetitionSnapshot => c != null);

  // Fetch all standings in one query using OR conditions for each pair
  const pairs = compSeasons.filter((c) => c.competitionId != null);
  if (pairs.length === 0) return { competitions, seasons, standingsByCompSeason: {} };

  const allRows = await db
    .select()
    .from(schema.standings)
    .where(
      sql`(${schema.standings.competitionId}, ${schema.standings.seasonYear}) IN (${sql.join(
        pairs.map((p) => sql`(${p.competitionId}, ${p.seasonYear})`),
        sql`, `,
      )})`,
    )
    .orderBy(
      asc(schema.standings.competitionId),
      asc(schema.standings.seasonYear),
      asc(schema.standings.groupLabel),
      asc(schema.standings.rank),
    );

  // Hydrate all teams in one batch
  const allTeamIds = [
    ...new Set(allRows.map((r) => r.teamId).filter((id): id is number => id != null)),
  ];
  const tMap = await getTeamsMap(db, allTeamIds);

  // Group by comp-season key
  const standingsByCompSeason: Record<string, StandingRow[]> = {};
  for (const r of allRows) {
    const key = `${r.competitionId}-${r.seasonYear}`;
    if (!standingsByCompSeason[key]) standingsByCompSeason[key] = [];
    standingsByCompSeason[key].push({
      groupLabel: r.groupLabel.replace(/^Group\s+/i, ''),
      teamId: r.teamId,
      rank: r.rank,
      points: r.points,
      played: r.played,
      won: r.won,
      drawn: r.drawn,
      lost: r.lost,
      goalsFor: r.goalsFor,
      goalsAgainst: r.goalsAgainst,
      goalDiff: r.goalDiff,
      form: r.form,
      description: r.description,
      team: r.teamId ? (tMap.get(r.teamId) ?? null) : null,
    });
  }

  return { competitions, seasons, standingsByCompSeason };
}

// ── Q6: Team season statistics from team_season_stats ──

export interface TeamSeasonStatsEntry {
  competitionId: number;
  seasonYear: number;
  stats: Record<string, unknown>;
}

export interface TeamSeasonStatsResult {
  competitions: CompetitionSnapshot[];
  seasons: number[];
  /** Seasons (≥ 2020/21) available per competition, newest first — scopes the season dropdown. */
  seasonsByComp: Record<number, number[]>;
  statsByCompSeason: Record<string, TeamSeasonStatsEntry>; // key: `${compId}-${season}`
}

export async function getTeamSeasonStats(
  db: NeonHttpDatabase<typeof schema>,
  teamId: number,
): Promise<TeamSeasonStatsResult> {
  const rows = await db
    .select({
      competitionId: schema.teamSeasonStats.competitionId,
      seasonYear: schema.teamSeasonStats.seasonYear,
      stats: schema.teamSeasonStats.stats,
    })
    .from(schema.teamSeasonStats)
    // Floor at the 2020/21 season — older campaigns are not surfaced.
    .where(
      and(eq(schema.teamSeasonStats.teamId, teamId), gte(schema.teamSeasonStats.seasonYear, 2020)),
    )
    .orderBy(desc(schema.teamSeasonStats.seasonYear));

  if (rows.length === 0)
    return { competitions: [], seasons: [], seasonsByComp: {}, statsByCompSeason: {} };

  const compIds = [...new Set(rows.map((r) => r.competitionId))];
  const seasons = [...new Set(rows.map((r) => r.seasonYear))].sort((a, b) => b - a);
  const compsMap = await getCompetitionsMap(db, compIds);

  const competitions = compIds
    .map((id) => compsMap.get(id))
    .filter((c): c is CompetitionSnapshot => c != null);

  // Seasons available per competition (newest first) — the season dropdown is scoped to the
  // selected competition so a comp/season combo without stats can't be picked.
  const seasonsByComp: Record<number, number[]> = {};
  const statsByCompSeason: Record<string, TeamSeasonStatsEntry> = {};
  for (const row of rows) {
    const key = `${row.competitionId}-${row.seasonYear}`;
    statsByCompSeason[key] = {
      competitionId: row.competitionId,
      seasonYear: row.seasonYear,
      stats: row.stats as Record<string, unknown>,
    };
    (seasonsByComp[row.competitionId] ??= []).push(row.seasonYear);
  }
  for (const id of Object.keys(seasonsByComp)) {
    const n = Number(id);
    seasonsByComp[n] = [...new Set(seasonsByComp[n])].sort((a, b) => b - a);
  }

  return { competitions, seasons, seasonsByComp, statsByCompSeason };
}

// ── Q8: Team's primary competition (for breadcrumb) ──

export interface TeamPrimaryCompetition {
  id: number;
  name: Record<string, string>;
  slug: string;
  countryCode: string | null;
}

export async function getTeamPrimaryCompetition(
  db: NeonHttpDatabase<typeof schema>,
  teamId: number,
): Promise<TeamPrimaryCompetition | null> {
  // Find the league (not cup) where this team has the most fixtures
  const rows = await db.execute(
    sql`SELECT c.id, c.name, c.slug, c.country_code,
               COUNT(*) AS fixture_count
        FROM fixtures f
        JOIN competitions c ON c.id = f.competition_id
        WHERE (f.home_team_id = ${teamId} OR f.away_team_id = ${teamId})
          AND c.type = 'League'
        GROUP BY c.id, c.name, c.slug, c.country_code
        ORDER BY fixture_count DESC
        LIMIT 1`,
  );

  if (rows.rows.length === 0) return null;

  const r = rows.rows[0] as {
    id: string;
    name: Record<string, string>;
    slug: string;
    country_code: string | null;
  };

  return {
    id: Number(r.id),
    name: r.name,
    slug: r.slug,
    countryCode: r.country_code,
  };
}

// ── Q9: All competitions this team participates in (for left rail nav) ──

export interface TeamCompetitionEntry {
  id: number;
  name: Record<string, string>;
  slug: string;
  type: string;
  countryCode: string | null;
  logoUrl: string | null;
  fixtureCount: number;
}

export async function getTeamCompetitions(
  db: NeonHttpDatabase<typeof schema>,
  teamId: number,
): Promise<TeamCompetitionEntry[]> {
  const rows = await db.execute(
    sql`SELECT c.id, c.name, c.slug, c.type, c.country_code, c.logo_url,
               COUNT(*) AS fixture_count
        FROM fixtures f
        JOIN competitions c ON c.id = f.competition_id
        WHERE (f.home_team_id = ${teamId} OR f.away_team_id = ${teamId})
        GROUP BY c.id, c.name, c.slug, c.type, c.country_code, c.logo_url
        ORDER BY fixture_count DESC`,
  );

  return rows.rows.map((r: Record<string, unknown>) => ({
    id: Number(r.id),
    name: r.name as Record<string, string>,
    slug: r.slug as string,
    type: r.type as string,
    countryCode: r.country_code as string | null,
    logoUrl: r.logo_url as string | null,
    fixtureCount: Number(r.fixture_count),
  }));
}

// ── Last N form results (W/D/L) ──

const TERMINAL_STATUSES = ['FT', 'AET', 'PEN'];

export type FormResult = 'W' | 'D' | 'L';

export async function getTeamFormResults(
  db: NeonHttpDatabase<typeof schema>,
  teamId: number,
  n = 5,
): Promise<FormResult[]> {
  const rows = await db
    .select({
      homeTeamId: schema.fixtures.homeTeamId,
      awayTeamId: schema.fixtures.awayTeamId,
      homeScore: schema.fixtures.homeScore,
      awayScore: schema.fixtures.awayScore,
      kickoffAt: schema.fixtures.kickoffAt,
    })
    .from(schema.fixtures)
    .where(
      and(
        or(eq(schema.fixtures.homeTeamId, teamId), eq(schema.fixtures.awayTeamId, teamId)),
        inArray(schema.fixtures.statusCode, TERMINAL_STATUSES),
        sql`${schema.fixtures.homeScore} IS NOT NULL`,
        sql`${schema.fixtures.awayScore} IS NOT NULL`,
      ),
    )
    .orderBy(desc(schema.fixtures.kickoffAt))
    .limit(n);

  // Return oldest-first for display
  return rows.reverse().map((r) => {
    const isHome = r.homeTeamId === teamId;
    const teamGoals = isHome ? r.homeScore! : r.awayScore!;
    const oppGoals = isHome ? r.awayScore! : r.homeScore!;
    if (teamGoals > oppGoals) return 'W';
    if (teamGoals < oppGoals) return 'L';
    return 'D';
  });
}
