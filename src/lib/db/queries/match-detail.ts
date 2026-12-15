import { cache } from 'react';
import { eq, and, asc, inArray, lt } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from '../schema';
import { applyFixtureScoreCorrection } from '../fixture-score-corrections';
import { getTeamsMap, type TeamSnapshot } from '../queries-hydrate';
import { resolveCompetitionLogo } from '@/lib/constants/competition-logos';
import { resolveGroupLabel } from './right-rail';
import type { ResolvedKitPalette } from '@/lib/match/kit-colours';
import { applyStoredSeasonFallback } from '@/lib/match/season-kits';
import { loadFixtureKitContext } from '@/lib/match/season-kit-db';
import { usableLogoUrl } from '@/lib/logos/status';
import { coercePlayerId, mergeEventPerson, type EventPerson } from '@/lib/match/player-identity';

// ── Match detail ──

export interface MatchDetail {
  id: number;
  kickoffAt: Date;
  statusCode: string;
  minute: number | null;
  extraMinute: number | null;
  round: string | null;
  roundNumber: number | null;
  /** Resolved real group ("Group C") for group-stage fixtures; null otherwise. Prefer over `round`. */
  groupLabel: string | null;
  referee: string | null;
  homeScore: number | null;
  awayScore: number | null;
  homeScoreHt: number | null;
  awayScoreHt: number | null;
  homeScoreFt: number | null;
  awayScoreFt: number | null;
  homeScoreEt: number | null;
  awayScoreEt: number | null;
  homeScorePen: number | null;
  awayScorePen: number | null;
  homeTeam: TeamSnapshot | null;
  awayTeam: TeamSnapshot | null;
  competition: {
    id: number;
    slug: string;
    name: Record<string, string>;
    countryCode: string | null;
    type: string;
    logoUrl: string | null;
    logoStatus?: import('@/lib/logos/status').LogoStatus | null;
  };
  venue: {
    id: number;
    name: string | null;
    city: string | null;
    capacity: number | null;
    imageUrl: string | null;
  } | null;
  seasonYear: number;
  liveRevision: number;
  scoreRevision: number;
  eventsRevision: number;
}

export const getMatchDetail = cache(async function getMatchDetail(
  db: NeonHttpDatabase<typeof schema>,
  fixtureId: number,
): Promise<MatchDetail | null> {
  // Single query: fixture + competition + venue (LEFT JOIN)
  const rows = await db
    .select({
      id: schema.fixtures.id,
      kickoffAt: schema.fixtures.kickoffAt,
      statusCode: schema.fixtures.statusCode,
      minute: schema.fixtures.minute,
      extraMinute: schema.fixtures.extraMinute,
      round: schema.fixtures.round,
      roundNumber: schema.fixtures.roundNumber,
      referee: schema.fixtures.referee,
      homeTeamId: schema.fixtures.homeTeamId,
      awayTeamId: schema.fixtures.awayTeamId,
      homeScore: schema.fixtures.homeScore,
      awayScore: schema.fixtures.awayScore,
      homeScoreHt: schema.fixtures.homeScoreHt,
      awayScoreHt: schema.fixtures.awayScoreHt,
      homeScoreFt: schema.fixtures.homeScoreFt,
      awayScoreFt: schema.fixtures.awayScoreFt,
      homeScoreEt: schema.fixtures.homeScoreEt,
      awayScoreEt: schema.fixtures.awayScoreEt,
      homeScorePen: schema.fixtures.homeScorePen,
      awayScorePen: schema.fixtures.awayScorePen,
      seasonYear: schema.fixtures.seasonYear,
      liveRevision: schema.fixtures.liveRevision,
      scoreRevision: schema.fixtures.scoreRevision,
      eventsRevision: schema.fixtures.eventsRevision,
      competitionId: schema.competitions.id,
      compSlug: schema.competitions.slug,
      compName: schema.competitions.name,
      compCountryCode: schema.competitions.countryCode,
      compType: schema.competitions.type,
      compLogoUrl: schema.competitions.logoUrl,
      compLogoStatus: schema.competitions.logoStatus,
      venueId: schema.venues.id,
      venueName: schema.venues.name,
      venueCity: schema.venues.city,
      venueCapacity: schema.venues.capacity,
      venueImageUrl: schema.venues.imageUrl,
    })
    .from(schema.fixtures)
    .innerJoin(schema.competitions, eq(schema.fixtures.competitionId, schema.competitions.id))
    .leftJoin(schema.venues, eq(schema.fixtures.venueId, schema.venues.id))
    .where(eq(schema.fixtures.id, fixtureId))
    .limit(1);

  if (rows.length === 0) return null;

  const row = applyFixtureScoreCorrection(rows[0]);

  // Hydrate teams
  const teamIds: number[] = [];
  if (row.homeTeamId != null) teamIds.push(row.homeTeamId);
  if (row.awayTeamId != null) teamIds.push(row.awayTeamId);

  // Reuse the shared hydrator (own ?? parent-club logo resolution included — Phase 16 · Task G).
  const teamsMap = await getTeamsMap(db, teamIds);

  // Fixtures carry no group; resolve the real group ("Group C") from standings for group-stage rounds.
  let groupLabel: string | null = null;
  if (row.round && /group/i.test(row.round)) {
    groupLabel = await resolveGroupLabel(
      db,
      row.competitionId,
      row.seasonYear,
      row.homeTeamId,
      row.awayTeamId,
    );
  }

  const venue: MatchDetail['venue'] = row.venueId
    ? {
        id: row.venueId,
        name: row.venueName,
        city: row.venueCity,
        capacity: row.venueCapacity,
        imageUrl: row.venueImageUrl,
      }
    : null;

  return {
    id: row.id,
    kickoffAt: row.kickoffAt,
    statusCode: row.statusCode,
    minute: row.minute,
    extraMinute: row.extraMinute,
    round: row.round,
    roundNumber: row.roundNumber,
    groupLabel,
    referee: row.referee,
    homeScore: row.homeScore,
    awayScore: row.awayScore,
    homeScoreHt: row.homeScoreHt,
    awayScoreHt: row.awayScoreHt,
    homeScoreFt: row.homeScoreFt,
    awayScoreFt: row.awayScoreFt,
    homeScoreEt: row.homeScoreEt,
    awayScoreEt: row.awayScoreEt,
    homeScorePen: row.homeScorePen,
    awayScorePen: row.awayScorePen,
    homeTeam: row.homeTeamId ? (teamsMap.get(row.homeTeamId) ?? null) : null,
    awayTeam: row.awayTeamId ? (teamsMap.get(row.awayTeamId) ?? null) : null,
    competition: {
      id: row.competitionId,
      slug: row.compSlug,
      name: row.compName,
      countryCode: row.compCountryCode,
      type: row.compType,
      logoUrl: resolveCompetitionLogo(
        row.competitionId,
        row.compLogoUrl,
        row.compLogoStatus,
        row.seasonYear,
      ),
      logoStatus: row.compLogoStatus ?? null,
    },
    venue,
    seasonYear: row.seasonYear,
    liveRevision: row.liveRevision,
    scoreRevision: row.scoreRevision,
    eventsRevision: row.eventsRevision,
  };
});

// ── Match events ──

export interface MatchEvent {
  id: number;
  minute: number;
  extraMinute: number | null;
  type: string;
  detail: string | null;
  comments: string | null;
  teamId: number | null;
  player: EventPerson | null;
  assist: EventPerson | null;
}

export async function getMatchEvents(
  db: NeonHttpDatabase<typeof schema>,
  fixtureId: number,
  expectedScoreRevision?: number,
): Promise<MatchEvent[]> {
  // Use raw SQL for the double-join on players (Drizzle doesn't alias well for self-joins)
  const rows = await db.execute(sql`
    SELECT
      e.id,
      e.minute,
      e.extra_minute AS "extraMinute",
      e.type,
      e.detail,
      e.comments,
      e.team_id AS "teamId",
      e.player_id AS "playerId",
      p.name AS "playerName",
      p.slug AS "playerSlug",
      e.player_name AS "playerNameRaw",
      e.assist_player_id AS "assistPlayerId",
      a.name AS "assistName",
      a.slug AS "assistSlug",
      e.assist_name AS "assistNameRaw"
    FROM fixture_events e
    INNER JOIN fixtures f ON f.id = e.fixture_id
    LEFT JOIN players p ON p.id = e.player_id
    LEFT JOIN players a ON a.id = e.assist_player_id
    WHERE e.fixture_id = ${fixtureId}
      AND (e.type <> 'Goal' OR (
        f.events_revision = f.score_revision
        ${expectedScoreRevision === undefined ? sql`` : sql`AND f.score_revision = ${expectedScoreRevision}`}
      ))
    ORDER BY e.minute ASC, e.extra_minute ASC NULLS FIRST, e.id ASC
  `);

  return (rows.rows as RawEventRow[]).map((r) => ({
    id: Number(r.id),
    minute: r.minute,
    extraMinute: r.extraMinute,
    type: r.type,
    detail: r.detail,
    comments: r.comments,
    teamId: r.teamId != null ? Number(r.teamId) : null,
    // A null id still keeps a provider name when ingestion stored one. A joined
    // players-table name wins when the id resolved.
    player: mergeEventPerson(
      r.playerId != null ? Number(r.playerId) : null,
      r.playerName,
      r.playerNameRaw,
      r.playerSlug,
    ),
    assist: mergeEventPerson(
      r.assistPlayerId != null ? Number(r.assistPlayerId) : null,
      r.assistName,
      r.assistNameRaw,
      r.assistSlug,
    ),
  }));
}

type RawEventRow = {
  id: number;
  minute: number;
  extraMinute: number | null;
  type: string;
  detail: string | null;
  comments: string | null;
  teamId: number | null;
  playerId: number | null;
  playerName: unknown;
  playerSlug: string | null;
  playerNameRaw: string | null;
  assistPlayerId: number | null;
  assistName: unknown;
  assistSlug: string | null;
  assistNameRaw: string | null;
};

// ── Match lineups ──

export interface LineupPlayer {
  id: number;
  slug?: string;
  name: string;
  number: number;
  pos: string | null;
  grid: string | null;
  photoUrl: string | null;
  birthDate: string | null;
}

export interface StoredLineupKits {
  player: ResolvedKitPalette;
  goalkeeper: ResolvedKitPalette;
}

export interface MatchLineup {
  teamId: number;
  formation: string | null;
  coach: { id: number; name: string } | null;
  starters: LineupPlayer[];
  substitutes: Omit<LineupPlayer, 'grid'>[];
  colors?: StoredLineupKits | null;
}

export async function getMatchLineups(
  db: NeonHttpDatabase<typeof schema>,
  fixtureId: number,
): Promise<MatchLineup[]> {
  const rows = await db
    .select({
      teamId: schema.fixtureLineups.teamId,
      formation: schema.fixtureLineups.formation,
      coachId: schema.fixtureLineups.coachId,
      starters: schema.fixtureLineups.starters,
      substitutes: schema.fixtureLineups.substitutes,
      colors: schema.fixtureLineups.colors,
      coachName: schema.coaches.name,
    })
    .from(schema.fixtureLineups)
    .leftJoin(schema.coaches, eq(schema.fixtureLineups.coachId, schema.coaches.id))
    .where(eq(schema.fixtureLineups.fixtureId, fixtureId));

  // Only provider IDs can resolve a stored player profile.
  type RawPlayer = {
    id: number;
    name: string;
    number: number;
    pos: string | null;
    grid?: string | null;
  };
  const allPlayerIds = new Set<number>();
  const parsed = rows.map((r) => {
    const rawStarters = (r.starters as Array<RawPlayer | { player: RawPlayer }>).map((s) =>
      'player' in s ? s.player : s,
    );
    const rawSubs = (r.substitutes as Array<RawPlayer | { player: RawPlayer }>).map((s) =>
      'player' in s ? s.player : s,
    );
    for (const p of [...rawStarters, ...rawSubs]) {
      const id = coercePlayerId(p.id);
      if (id != null && Number.isSafeInteger(id) && id > 0) allPlayerIds.add(id);
    }
    return {
      teamId: r.teamId,
      formation: r.formation,
      coachId: r.coachId,
      coachName: r.coachName,
      colors: r.colors,
      rawStarters,
      rawSubs,
    };
  });

  // Reuse the photo and birth date lookup for the canonical player slug.
  const hydrateMap = new Map<
    number,
    {
      slug: string;
      photoUrl: string | null;
      photoStatus?: import('@/lib/logos/status').LogoStatus | null;
      birthDate: string | null;
    }
  >();
  if (allPlayerIds.size > 0) {
    const playerRows = await db
      .select({
        id: schema.players.id,
        slug: schema.players.slug,
        photoUrl: schema.players.photoUrl,
        photoStatus: schema.players.photoStatus,
        birthDate: schema.players.birthDate,
      })
      .from(schema.players)
      .where(inArray(schema.players.id, [...allPlayerIds]));
    for (const pr of playerRows)
      hydrateMap.set(pr.id, {
        slug: pr.slug,
        photoUrl: pr.photoUrl,
        photoStatus: pr.photoStatus,
        birthDate: pr.birthDate,
      });
  }

  const kitCtx = await loadFixtureKitContext(db, fixtureId);
  function lineupPlayer(raw: RawPlayer): Omit<LineupPlayer, 'grid'> {
    const id = coercePlayerId(raw.id);
    const profile = id == null ? undefined : hydrateMap.get(id);
    return {
      id: raw.id,
      name: raw.name,
      number: raw.number,
      pos: raw.pos,
      ...(profile?.slug ? { slug: profile.slug } : {}),
      photoUrl: usableLogoUrl(profile?.photoUrl ?? null, profile?.photoStatus ?? null),
      birthDate: profile?.birthDate ?? null,
    };
  }

  return parsed.map((r) => ({
    teamId: r.teamId,
    formation: r.formation,
    coach: r.coachId != null && r.coachName != null ? { id: r.coachId, name: r.coachName } : null,
    colors: kitCtx
      ? applyStoredSeasonFallback(kitCtx, r.teamId, r.colors ?? null)
      : (r.colors ?? null),
    starters: r.rawStarters.map((s) => ({
      ...lineupPlayer(s),
      grid: s.grid ?? null,
    })),
    substitutes: r.rawSubs.map(lineupPlayer),
  }));
}

// ── Match statistics ──

export interface StatEntry {
  type: string;
  value: number | string | null;
}

export interface MatchTeamStats {
  teamId: number;
  stats: StatEntry[];
}

export async function getMatchStatistics(
  db: NeonHttpDatabase<typeof schema>,
  fixtureId: number,
): Promise<MatchTeamStats[]> {
  const rows = await db
    .select({
      teamId: schema.fixtureStatistics.teamId,
      stats: schema.fixtureStatistics.stats,
    })
    .from(schema.fixtureStatistics)
    .where(eq(schema.fixtureStatistics.fixtureId, fixtureId));

  return rows.map((r) => {
    const raw = r.stats;
    // Handle both object { "Fouls": 9, ... } and array [{ type, value }] formats
    const stats: StatEntry[] = Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object'
        ? Object.entries(raw as Record<string, unknown>).map(([type, value]) => ({
            type,
            value: value as number | string | null,
          }))
        : [];
    return { teamId: r.teamId, stats };
  });
}

// ── Match player stats ──

export interface MatchPlayerStat {
  playerId: number;
  teamId: number;
  playerName: Record<string, string>;
  playerPhoto: string | null;
  position: string | null;
  minutesPlayed: number | null;
  rating: string | null;
  captain: boolean | null;
  substitute: boolean | null;
  stats: Record<string, unknown>;
}

export async function getMatchPlayerStats(
  db: NeonHttpDatabase<typeof schema>,
  fixtureId: number,
): Promise<MatchPlayerStat[]> {
  const rows = await db
    .select({
      playerId: schema.fixturePlayerStats.playerId,
      teamId: schema.fixturePlayerStats.teamId,
      position: schema.fixturePlayerStats.position,
      minutesPlayed: schema.fixturePlayerStats.minutesPlayed,
      rating: schema.fixturePlayerStats.rating,
      captain: schema.fixturePlayerStats.captain,
      substitute: schema.fixturePlayerStats.substitute,
      stats: schema.fixturePlayerStats.stats,
      playerName: schema.players.name,
      playerPhoto: schema.players.photoUrl,
      playerPhotoStatus: schema.players.photoStatus,
    })
    .from(schema.fixturePlayerStats)
    .innerJoin(schema.players, eq(schema.fixturePlayerStats.playerId, schema.players.id))
    .where(eq(schema.fixturePlayerStats.fixtureId, fixtureId))
    .orderBy(
      asc(schema.fixturePlayerStats.teamId),
      asc(schema.fixturePlayerStats.substitute),
      asc(schema.fixturePlayerStats.position),
    );

  return rows.map((r) => ({
    playerId: r.playerId,
    teamId: r.teamId,
    playerName: r.playerName,
    playerPhoto: usableLogoUrl(r.playerPhoto, r.playerPhotoStatus ?? null),
    position: r.position,
    minutesPlayed: r.minutesPlayed,
    rating: r.rating,
    captain: r.captain,
    substitute: r.substitute,
    stats: r.stats as Record<string, unknown>,
  }));
}

// ── Head to head ──

export interface H2HFixture {
  id: number;
  kickoffAt: Date;
  statusCode: string;
  homeTeamId: number | null;
  awayTeamId: number | null;
  homeScore: number | null;
  awayScore: number | null;
  competitionId: number | null;
  competitionName: Record<string, string>;
  competitionSlug: string;
}

export async function getHeadToHead(
  db: NeonHttpDatabase<typeof schema>,
  teamAId: number,
  teamBId: number,
  excludeFixtureId: number,
  beforeKickoffAt?: Date,
): Promise<H2HFixture[]> {
  const rows = await db
    .select({
      id: schema.fixtures.id,
      kickoffAt: schema.fixtures.kickoffAt,
      statusCode: schema.fixtures.statusCode,
      homeTeamId: schema.fixtures.homeTeamId,
      awayTeamId: schema.fixtures.awayTeamId,
      homeScore: schema.fixtures.homeScore,
      awayScore: schema.fixtures.awayScore,
      compId: schema.competitions.id,
      compName: schema.competitions.name,
      compSlug: schema.competitions.slug,
    })
    .from(schema.fixtures)
    .innerJoin(schema.competitions, eq(schema.fixtures.competitionId, schema.competitions.id))
    .where(
      and(
        sql`${schema.fixtures.id} != ${excludeFixtureId}`,
        beforeKickoffAt ? lt(schema.fixtures.kickoffAt, beforeKickoffAt) : undefined,
        inArray(schema.fixtures.statusCode, ['FT', 'AET', 'PEN']),
        sql`(
          (${schema.fixtures.homeTeamId} = ${teamAId} AND ${schema.fixtures.awayTeamId} = ${teamBId})
          OR
          (${schema.fixtures.homeTeamId} = ${teamBId} AND ${schema.fixtures.awayTeamId} = ${teamAId})
        )`,
      ),
    )
    .orderBy(sql`${schema.fixtures.kickoffAt} DESC`)
    .limit(10);

  return rows.map((r) => ({
    id: r.id,
    kickoffAt: r.kickoffAt,
    statusCode: r.statusCode,
    homeTeamId: r.homeTeamId,
    awayTeamId: r.awayTeamId,
    homeScore: r.homeScore,
    awayScore: r.awayScore,
    competitionId: r.compId,
    competitionName: r.compName,
    competitionSlug: r.compSlug,
  }));
}

// ── Match coverage ──

export interface MatchCoverage {
  events: boolean;
  lineups: boolean;
  statisticsFixtures: boolean;
  statisticsPlayers: boolean;
  predictions: boolean;
}

function fixtureCoverageActive(r: {
  events: boolean | null;
  lineups: boolean | null;
  statisticsFixtures: boolean | null;
  statisticsPlayers: boolean | null;
}): boolean {
  return !!(r.events || r.lineups || r.statisticsFixtures || r.statisticsPlayers);
}

function toMatchCoverage(r: {
  events: boolean | null;
  lineups: boolean | null;
  statisticsFixtures: boolean | null;
  statisticsPlayers: boolean | null;
  predictions: boolean | null;
}): MatchCoverage {
  return {
    events: r.events ?? false,
    lineups: r.lineups ?? false,
    statisticsFixtures: r.statisticsFixtures ?? false,
    statisticsPlayers: r.statisticsPlayers ?? false,
    predictions: r.predictions ?? false,
  };
}

export async function getMatchCoverage(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  season: number,
): Promise<MatchCoverage | null> {
  const rows = await db
    .select({
      season: schema.leagueCoverage.season,
      events: schema.leagueCoverage.events,
      lineups: schema.leagueCoverage.lineups,
      statisticsFixtures: schema.leagueCoverage.statisticsFixtures,
      statisticsPlayers: schema.leagueCoverage.statisticsPlayers,
      predictions: schema.leagueCoverage.predictions,
    })
    .from(schema.leagueCoverage)
    .where(
      and(
        eq(schema.leagueCoverage.leagueId, competitionId),
        inArray(schema.leagueCoverage.season, [season, season - 1]),
      ),
    );

  const current = rows.find((r) => r.season === season);
  const previous = rows.find((r) => r.season === season - 1);
  const chosen =
    current && fixtureCoverageActive(current)
      ? current
      : previous && fixtureCoverageActive(previous)
        ? previous
        : (current ?? previous ?? null);

  if (!chosen) return null;
  return toMatchCoverage(chosen);
}

// ── Next fixtures for teams ──

export interface NextFixture {
  id: number;
  kickoffAt: Date;
  teamId: number;
  /** Both teams' stored slugs → the card links straight to the canonical slug match URL. */
  homeSlug: string | null;
  awaySlug: string | null;
  opponentName: Record<string, string>;
  /** Opponent identity, so the card can resolve a localized (curated Arabic) name. */
  opponentId: number | null;
  opponentCountryCode: string | null;
  opponentIsNational: boolean | null;
  opponentLogoUrl: string | null;
  competitionId: number | null;
  competitionName: Record<string, string>;
  competitionLogoUrl: string | null;
  isHome: boolean;
}

export async function getNextFixtures(
  db: NeonHttpDatabase<typeof schema>,
  homeTeamId: number,
  awayTeamId: number,
  excludeFixtureId: number,
): Promise<NextFixture[]> {
  // Two simple queries in parallel instead of one expensive window function
  const nextForTeam = (teamId: number) =>
    db.execute(sql`
      SELECT f.id, f.kickoff_at, f.home_team_id, f.away_team_id,
             c.id AS comp_id, c.name AS comp_name, c.logo_url AS comp_logo
      FROM fixtures f
      INNER JOIN competitions c ON c.id = f.competition_id
      WHERE f.status_code = 'NS'
        AND f.kickoff_at > NOW()
        AND f.id != ${excludeFixtureId}
        AND (f.home_team_id = ${teamId} OR f.away_team_id = ${teamId})
        -- Skip fixtures with an undetermined slot (e.g. unclinched knockout brackets),
        -- so the "next match" widget never renders a "TBD" opponent. Prefers the next
        -- fully-determined fixture (the upcoming group game) instead.
        AND f.home_team_id IS NOT NULL
        AND f.away_team_id IS NOT NULL
      ORDER BY f.kickoff_at ASC
      LIMIT 1
    `);

  const [homeRes, awayRes] = await Promise.all([nextForTeam(homeTeamId), nextForTeam(awayTeamId)]);

  type RawRow = {
    id: number;
    kickoff_at: string;
    home_team_id: number;
    away_team_id: number;
    comp_id: number | string | null;
    comp_name: Record<string, string>;
    comp_logo: string | null;
  };
  const raw: { row: RawRow; ourTeamId: number }[] = [];
  if (homeRes.rows.length > 0) raw.push({ row: homeRes.rows[0] as RawRow, ourTeamId: homeTeamId });
  if (awayRes.rows.length > 0) raw.push({ row: awayRes.rows[0] as RawRow, ourTeamId: awayTeamId });

  if (raw.length === 0) return [];

  // Hydrate opponent teams
  const teamIds = new Set<number>();
  for (const { row } of raw) {
    // Raw SQL returns bigint ids as strings — coerce so the Set/Map keys match the numeric ids.
    teamIds.add(Number(row.home_team_id));
    teamIds.add(Number(row.away_team_id));
  }

  const teamsMap = new Map<
    number,
    {
      name: Record<string, string>;
      logoUrl: string | null;
      slug: string;
      countryCode: string | null;
      isNational: boolean | null;
    }
  >();
  if (teamIds.size > 0) {
    const oppParent = alias(schema.teams, 'opp_parent');
    const teams = await db
      .select({
        id: schema.teams.id,
        name: schema.teams.name,
        // own logo ?? parent club's logo (Phase 16 · Task G).
        logoUrl: sql<string | null>`COALESCE(${schema.teams.logoUrl}, ${oppParent.logoUrl})`,
        slug: schema.teams.slug,
        countryCode: schema.teams.countryCode,
        isNational: schema.teams.isNational,
      })
      .from(schema.teams)
      .leftJoin(oppParent, eq(schema.teams.parentTeamId, oppParent.id))
      .where(inArray(schema.teams.id, [...teamIds]));
    for (const t of teams)
      teamsMap.set(t.id, {
        name: t.name,
        logoUrl: t.logoUrl,
        slug: t.slug,
        countryCode: t.countryCode,
        isNational: t.isNational,
      });
  }

  return raw.map(({ row: r, ourTeamId }) => {
    const homeId = Number(r.home_team_id);
    const awayId = Number(r.away_team_id);
    const isOurTeamHome = homeId === ourTeamId;
    const opponentId = isOurTeamHome ? awayId : homeId;
    const opponent = teamsMap.get(opponentId);
    return {
      id: r.id,
      kickoffAt: new Date(r.kickoff_at),
      teamId: ourTeamId,
      homeSlug: teamsMap.get(homeId)?.slug ?? null,
      awaySlug: teamsMap.get(awayId)?.slug ?? null,
      opponentName: opponent?.name ?? { en: 'TBD' },
      opponentId: opponent ? opponentId : null,
      opponentCountryCode: opponent?.countryCode ?? null,
      opponentIsNational: opponent?.isNational ?? null,
      opponentLogoUrl: opponent?.logoUrl ?? null,
      competitionId: r.comp_id == null ? null : Number(r.comp_id),
      competitionName: r.comp_name,
      competitionLogoUrl: r.comp_logo,
      isHome: isOurTeamHome,
    };
  });
}
