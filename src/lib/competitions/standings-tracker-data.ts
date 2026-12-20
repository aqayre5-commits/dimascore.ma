import { cacheLife } from 'next/cache';
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db/client';
import { fixtures, seasons, standings } from '@/lib/db/schema';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { getLeagueFixtures } from '@/lib/db/queries/league';
import { PREMIER_LEAGUE_ID } from '@/lib/competitions/premier-league-featured';
import { matchHref } from '@/lib/seo/match-slug';
import { teamLabel } from '@/lib/i18n/localized-names';
import type { Locale } from '@/lib/i18n/config';
import { SCORED_STATUSES_ARRAY } from '@/lib/match-status';
import { toSiteDateKey } from '@/lib/utils/date';
import {
  datedTrackerAdjustments,
  trackerSeasonRounds,
  trackerTeamCount,
} from './standings-tracker-policy';
import {
  buildStandingsTrackerEdition,
  isTrackerResult,
  trackerRoundNumber,
  type TrackerEdition,
  type TrackerFixture,
  type TrackerTeam,
} from './standings-tracker';

// The split tables include carried points from the regular phase. Only compare like-for-like
// regular-phase totals, including the unlabeled table before a split takes place.
const egyptTrackerTable = sql<boolean>`lower(${standings.groupLabel}) ~ '^premier league(: regular season)?$'`;

type TrackerSeasonCoverage = { competitionId: number; year: number; isCurrent: boolean };

// A final standings snapshot can reveal an adjustment, but it cannot tell us when a deduction
// first affected the table. Only editions without an undated adjustment may be reconstructed.
async function getTrackerSeasonsWithCoverage(
  competitionIds: number[],
): Promise<TrackerSeasonCoverage[]> {
  'use cache';
  cacheLife('season');

  const configured = competitionIds.filter((id) => trackerTeamCount(id) != null);
  if (configured.length === 0) return [];
  const tableStage = sql<boolean>`lower(${fixtures.round}) ~ '^(regular season|league)[[:space:]]*-[[:space:]]*[0-9]+$'`;
  const round = sql<number>`substring(${fixtures.round}, '[0-9]+$')::integer`;
  const withScores = and(
    inArray(fixtures.statusCode, [...SCORED_STATUSES_ARRAY]),
    sql<boolean>`${fixtures.homeScore} >= 0 and ${fixtures.awayScore} >= 0`,
  );
  const coverage = await db
    .select({
      competitionId: seasons.competitionId,
      year: seasons.year,
      isCurrent: seasons.isCurrent,
      homeTeams: sql<number>`count(distinct ${fixtures.homeTeamId})`.mapWith(Number),
      awayTeams: sql<number>`count(distinct ${fixtures.awayTeamId})`.mapWith(Number),
      rounds: sql<number>`count(distinct ${round})`.mapWith(Number),
      firstRound: sql<number>`min(${round})`.mapWith(Number),
      lastRound: sql<number>`max(${round})`.mapWith(Number),
      matches:
        sql<number>`count(distinct (${fixtures.homeTeamId}, ${fixtures.awayTeamId}))`.mapWith(
          Number,
        ),
      scored: sql<number>`count(distinct (${fixtures.homeTeamId}, ${fixtures.awayTeamId}))
        filter (where ${withScores})`.mapWith(Number),
      adjustment: sql<boolean>`exists (
        select 1 from ${standings}
        where ${standings.competitionId} = ${seasons.competitionId}
          and ${standings.seasonYear} = ${seasons.year}
          and (${seasons.competitionId} <> 233 or ${egyptTrackerTable})
          and ${standings.points} <> 3 * ${standings.won} + ${standings.drawn}
      )`,
    })
    .from(seasons)
    .innerJoin(
      fixtures,
      and(
        eq(fixtures.competitionId, seasons.competitionId),
        eq(fixtures.seasonYear, seasons.year),
        tableStage,
        or(isNull(fixtures.roundNumber), eq(fixtures.roundNumber, round)),
        sql<boolean>`${fixtures.homeTeamId} <> ${fixtures.awayTeamId}`,
      ),
    )
    .where(inArray(seasons.competitionId, configured))
    .groupBy(seasons.competitionId, seasons.year, seasons.isCurrent);

  return coverage
    .filter((record) => {
      const { competitionId } = record;
      const teamCount = trackerTeamCount(competitionId, record.year);
      if (teamCount == null) return false;
      const roundCount = trackerSeasonRounds(competitionId, teamCount);
      const matchCount = Math.floor(teamCount / 2) * roundCount;
      return (
        (!record.adjustment || datedTrackerAdjustments(competitionId, record.year).length > 0) &&
        record.homeTeams === teamCount &&
        record.awayTeams === teamCount &&
        record.firstRound === 1 &&
        (record.isCurrent
          ? record.scored > 0
          : record.rounds === roundCount &&
            record.lastRound === roundCount &&
            record.matches === matchCount &&
            record.scored === matchCount)
      );
    })
    .map(({ competitionId, year, isCurrent }) => ({
      competitionId,
      year,
      isCurrent: isCurrent === true,
    }))
    .sort((a, b) => b.year - a.year);
}

async function verifyTrackerSeasons(candidates: TrackerSeasonCoverage[]) {
  const editions = await Promise.all(
    candidates.map((candidate) => getVerifiedTrackerEdition(candidate, 'en')),
  );
  return candidates.filter((_, index) => editions[index] !== null);
}

export async function getSitemapTrackerEditions(competitionIds: number[]) {
  'use cache';
  cacheLife('season');

  // Use the chart builder to exclude editions whose aggregate schedule looks complete but cannot
  // produce a reliable standings history, including Premier League's faster menu candidates.
  const candidates = await getTrackerSeasonsWithCoverage(competitionIds);
  return (await verifyTrackerSeasons(candidates)).map(({ competitionId, year }) => ({
    competitionId,
    year,
  }));
}

export async function getStandingsTrackerSeasons(competitionId: number): Promise<number[]> {
  'use cache';
  cacheLife('season');

  const candidates = await getTrackerSeasonsWithCoverage([competitionId]);
  const available =
    competitionId === PREMIER_LEAGUE_ID ? candidates : await verifyTrackerSeasons(candidates);
  return available.map(({ year }) => year);
}

export async function getStandingsTrackerEdition(
  competitionId: number,
  seasonYear: number,
  locale: Locale,
): Promise<TrackerEdition | null> {
  'use cache';
  cacheLife('season');

  if (trackerTeamCount(competitionId, seasonYear) == null) return null;
  const coverage = (await getTrackerSeasonsWithCoverage([competitionId])).find(
    ({ year }) => year === seasonYear,
  );
  return coverage ? getVerifiedTrackerEdition(coverage, locale) : null;
}

async function getVerifiedTrackerEdition(
  { competitionId, year: seasonYear, isCurrent }: TrackerSeasonCoverage,
  locale: Locale,
): Promise<TrackerEdition | null> {
  'use cache';
  cacheLife('season');

  const teamCount = trackerTeamCount(competitionId, seasonYear);
  if (teamCount == null) return null;
  const roundCount = trackerSeasonRounds(competitionId, teamCount);
  const [rows, official] = await Promise.all([
    getLeagueFixtures(db, competitionId, seasonYear),
    db
      .select({
        teamId: standings.teamId,
        points: standings.points,
        played: standings.played,
        won: standings.won,
        drawn: standings.drawn,
        goalDifference: standings.goalDiff,
      })
      .from(standings)
      .where(
        and(
          eq(standings.competitionId, competitionId),
          eq(standings.seasonYear, seasonYear),
          competitionId === 233 ? egyptTrackerTable : undefined,
        ),
      ),
  ]);

  const today = toSiteDateKey(new Date());
  const adjustments = datedTrackerAdjustments(competitionId, seasonYear);
  const adjustmentFor = (teamId: number | null, after?: string) =>
    adjustments
      .filter(
        (change) =>
          change.teamId === teamId &&
          change.effectiveDate <= today &&
          (after == null || change.effectiveDate > after),
      )
      .reduce((total, change) => total + change.points, 0);
  // An undated adjustment would invent the week the penalty first affected the table.
  if (
    official.some(
      (row) =>
        row.won != null &&
        row.drawn != null &&
        row.points !== 3 * row.won + row.drawn + adjustmentFor(row.teamId),
    )
  ) {
    return null;
  }

  const teams = new Map<number, TrackerTeam & { sortName: string }>();
  const schedule: TrackerFixture[] = [];
  for (const fixture of rows) {
    const roundNumber = trackerRoundNumber(fixture.round, fixture.roundNumber);
    const { homeTeam, awayTeam } = fixture;
    if (
      !roundNumber ||
      roundNumber > roundCount ||
      !homeTeam ||
      !awayTeam ||
      homeTeam.id === awayTeam.id
    )
      continue;
    for (const team of [homeTeam, awayTeam]) {
      teams.set(team.id, {
        id: team.id,
        name: teamLabel(team, locale),
        sortName: teamLabel(team, 'en'),
        logo: team.logoUrl,
      });
    }
    const kickoff = new Date(fixture.kickoffAt);
    schedule.push({
      id: fixture.id,
      roundNumber,
      day: toSiteDateKey(kickoff),
      kickoffAt: kickoff.toISOString(),
      homeTeamId: homeTeam.id,
      awayTeamId: awayTeam.id,
      homeScore: fixture.homeScore,
      awayScore: fixture.awayScore,
      status: fixture.statusCode,
      href: matchHref(locale, {
        id: fixture.id,
        homeSlug: homeTeam.slug,
        awaySlug: awayTeam.slug,
      }),
    });
  }

  // Validate the participant set before calculating any historical rank.
  if (teams.size !== teamCount) return null;
  // If a provider replaces one fixture id with another for the same matchup, keep the scored
  // record. An unplayed placeholder must never block its rescheduled result.
  const chosen = new Map<string, TrackerFixture>();
  for (const fixture of schedule) {
    const teams = [fixture.homeTeamId, fixture.awayTeamId];
    // A single round robin may contain an opponent pair only once, regardless of venue.
    const key = (competitionId === 233 ? teams.sort((a, b) => a - b) : teams).join(':');
    const existing = chosen.get(key);
    if (existing && isTrackerResult(existing) && isTrackerResult(fixture)) {
      if (
        existing.homeScore !== fixture.homeScore ||
        existing.awayScore !== fixture.awayScore ||
        (competitionId !== PREMIER_LEAGUE_ID && existing.kickoffAt !== fixture.kickoffAt)
      ) {
        return null;
      }
    }
    if (!existing || isTrackerResult(fixture) || !isTrackerResult(existing))
      chosen.set(key, fixture);
  }

  const fixturesByRound = new Map<number, TrackerFixture[]>();
  for (const fixture of chosen.values()) {
    const round = fixturesByRound.get(fixture.roundNumber) ?? [];
    round.push(fixture);
    fixturesByRound.set(fixture.roundNumber, round);
  }
  // The current feed can publish later rounds in batches. Only a consecutive prefix of
  // fully scheduled rounds can establish historical cutoffs.
  let lastCompleteRound = 0;
  const matchesPerRound = Math.floor(teamCount / 2);
  for (let week = 1; week <= roundCount; week++) {
    const round = fixturesByRound.get(week);
    if (
      round?.length !== matchesPerRound ||
      new Set(round.flatMap(({ homeTeamId, awayTeamId }) => [homeTeamId, awayTeamId])).size !==
        matchesPerRound * 2
    ) {
      break;
    }
    lastCompleteRound = week;
  }
  if (lastCompleteRound === 0 || (!isCurrent && lastCompleteRound !== roundCount)) {
    return null;
  }

  const edition = buildStandingsTrackerEdition({
    competitionId,
    seasonYear,
    teams: [...teams.values()],
    fixtures: [...chosen.values()],
    lastCompleteRound,
    adjustments,
    today,
  });
  const last = edition.weeks.at(-1);
  if (!last) return null;
  if (
    competitionId === 233 &&
    !isCurrent &&
    (last.number !== roundCount || last.rows.some((row) => row.played !== teamCount - 1))
  )
    return null;
  const calculated = new Map(last.rows.map((row) => [row.teamId, row]));
  // Compare only like-for-like counts. An already-updated official table can be ahead of the
  // latest completed matchweek, and a provider snapshot can still lag fixtures.
  for (const row of official) {
    const tracked = row.teamId != null ? calculated.get(row.teamId) : undefined;
    if (
      tracked?.played === row.played &&
      (tracked.points + adjustmentFor(row.teamId, last.cutoff) !== row.points ||
        (row.goalDifference != null && tracked.goalDifference !== row.goalDifference))
    ) {
      return null;
    }
  }
  if (competitionId !== LEAGUE_IDS.BOTOLA_PRO_1) return edition;
  // Exact round pages are keyed by the stored number, even though a snapshot can use its label.
  const roundPageNumbers = [
    ...new Set(rows.flatMap(({ roundNumber }) => (roundNumber == null ? [] : [roundNumber]))),
  ];
  return { ...edition, roundPageNumbers };
}
