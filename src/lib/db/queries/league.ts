import { eq, and, asc, desc, sql, inArray } from 'drizzle-orm';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from '../schema';
import { teamLabel, verifiedArabicPlayerName } from '@/lib/i18n/localized-names';
import type { FixtureWithTeams } from '../queries';
import { hydrateFixtures, getTeamsMap } from '../queries-hydrate';
import { LIVE_CODES_ARRAY, FINISHED_CODES_ARRAY } from '@/lib/match-status';
import { selectDefaultRound } from '@/lib/competitions/select-default-round';
import { allowedSeasons } from '@/lib/competitions/allowed-seasons';
import { usableLogoUrl, type LogoStatus } from '@/lib/logos/status';
import { flagImageSrc } from '@/lib/logos/flag-src';

// ── Types ──

export interface CompetitionRecord {
  id: number;
  slug: string;
  name: Record<string, string>;
  countryCode: string | null;
  type: string;
  logoUrl: string | null;
  logoStatus: LogoStatus | null;
}

export interface LeagueCoverageRecord {
  standings: boolean | null;
  topScorers: boolean | null;
  topAssists: boolean | null;
  topCards: boolean | null;
  events: boolean | null;
  lineups: boolean | null;
  statisticsFixtures: boolean | null;
  statisticsPlayers: boolean | null;
  injuries: boolean | null;
  predictions: boolean | null;
}

export interface RoundInfo {
  roundNumber: number;
  round: string;
}

// ── Queries ──

export async function getCompetitionById(
  db: NeonHttpDatabase<typeof schema>,
  id: number,
): Promise<CompetitionRecord | null> {
  const rows = await db
    .select({
      id: schema.competitions.id,
      slug: schema.competitions.slug,
      name: schema.competitions.name,
      countryCode: schema.competitions.countryCode,
      type: schema.competitions.type,
      logoUrl: schema.competitions.logoUrl,
      logoStatus: schema.competitions.logoStatus,
    })
    .from(schema.competitions)
    .where(eq(schema.competitions.id, id))
    .limit(1);

  return rows[0] ?? null;
}

export async function getLeagueCoverage(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  season: number,
): Promise<LeagueCoverageRecord | null> {
  const rows = await db
    .select({
      standings: schema.leagueCoverage.standings,
      topScorers: schema.leagueCoverage.topScorers,
      topAssists: schema.leagueCoverage.topAssists,
      topCards: schema.leagueCoverage.topCards,
      events: schema.leagueCoverage.events,
      lineups: schema.leagueCoverage.lineups,
      statisticsFixtures: schema.leagueCoverage.statisticsFixtures,
      statisticsPlayers: schema.leagueCoverage.statisticsPlayers,
      injuries: schema.leagueCoverage.injuries,
      predictions: schema.leagueCoverage.predictions,
    })
    .from(schema.leagueCoverage)
    .where(
      and(
        eq(schema.leagueCoverage.leagueId, competitionId),
        eq(schema.leagueCoverage.season, season),
      ),
    )
    .limit(1);

  return rows[0] ?? null;
}

export async function getCurrentSeasonYear(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
): Promise<number | null> {
  // Newest-first: if a partial sync ever leaves two seasons flagged current, prefer the later one
  // rather than whatever the planner happens to return (which could pin the site to last season).
  const current = await db
    .select({ year: schema.seasons.year })
    .from(schema.seasons)
    .where(and(eq(schema.seasons.competitionId, competitionId), eq(schema.seasons.isCurrent, true)))
    .orderBy(desc(schema.seasons.year))
    .limit(1);

  if (current[0]) return current[0].year;

  // Fallback — upstream routinely leaves a league with *no* current season during the changeover
  // (old one ended, new one not yet flagged). Without this the page renders "coming soon" despite a
  // full season of data sitting in the DB.
  const latestWithFixtures = await db
    .select({ year: schema.fixtures.seasonYear })
    .from(schema.fixtures)
    .where(eq(schema.fixtures.competitionId, competitionId))
    .orderBy(desc(schema.fixtures.seasonYear))
    .limit(1);

  return latestWithFixtures[0]?.year ?? null;
}

export async function getAvailableSeasons(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  /** false: every edition with data (tournaments that have an edition page per year). */
  applyPolicy = true,
): Promise<
  {
    year: number;
    isCurrent: boolean;
    fixtureCount: number;
    startDate: string | null;
    endDate: string | null;
  }[]
> {
  const [rows, fixtureCountRows] = await Promise.all([
    db
      .select({
        year: schema.seasons.year,
        isCurrent: schema.seasons.isCurrent,
        startDate: sql<string | null>`${schema.seasons.startDate}::text`,
        endDate: sql<string | null>`${schema.seasons.endDate}::text`,
      })
      .from(schema.seasons)
      .where(eq(schema.seasons.competitionId, competitionId))
      .orderBy(desc(schema.seasons.year)),
    db
      .select({
        seasonYear: schema.fixtures.seasonYear,
        count: sql<number>`count(*)`,
      })
      .from(schema.fixtures)
      .where(eq(schema.fixtures.competitionId, competitionId))
      .groupBy(schema.fixtures.seasonYear),
  ]);

  const fixtureCountByYear = new Map(fixtureCountRows.map((r) => [r.seasonYear, Number(r.count)]));
  const seasonsWithFixtures = new Set(fixtureCountRows.map((r) => r.seasonYear));

  const all = rows
    .filter((r) => (r.isCurrent ?? false) || seasonsWithFixtures.has(r.year))
    .map((r) => ({
      year: r.year,
      isCurrent: r.isCurrent ?? false,
      fixtureCount: fixtureCountByYear.get(r.year) ?? 0,
      startDate: r.startDate,
      endDate: r.endDate,
    }));
  if (!applyPolicy) return all;
  const allowed = new Set(allowedSeasons(competitionId, all));
  return allowed.size === 0 ? all : all.filter((s) => allowed.has(s.year));
}

export async function getLeagueRounds(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
): Promise<RoundInfo[]> {
  const rows = await db
    .selectDistinctOn([schema.fixtures.roundNumber], {
      roundNumber: schema.fixtures.roundNumber,
      round: schema.fixtures.round,
    })
    .from(schema.fixtures)
    .where(
      and(
        eq(schema.fixtures.competitionId, competitionId),
        eq(schema.fixtures.seasonYear, seasonYear),
        sql`${schema.fixtures.roundNumber} IS NOT NULL`,
      ),
    )
    .orderBy(asc(schema.fixtures.roundNumber));

  return rows
    .filter((r): r is { roundNumber: number; round: string | null } => r.roundNumber != null)
    .map((r) => ({
      roundNumber: r.roundNumber,
      round: r.round ?? `Round ${r.roundNumber}`,
    }));
}

/**
 * Determine the "current" round for league Overview / Matches pickers.
 * Live → soonest upcoming matchday → most recent completed → first round.
 * Delegates to selectDefaultRound so cups and leagues share one policy.
 */
export async function getCurrentRound(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
): Promise<number | null> {
  const rows = await db
    .select({
      round: schema.fixtures.round,
      roundNumber: schema.fixtures.roundNumber,
      statusCode: schema.fixtures.statusCode,
      kickoffAt: schema.fixtures.kickoffAt,
    })
    .from(schema.fixtures)
    .where(
      and(
        eq(schema.fixtures.competitionId, competitionId),
        eq(schema.fixtures.seasonYear, seasonYear),
      ),
    );

  return selectDefaultRound(rows)?.roundNumber ?? null;
}

/**
 * Featured match for a league: next upcoming fixture, or most recent finished.
 */
export async function getLeagueFeaturedMatch(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
): Promise<FixtureWithTeams | null> {
  const matches = await getLeagueFeaturedMatches(db, competitionId, seasonYear, 1);
  return matches[0] ?? null;
}

/**
 * Best N matches for the current/next matchweek.
 * Priority: live > upcoming > most recent finished.
 * Uses full status code sets + kickoff-time fallback for stale statuses.
 */
export async function getLeagueFeaturedMatches(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
  limit = 2,
): Promise<FixtureWithTeams[]> {
  const base = and(
    eq(schema.fixtures.competitionId, competitionId),
    eq(schema.fixtures.seasonYear, seasonYear),
  );

  // 1. Live matches first
  const live = await db
    .select()
    .from(schema.fixtures)
    .where(and(base, inArray(schema.fixtures.statusCode, [...LIVE_CODES_ARRAY])))
    .orderBy(asc(schema.fixtures.kickoffAt))
    .limit(limit);

  if (live.length >= limit) {
    return hydrateFixtures(db, live.slice(0, limit));
  }

  const collected = [...live];

  // 2. Fill with upcoming (future kickoff, not live, not finished)
  if (collected.length < limit) {
    const upcoming = await db
      .select()
      .from(schema.fixtures)
      .where(
        and(
          base,
          sql`${schema.fixtures.kickoffAt} > NOW()`,
          sql`${schema.fixtures.statusCode} NOT IN (${sql.join(
            [...LIVE_CODES_ARRAY, ...FINISHED_CODES_ARRAY].map((c) => sql`${c}`),
            sql`, `,
          )})`,
        ),
      )
      .orderBy(asc(schema.fixtures.kickoffAt))
      .limit(limit - collected.length);

    collected.push(...upcoming);
  }

  // 3. Fill remaining with most recent finished
  if (collected.length < limit) {
    const recent = await db
      .select()
      .from(schema.fixtures)
      .where(
        and(
          base,
          sql`(${schema.fixtures.statusCode} IN (${sql.join(
            FINISHED_CODES_ARRAY.map((c) => sql`${c}`),
            sql`, `,
          )}) OR (${schema.fixtures.kickoffAt} <= NOW() AND ${schema.fixtures.statusCode} NOT IN (${sql.join(
            LIVE_CODES_ARRAY.map((c) => sql`${c}`),
            sql`, `,
          )})))`,
        ),
      )
      .orderBy(desc(schema.fixtures.kickoffAt))
      .limit(limit - collected.length);

    collected.push(...recent);
  }

  if (collected.length === 0) return [];
  return hydrateFixtures(db, collected);
}

/**
 * All fixtures for a league season, ordered by kickoff.
 * Used by LeagueFixturesCard which handles client-side round filtering.
 * Pass `limit` to cap results (default 500 as safety bound).
 */
export async function getLeagueFixtures(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
  opts: { limit?: number; offset?: number } = {},
): Promise<FixtureWithTeams[]> {
  const { limit = 500, offset = 0 } = opts;

  let query = db
    .select()
    .from(schema.fixtures)
    .where(
      and(
        eq(schema.fixtures.competitionId, competitionId),
        eq(schema.fixtures.seasonYear, seasonYear),
      ),
    )
    .orderBy(asc(schema.fixtures.roundNumber), asc(schema.fixtures.kickoffAt))
    .limit(limit)
    .$dynamic();

  if (offset > 0) {
    query = query.offset(offset);
  }

  const rows = await query;
  return hydrateFixtures(db, rows);
}

// ── Top scorers / assists ──

export interface LeagueStatsClub {
  slug: string;
  countryCode: string | null;
}

export interface TopPlayerRow {
  playerId: number;
  playerSlug: string;
  playerName: string;
  playerPhoto: string | null;
  teamName: string;
  teamLogo: string | null;
  club?: LeagueStatsClub;
  goals: number;
  assists: number;
}

/** Prefer firstname + lastname; then a non-abbreviated i18n name; then the stats-feed name. */
export function officialPlayerDisplayName(opts: {
  playerId?: number;
  firstname?: string | null;
  lastname?: string | null;
  nameI18n?: Record<string, string> | null;
  locale: string;
  fallback?: string | null;
}): string {
  const verified = verifiedArabicPlayerName(opts.playerId, opts.locale);
  if (verified) return verified;
  const full = [opts.firstname, opts.lastname]
    .filter((s): s is string => !!s && s.trim().length > 0)
    .join(' ')
    .trim();
  if (full) return full;
  const i18n = opts.nameI18n;
  const fromJson = (i18n?.[opts.locale] || i18n?.en || Object.values(i18n ?? {})[0] || '').trim();
  // "E. Haaland" / "M. Salah" — initial plus surname from the feed.
  if (fromJson && !/^[\p{L}]\.?\s+\S/u.test(fromJson)) return fromJson;
  return (opts.fallback || fromJson || '').trim();
}

type PlayerAttackMetric = 'goals' | 'assists';

function seasonPlayerStatOrder(metric: PlayerAttackMetric) {
  const count = (key: PlayerAttackMetric | 'minutes') => {
    const stored = sql`(${schema.playerSeasonStats.stats}->>${key}::text)`;
    return sql`CASE WHEN ${stored} ~ '^[0-9]{1,9}$' THEN ${stored}::int END`;
  };
  return [
    sql`${count(metric)} DESC NULLS LAST`,
    sql`${count(metric === 'goals' ? 'assists' : 'goals')} DESC NULLS LAST`,
    sql`NULLIF(${count('minutes')}, 0) ASC NULLS LAST`,
    asc(schema.playerSeasonStats.playerId),
    asc(schema.playerSeasonStats.teamId),
  ];
}

export async function getTopScorersForLeague(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
  limit = 10,
  locale = 'en',
): Promise<TopPlayerRow[]> {
  const rows = await db
    .select({
      playerId: schema.playerSeasonStats.playerId,
      playerSlug: schema.players.slug,
      firstname: schema.players.firstname,
      lastname: schema.players.lastname,
      nameI18n: schema.players.name,
      stats: schema.playerSeasonStats.stats,
      teamId: schema.teams.id,
      teamSlug: schema.teams.slug,
      teamNameI18n: schema.teams.name,
      teamLogoUrl: schema.teams.logoUrl,
      teamLogoStatus: schema.teams.logoStatus,
      teamCountryCode: schema.teams.countryCode,
      teamIsNational: schema.teams.isNational,
    })
    .from(schema.playerSeasonStats)
    .innerJoin(schema.players, eq(schema.playerSeasonStats.playerId, schema.players.id))
    .leftJoin(schema.teams, eq(schema.playerSeasonStats.teamId, schema.teams.id))
    .where(
      and(
        eq(schema.playerSeasonStats.competitionId, competitionId),
        eq(schema.playerSeasonStats.seasonYear, seasonYear),
      ),
    )
    .orderBy(...seasonPlayerStatOrder('goals'))
    .limit(limit);

  return rows.map((r) => {
    const s = r.stats as Record<string, unknown>;
    return {
      playerId: r.playerId,
      playerSlug: r.playerSlug,
      playerName: officialPlayerDisplayName({
        playerId: r.playerId,
        firstname: r.firstname,
        lastname: r.lastname,
        nameI18n: r.nameI18n as Record<string, string> | null,
        locale,
        fallback: (s.playerName as string) ?? '',
      }),
      playerPhoto: (s.playerPhoto as string) ?? null,
      // The stats JSON carries the feed's English team name; prefer the localised teams row.
      teamName: teamLabel(
        r.teamId == null
          ? null
          : {
              id: r.teamId,
              name: r.teamNameI18n as Record<string, string>,
              countryCode: r.teamCountryCode,
              isNational: r.teamIsNational,
            },
        locale,
        (s.teamName as string) ?? '',
      ),
      teamLogo: flagImageSrc({
        teamId: r.teamId,
        countryCode: r.teamCountryCode,
        isNational: r.teamIsNational,
        logoUrl: r.teamLogoUrl,
        logoStatus: r.teamLogoStatus,
      }),
      club:
        r.teamSlug && !r.teamIsNational
          ? { slug: r.teamSlug, countryCode: r.teamCountryCode }
          : undefined,
      goals: Number(s.goals) || 0,
      assists: Number(s.assists) || 0,
    };
  });
}

export async function getTopAssistsForLeague(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
  limit = 10,
  locale = 'en',
): Promise<TopPlayerRow[]> {
  const rows = await db
    .select({
      playerId: schema.playerSeasonStats.playerId,
      playerSlug: schema.players.slug,
      firstname: schema.players.firstname,
      lastname: schema.players.lastname,
      nameI18n: schema.players.name,
      stats: schema.playerSeasonStats.stats,
      teamId: schema.teams.id,
      teamSlug: schema.teams.slug,
      teamNameI18n: schema.teams.name,
      teamLogoUrl: schema.teams.logoUrl,
      teamLogoStatus: schema.teams.logoStatus,
      teamCountryCode: schema.teams.countryCode,
      teamIsNational: schema.teams.isNational,
    })
    .from(schema.playerSeasonStats)
    .innerJoin(schema.players, eq(schema.playerSeasonStats.playerId, schema.players.id))
    .leftJoin(schema.teams, eq(schema.playerSeasonStats.teamId, schema.teams.id))
    .where(
      and(
        eq(schema.playerSeasonStats.competitionId, competitionId),
        eq(schema.playerSeasonStats.seasonYear, seasonYear),
      ),
    )
    .orderBy(...seasonPlayerStatOrder('assists'))
    .limit(limit);

  return rows.map((r) => {
    const s = r.stats as Record<string, unknown>;
    return {
      playerId: r.playerId,
      playerSlug: r.playerSlug,
      playerName: officialPlayerDisplayName({
        playerId: r.playerId,
        firstname: r.firstname,
        lastname: r.lastname,
        nameI18n: r.nameI18n as Record<string, string> | null,
        locale,
        fallback: (s.playerName as string) ?? '',
      }),
      playerPhoto: (s.playerPhoto as string) ?? null,
      // The stats JSON carries the feed's English team name; prefer the localised teams row.
      teamName: teamLabel(
        r.teamId == null
          ? null
          : {
              id: r.teamId,
              name: r.teamNameI18n as Record<string, string>,
              countryCode: r.teamCountryCode,
              isNational: r.teamIsNational,
            },
        locale,
        (s.teamName as string) ?? '',
      ),
      teamLogo: flagImageSrc({
        teamId: r.teamId,
        countryCode: r.teamCountryCode,
        isNational: r.teamIsNational,
        logoUrl: r.teamLogoUrl,
        logoStatus: r.teamLogoStatus,
      }),
      club:
        r.teamSlug && !r.teamIsNational
          ? { slug: r.teamSlug, countryCode: r.teamCountryCode }
          : undefined,
      goals: Number(s.goals) || 0,
      assists: Number(s.assists) || 0,
    };
  });
}

/**
 * Goal and assist leaders from the edition's recorded events. Both totals come from the
 * same event coverage, so the secondary result only breaks ties within that source.
 */
async function getEditionPlayerLeaders(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
  locale: string,
  limit: number,
  metric: PlayerAttackMetric,
): Promise<TopPlayerRow[]> {
  const primary = metric === 'goals' ? sql`totals.goals` : sql`totals.assists`;
  const secondary = metric === 'goals' ? sql`totals.assists` : sql`totals.goals`;
  const res = await db.execute(sql`
    WITH goal_events AS (
      SELECT e.player_id, e.assist_player_id, t.id AS team_id
      FROM fixture_events e
      JOIN fixtures f ON f.id = e.fixture_id
      LEFT JOIN teams t ON t.id = e.team_id
      WHERE f.competition_id = ${competitionId}
        AND f.season_year = ${seasonYear}
        AND e.type = 'Goal'
        AND e.detail IN ('Normal Goal', 'Penalty')
        AND e.comments IS DISTINCT FROM 'Penalty Shootout'
    ), totals AS (
      SELECT player.player_id, e.team_id,
             COUNT(*) FILTER (WHERE player.scored)::int AS goals,
             COUNT(*) FILTER (WHERE NOT player.scored)::int AS assists
      FROM goal_events e
      CROSS JOIN LATERAL (
        VALUES (e.player_id, TRUE), (e.assist_player_id, FALSE)
      ) AS player(player_id, scored)
      WHERE player.player_id IS NOT NULL
      GROUP BY player.player_id, e.team_id
    )
    SELECT p.id AS player_id, p.slug AS player_slug,
           COALESCE(
             NULLIF(TRIM(CONCAT(COALESCE(p.firstname, ''), ' ', COALESCE(p.lastname, ''))), ''),
             COALESCE(p.name->>${locale}, p.name->>'en')
           ) AS player_name,
           p.photo_url AS player_photo,
           p.photo_status AS player_photo_status,
           t.id AS team_id,
           t.slug AS team_slug,
           t.is_national AS team_is_national,
           COALESCE(t.country_code, tp.country_code) AS team_country_code,
           COALESCE(t.name->>${locale}, t.name->>'en') AS team_name,
           COALESCE(t.logo_url, tp.logo_url) AS team_logo,
           COALESCE(t.logo_status, tp.logo_status) AS team_logo_status,
           totals.goals, totals.assists
    FROM totals
    JOIN players p ON p.id = totals.player_id
    LEFT JOIN teams t ON t.id = totals.team_id
    LEFT JOIN teams tp ON tp.id = t.parent_team_id
    WHERE ${primary} > 0
    ORDER BY ${primary} DESC, ${secondary} DESC, p.id, totals.team_id NULLS LAST
    LIMIT ${limit}
  `);
  return (res.rows as Array<Record<string, unknown>>).map((r) => ({
    playerId: Number(r.player_id),
    playerSlug: r.player_slug as string,
    playerName:
      verifiedArabicPlayerName(Number(r.player_id), locale) ??
      (r.player_name as string | null) ??
      '',
    playerPhoto: usableLogoUrl(
      (r.player_photo as string) ?? null,
      (r.player_photo_status as LogoStatus | null) ?? null,
    ),
    teamName: (r.team_name as string) ?? '',
    teamLogo: flagImageSrc({
      teamId: r.team_id != null ? Number(r.team_id) : null,
      countryCode: r.team_country_code as string | null,
      isNational: r.team_is_national as boolean | null,
      logoUrl: r.team_logo as string | null,
      logoStatus: r.team_logo_status as LogoStatus | null,
    }),
    club:
      typeof r.team_slug === 'string' && r.team_slug && !r.team_is_national
        ? { slug: r.team_slug, countryCode: (r.team_country_code as string | null) ?? null }
        : undefined,
    goals: Number(r.goals),
    assists: Number(r.assists),
  }));
}

export function getEditionTopScorers(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
  locale: string,
  limit = 5,
) {
  return getEditionPlayerLeaders(db, competitionId, seasonYear, locale, limit, 'goals');
}

export function getEditionTopAssists(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
  locale: string,
  limit = 5,
) {
  return getEditionPlayerLeaders(db, competitionId, seasonYear, locale, limit, 'assists');
}

export type LeaguePlayerStatsSource = 'seasonStats' | 'recordedEvents';

/**
 * Keep one source for each ranked metric. Pick the source with the higher recorded
 * leader total, keeping the season aggregate on a tie, as the existing leaders did.
 */
export async function getLeaguePlayerLeaders(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
  locale: string,
  limit: number,
  metric: PlayerAttackMetric,
): Promise<{ rows: TopPlayerRow[]; source: LeaguePlayerStatsSource | null }> {
  const getAggregate = metric === 'goals' ? getTopScorersForLeague : getTopAssistsForLeague;
  const [aggregate, events] = await Promise.all([
    getAggregate(db, competitionId, seasonYear, limit, locale),
    getEditionPlayerLeaders(db, competitionId, seasonYear, locale, limit, metric),
  ]);
  const useAggregate = (aggregate[0]?.[metric] ?? 0) >= (events[0]?.[metric] ?? 0);
  const rows = (useAggregate ? aggregate : events).filter((row) => row[metric] > 0);
  return { rows, source: rows.length ? (useAggregate ? 'seasonStats' : 'recordedEvents') : null };
}

export async function getResolvedTopScorers(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
  locale: string,
  limit = 10,
): Promise<TopPlayerRow[]> {
  return (await getLeaguePlayerLeaders(db, competitionId, seasonYear, locale, limit, 'goals')).rows;
}

export async function getResolvedTopAssists(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
  locale: string,
  limit = 10,
): Promise<TopPlayerRow[]> {
  return (await getLeaguePlayerLeaders(db, competitionId, seasonYear, locale, limit, 'assists'))
    .rows;
}

// ── Top cards ──

export interface TopCardRow {
  playerId: number;
  playerSlug: string;
  playerName: string;
  playerPhoto: string | null;
  teamName: string;
  teamLogo: string | null;
  yellowCards: number;
  redCards: number;
}

export async function getTopCardsForLeague(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
  limit = 10,
  locale = 'en',
  metric: 'yellowCards' | 'redCards' = 'yellowCards',
): Promise<TopCardRow[]> {
  const rows = await db
    .select({
      playerId: schema.playerSeasonStats.playerId,
      playerSlug: schema.players.slug,
      firstname: schema.players.firstname,
      lastname: schema.players.lastname,
      nameI18n: schema.players.name,
      stats: schema.playerSeasonStats.stats,
      teamId: schema.teams.id,
      teamNameI18n: schema.teams.name,
      teamLogoUrl: schema.teams.logoUrl,
      teamLogoStatus: schema.teams.logoStatus,
      teamCountryCode: schema.teams.countryCode,
      teamIsNational: schema.teams.isNational,
    })
    .from(schema.playerSeasonStats)
    .innerJoin(schema.players, eq(schema.playerSeasonStats.playerId, schema.players.id))
    .leftJoin(schema.teams, eq(schema.playerSeasonStats.teamId, schema.teams.id))
    .where(
      and(
        eq(schema.playerSeasonStats.competitionId, competitionId),
        eq(schema.playerSeasonStats.seasonYear, seasonYear),
      ),
    )
    .orderBy(
      sql`(${schema.playerSeasonStats.stats}->>${metric}::text)::int DESC NULLS LAST`,
      asc(schema.playerSeasonStats.playerId),
    )
    .limit(limit);

  return rows.map((r) => {
    const s = r.stats as Record<string, unknown>;
    return {
      playerId: r.playerId,
      playerSlug: r.playerSlug,
      playerName: officialPlayerDisplayName({
        playerId: r.playerId,
        firstname: r.firstname,
        lastname: r.lastname,
        nameI18n: r.nameI18n as Record<string, string> | null,
        locale,
        fallback: (s.playerName as string) ?? '',
      }),
      playerPhoto: (s.playerPhoto as string) ?? null,
      // The stats JSON carries the feed's English team name; prefer the localised teams row.
      teamName: teamLabel(
        r.teamId == null
          ? null
          : {
              id: r.teamId,
              name: r.teamNameI18n as Record<string, string>,
              countryCode: r.teamCountryCode,
              isNational: r.teamIsNational,
            },
        locale,
        (s.teamName as string) ?? '',
      ),
      teamLogo: flagImageSrc({
        teamId: r.teamId,
        countryCode: r.teamCountryCode,
        isNational: r.teamIsNational,
        logoUrl: r.teamLogoUrl,
        logoStatus: r.teamLogoStatus,
      }),
      yellowCards: Number(s.yellowCards) || 0,
      redCards: Number(s.redCards) || 0,
    };
  });
}

/** Real player count and last finished-match date for the Stats meta row. Never invented. */
export async function getLeagueStatsMeta(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
): Promise<{ playerCount: number; throughAt: string | null }> {
  const [countRes, dateRes, eventCountRes] = await Promise.all([
    db.execute(sql`
      SELECT COUNT(DISTINCT player_id)::int AS n
      FROM player_season_stats
      WHERE competition_id = ${competitionId} AND season_year = ${seasonYear}
    `),
    db.execute(sql`
      SELECT MAX(kickoff_at) AS last
      FROM fixtures
      WHERE competition_id = ${competitionId}
        AND season_year = ${seasonYear}
        AND status_code IN ('FT', 'AET', 'PEN', 'WO', 'AWD')
    `),
    db.execute(sql`
      SELECT COUNT(DISTINCT e.player_id)::int AS n
      FROM fixture_events e
      JOIN fixtures f ON f.id = e.fixture_id
      WHERE f.competition_id = ${competitionId}
        AND f.season_year = ${seasonYear}
        AND e.player_id IS NOT NULL
    `),
  ]);
  const official = Number((countRes.rows[0] as { n?: number } | undefined)?.n) || 0;
  const fromEvents = Number((eventCountRes.rows[0] as { n?: number } | undefined)?.n) || 0;
  const playerCount = official > 0 ? official : fromEvents;
  const last = (dateRes.rows[0] as { last?: string | Date | null } | undefined)?.last ?? null;
  const through = last ? new Date(last) : null;
  return {
    playerCount,
    throughAt: through && !Number.isNaN(through.getTime()) ? through.toISOString() : null,
  };
}

/**
 * Teams participating in a competition+season, derived from the season's **fixtures** (unioned with
 * any standings rows).
 *
 * Team identity must never come from `standings` alone: pre-season a league has a full fixture list
 * but an empty or partial standings table, which produced a wrong "N Teams" count (e.g. "6 Teams"
 * for a 20-team league) and a blank Teams tab.
 *
 * Ids are resolved through `getTeamsMap`, so an id with no `teams` row is omitted rather than
 * rendered as "—". Sorted by English name for a stable grid order.
 */
export async function getCompetitionTeams(
  db: NeonHttpDatabase<typeof schema>,
  competitionId: number,
  seasonYear: number,
) {
  const res = await db.execute(sql`
    SELECT DISTINCT team_id FROM (
      SELECT home_team_id AS team_id FROM fixtures
        WHERE competition_id = ${competitionId} AND season_year = ${seasonYear}
      UNION
      SELECT away_team_id AS team_id FROM fixtures
        WHERE competition_id = ${competitionId} AND season_year = ${seasonYear}
      UNION
      SELECT team_id FROM standings
        WHERE competition_id = ${competitionId} AND season_year = ${seasonYear}
    ) ids
    WHERE team_id IS NOT NULL
  `);

  const teamIds = (res.rows as { team_id: string | number | null }[])
    .map((r) => Number(r.team_id))
    .filter((id) => Number.isFinite(id));

  if (teamIds.length === 0) return [];

  const teamsMap = await getTeamsMap(db, teamIds);
  return teamIds
    .map((id) => teamsMap.get(id))
    .filter((t): t is NonNullable<typeof t> => t != null)
    .sort((a, b) => (a.name['en'] ?? '').localeCompare(b.name['en'] ?? ''));
}
