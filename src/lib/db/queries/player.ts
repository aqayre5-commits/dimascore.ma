import { cache } from 'react';
import { eq, and, or, asc, desc, gt, inArray, lte, min, sql } from 'drizzle-orm';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from '../schema';
import type { FixtureWithTeams } from '../queries';
import { getTeamsMap, hydrateFixtures, type TeamSnapshot } from '../queries-hydrate';
import { parseTrailingId } from '@/lib/seo/entity-slug';
import { usableLogoUrl } from '@/lib/logos/status';
import { resolveCompetitionLogo } from '@/lib/constants/competition-logos';

// ── Types ──

export interface PlayerDetail {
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
  birthPlace: string | null;
  nationalityCode: string | null;
  birthCountryCode: string | null;
  height: string | null;
  weight: string | null;
  injured: boolean | null;
  currentTeam: TeamSnapshot | null;
  currentClub: TeamSnapshot | null;
}

export interface PlayerSeasonStat {
  teamId: number;
  competitionId: number;
  seasonYear: number;
  stats: Record<string, unknown>;
  teamName: Record<string, string>;
  competitionName: Record<string, string>;
  teamSlug: string | null;
  teamIsNational: boolean;
  teamCountryCode: string | null;
  teamLogoUrl: string | null;
  competitionLogoUrl: string | null;
  seasonStartDate: string | null;
  seasonEndDate: string | null;
  metrics: PlayerSeasonMetrics;
}

export interface PlayerSeasonMetrics {
  appearances: number | null;
  starts: number | null;
  minutes: number | null;
  goals: number | null;
  assists: number | null;
  rating: number | null;
  yellowCards: number | null;
  redCards: number | null;
  shots: number | null;
  shotsOnTarget: number | null;
  passesTotal: number | null;
  keyPasses: number | null;
  tackles: number | null;
  interceptions: number | null;
  conceded: number | null;
  saves: number | null;
}

export interface PlayerRecentMatch {
  fixture: FixtureWithTeams;
  competitionId: number | null;
  competitionName: Record<string, string> | null;
  seasonYear: number;
  teamId: number;
  minutes: number | null;
  rating: number | null;
  position: string | null;
  goals: number | null;
  assists: number | null;
}

export interface PlayerTransfer {
  id: number;
  date: string | null;
  type: string | null;
  fee: string | null;
  fromTeam: {
    id: number;
    name: Record<string, string>;
    code: string | null;
    logoUrl: string | null;
  } | null;
  toTeam: {
    id: number;
    name: Record<string, string>;
    code: string | null;
    logoUrl: string | null;
  } | null;
}

// ── Q1: Player by slug ──

// Cached per-request so generateMetadata and the page body share one DB query.
export const getPlayerBySlug = cache(getPlayerBySlugImpl);
async function getPlayerBySlugImpl(
  db: NeonHttpDatabase<typeof schema>,
  slug: string,
): Promise<PlayerDetail | null> {
  // Resolve by the stable trailing ID (self-heals a stale/renamed name-part; the page 301s to the
  // canonical slug). Fall back to an exact slug match for any legacy id-less slug.
  const trailingId = parseTrailingId(slug);
  const rows = await db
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
      birthPlace: schema.players.birthPlace,
      nationalityCode: schema.players.nationalityCode,
      birthCountryCode: schema.players.birthCountryCode,
      height: schema.players.height,
      weight: schema.players.weight,
      injured: schema.players.injured,
      currentTeamId: schema.players.currentTeamId,
    })
    .from(schema.players)
    .where(trailingId != null ? eq(schema.players.id, trailingId) : eq(schema.players.slug, slug))
    .limit(1);

  if (rows.length === 0) return null;
  const player = rows[0];

  const teams = await getTeamsMap(db, player.currentTeamId != null ? [player.currentTeamId] : []);
  const currentTeam =
    player.currentTeamId != null ? (teams.get(player.currentTeamId) ?? null) : null;
  const currentClub =
    currentTeam?.isNational === false ? currentTeam : await getPlayerClubFromSquad(db, player.id);

  return {
    id: player.id,
    slug: player.slug,
    name: player.name,
    firstname: player.firstname,
    lastname: player.lastname,
    position: player.position,
    shirtNumber: player.shirtNumber,
    photoUrl: usableLogoUrl(player.photoUrl, player.photoStatus ?? null),
    photoStatus: player.photoStatus ?? null,
    birthDate: player.birthDate,
    birthPlace: player.birthPlace,
    nationalityCode: player.nationalityCode,
    birthCountryCode: player.birthCountryCode,
    height: player.height,
    weight: player.weight,
    injured: player.injured,
    currentTeam,
    currentClub,
  };
}

async function getPlayerClubFromSquad(
  db: NeonHttpDatabase<typeof schema>,
  playerId: number,
): Promise<TeamSnapshot | null> {
  const { squadMembers, teams, fixtures, fixturePlayerStats } = schema;
  const clubs = await db
    .select({ id: squadMembers.teamId })
    .from(squadMembers)
    .innerJoin(teams, eq(squadMembers.teamId, teams.id))
    .where(and(eq(squadMembers.playerId, playerId), eq(teams.isNational, false)));
  if (clubs.length === 0) return null;

  let clubId = clubs[0].id;
  // A national-team sync may write the raw profile association. With more than
  // one saved club squad, use the most recent recorded club appearance.
  if (clubs.length > 1) {
    const [lastAppearance] = await db
      .select({ teamId: fixturePlayerStats.teamId })
      .from(fixturePlayerStats)
      .innerJoin(fixtures, eq(fixturePlayerStats.fixtureId, fixtures.id))
      .where(
        and(
          eq(fixturePlayerStats.playerId, playerId),
          inArray(
            fixturePlayerStats.teamId,
            clubs.map((club) => club.id),
          ),
          inArray(fixtures.statusCode, ['FT', 'AET', 'PEN']),
          gt(fixturePlayerStats.minutesPlayed, 0),
        ),
      )
      .orderBy(desc(fixtures.kickoffAt), desc(fixtures.id))
      .limit(1);
    if (!lastAppearance) return null;
    clubId = lastAppearance.teamId;
  }

  return (await getTeamsMap(db, [clubId])).get(clubId) ?? null;
}

// ── Q2: Player's team fixtures ──

export async function getPlayerTeamFixtures(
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

function statNumber(value: unknown): number | null {
  if (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim())) {
    value = Number(value);
  }
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function statRating(value: unknown): number | null {
  const rating = statNumber(value);
  return rating !== null && rating > 0 && rating <= 10 ? rating : null;
}

export async function getPlayerRecentMatches(
  db: NeonHttpDatabase<typeof schema>,
  playerId: number,
  limit = 20,
): Promise<PlayerRecentMatch[]> {
  const { fixturePlayerStats, fixtures, competitions } = schema;
  const rows = await db
    .select({
      fixture: fixtures,
      competitionName: competitions.name,
      teamId: fixturePlayerStats.teamId,
      minutes: fixturePlayerStats.minutesPlayed,
      rating: fixturePlayerStats.rating,
      position: fixturePlayerStats.position,
      stats: fixturePlayerStats.stats,
    })
    .from(fixturePlayerStats)
    .innerJoin(fixtures, eq(fixturePlayerStats.fixtureId, fixtures.id))
    .leftJoin(competitions, eq(fixtures.competitionId, competitions.id))
    .where(
      and(
        eq(fixturePlayerStats.playerId, playerId),
        inArray(fixtures.statusCode, ['FT', 'AET', 'PEN']),
        or(
          eq(fixturePlayerStats.teamId, fixtures.homeTeamId),
          eq(fixturePlayerStats.teamId, fixtures.awayTeamId),
        ),
        or(
          gt(fixturePlayerStats.minutesPlayed, 0),
          and(gt(fixturePlayerStats.rating, '0'), lte(fixturePlayerStats.rating, '10')),
        ),
      ),
    )
    .orderBy(desc(fixtures.kickoffAt), desc(fixtures.id))
    .limit(limit);
  const hydrated = await hydrateFixtures(
    db,
    rows.map((row) => row.fixture),
  );

  return rows.map((row, index) => {
    const stats = row.stats as { goals?: { total?: unknown; assists?: unknown } } | null;
    return {
      fixture: hydrated[index],
      competitionId: row.fixture.competitionId,
      competitionName: row.competitionName,
      seasonYear: row.fixture.seasonYear,
      teamId: row.teamId,
      minutes: row.minutes,
      rating: statRating(row.rating),
      position: row.position,
      goals: statNumber(stats?.goals?.total),
      assists: statNumber(stats?.goals?.assists),
    };
  });
}

// ── Q3: Player season stats ──

export async function getPlayerSeasonStats(
  db: NeonHttpDatabase<typeof schema>,
  playerId: number,
): Promise<PlayerSeasonStat[]> {
  const { playerSeasonStats, competitions, seasons } = schema;
  const rows = await db
    .select({
      teamId: playerSeasonStats.teamId,
      competitionId: playerSeasonStats.competitionId,
      seasonYear: playerSeasonStats.seasonYear,
      stats: playerSeasonStats.stats,
      competitionName: competitions.name,
      competitionLogoUrl: competitions.logoUrl,
      competitionLogoStatus: competitions.logoStatus,
      seasonStartDate: seasons.startDate,
      seasonEndDate: seasons.endDate,
    })
    .from(playerSeasonStats)
    .innerJoin(competitions, eq(playerSeasonStats.competitionId, competitions.id))
    .leftJoin(
      seasons,
      and(
        eq(playerSeasonStats.competitionId, seasons.competitionId),
        eq(playerSeasonStats.seasonYear, seasons.year),
      ),
    )
    .where(eq(playerSeasonStats.playerId, playerId))
    .orderBy(
      desc(playerSeasonStats.seasonYear),
      playerSeasonStats.competitionId,
      playerSeasonStats.teamId,
    );
  const teams = await getTeamsMap(db, [...new Set(rows.map((row) => row.teamId))]);

  return rows.map((row) => {
    const stats = row.stats as Record<string, unknown>;
    const team = teams.get(row.teamId);
    return {
      teamId: row.teamId,
      competitionId: row.competitionId,
      seasonYear: row.seasonYear,
      stats,
      teamName: team?.name ?? {},
      competitionName: row.competitionName,
      teamSlug: team?.slug ?? null,
      teamIsNational: team?.isNational === true,
      teamCountryCode: team?.countryCode ?? null,
      teamLogoUrl: team?.logoUrl ?? null,
      competitionLogoUrl: resolveCompetitionLogo(
        row.competitionId,
        row.competitionLogoUrl,
        row.competitionLogoStatus,
        row.seasonYear,
      ),
      seasonStartDate: row.seasonStartDate,
      seasonEndDate: row.seasonEndDate,
      metrics: {
        appearances: statNumber(stats.appearances),
        starts: statNumber(stats.lineups),
        minutes: statNumber(stats.minutes),
        goals: statNumber(stats.goals),
        assists: statNumber(stats.assists),
        rating: statRating(stats.rating),
        yellowCards: statNumber(stats.yellowCards),
        redCards: statNumber(stats.redCards),
        shots: statNumber(stats.shotsTotal),
        shotsOnTarget: statNumber(stats.shotsOn),
        passesTotal: statNumber(stats.passesTotal),
        keyPasses: statNumber(stats.passesKey),
        tackles: statNumber(stats.tacklesTotal),
        interceptions: statNumber(stats.interceptions),
        conceded: statNumber(stats.conceded),
        saves: statNumber(stats.saves),
      },
    };
  });
}

// ── Q4: Player transfers ──

export async function getPlayerTransfers(
  db: NeonHttpDatabase<typeof schema>,
  playerId: number,
): Promise<PlayerTransfer[]> {
  const { id, date, type, fee, fromTeamId, toTeamId } = schema.transfers;
  const rows = await db
    .select({ id: min(id).mapWith(id), date, type, fee, fromTeamId, toTeamId })
    .from(schema.transfers)
    .where(eq(schema.transfers.playerId, playerId))
    .groupBy(date, type, fee, fromTeamId, toTeamId)
    .orderBy(desc(date), asc(min(id)));

  if (rows.length === 0) return [];

  const teamIds = new Set<number>();
  for (const r of rows) {
    if (r.fromTeamId != null) teamIds.add(r.fromTeamId);
    if (r.toTeamId != null) teamIds.add(r.toTeamId);
  }

  const teamMap = await getTeamsMap(db, [...teamIds]);

  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    type: r.type,
    fee: r.fee,
    fromTeam: r.fromTeamId ? (teamMap.get(r.fromTeamId) ?? null) : null,
    toTeam: r.toTeamId ? (teamMap.get(r.toTeamId) ?? null) : null,
  }));
}

// ── Q5: Player trophies ──

export interface PlayerTrophy {
  id: number;
  league: string;
  country: string | null;
  season: string | null;
  place: string | null;
}

export async function getPlayerTrophies(
  db: NeonHttpDatabase<typeof schema>,
  playerId: number,
): Promise<PlayerTrophy[]> {
  const { id, league, country, season, place } = schema.playerTrophies;
  return db
    .select({ id: min(id).mapWith(id), league, country, season, place })
    .from(schema.playerTrophies)
    .where(eq(schema.playerTrophies.playerId, playerId))
    .groupBy(league, country, season, place)
    .orderBy(desc(season), asc(min(id)));
}

// ── Last N ratings for sparkline ──

export async function getPlayerLastRatings(
  db: NeonHttpDatabase<typeof schema>,
  playerId: number,
  n = 5,
): Promise<number[]> {
  const rows = await db
    .select({
      rating: schema.fixturePlayerStats.rating,
      kickoffAt: schema.fixtures.kickoffAt,
    })
    .from(schema.fixturePlayerStats)
    .innerJoin(schema.fixtures, eq(schema.fixturePlayerStats.fixtureId, schema.fixtures.id))
    .where(
      and(
        eq(schema.fixturePlayerStats.playerId, playerId),
        sql`${schema.fixturePlayerStats.rating} IS NOT NULL`,
      ),
    )
    .orderBy(desc(schema.fixtures.kickoffAt))
    .limit(n);

  // Return oldest-first for chart rendering
  return rows.reverse().map((r) => Number(r.rating));
}
