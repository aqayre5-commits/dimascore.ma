import type { StandingRow } from '@/lib/db/queries';
import { SCORED_STATUSES_ARRAY } from '@/lib/match-status';
import { applyResult } from '@/lib/standings/apply-result';
import { rankProvisionalStandings } from '@/lib/standings/ranking';
import { PREMIER_LEAGUE_ID } from './premier-league-featured';

export interface TrackerTeam {
  id: number;
  name: string;
  logo: string | null;
}

export interface TrackerRow {
  teamId: number;
  rank: number;
  played: number;
  points: number;
  goalDifference: number;
  previousRank: number | null;
  zone?: 'relegation';
}

export interface TrackerResult {
  id: number;
  homeTeamId: number;
  awayTeamId: number;
  homeScore: number;
  awayScore: number;
  kickoffAt: string;
  href: string;
}

export interface TrackerWeek {
  number: number;
  cutoff: string;
  rows: TrackerRow[];
  results: TrackerResult[];
}

export interface TrackerEdition {
  teams: TrackerTeam[];
  weeks: TrackerWeek[];
  roundPageNumbers?: number[];
}

export interface TrackerFixture extends Omit<TrackerResult, 'homeScore' | 'awayScore'> {
  homeScore: number | null;
  awayScore: number | null;
  roundNumber: number;
  day: string;
  status: string;
}

export interface TrackerAdjustment {
  teamId: number;
  effectiveDate: string;
  points: number;
}

const SCORED = new Set<string>(SCORED_STATUSES_ARRAY);
const NOT_PLAYED = new Set(['PST', 'CANC', 'ABD', 'TBD']);
const ENGLISH = new Intl.Collator('en');
const DAY_MS = 86_400_000;

export function trackerRoundNumber(round: string | null, number: number | null): number | null {
  const match = /^(?:regular season|league)\s*-\s*(\d+)$/i.exec(round ?? '');
  const fromLabel = match ? Number(match[1]) : 0;
  return fromLabel > 0 && (!number || number === fromLabel) ? fromLabel : null;
}

export function isTrackerResult(
  fixture: TrackerFixture,
): fixture is TrackerFixture & TrackerResult {
  return (
    SCORED.has(fixture.status) &&
    fixture.homeScore != null &&
    fixture.awayScore != null &&
    fixture.homeScore >= 0 &&
    fixture.awayScore >= 0
  );
}

function roundCutoffs(competitionId: number, seasonYear: number, fixtures: TrackerFixture[]) {
  const byRound = new Map<number, string[]>();
  for (const { roundNumber, status, day } of fixtures) {
    if (NOT_PLAYED.has(status)) continue;
    const days = byRound.get(roundNumber) ?? [];
    days.push(day);
    byRound.set(roundNumber, days);
  }
  const clusters = [...byRound]
    .sort(([a], [b]) => a - b)
    .map(([number, days]) => {
      days.sort();
      // Pick the normal matchweek cluster. A rearranged match months later is scored on its
      // actual day and must not move the original matchweek's cutoff.
      let end = 0;
      let bestStart = 0;
      let bestEnd = 0;
      let bestCount = 0;
      for (let start = 0; start < days.length; start++) {
        while (end < days.length && Date.parse(days[end]) - Date.parse(days[start]) <= 4 * DAY_MS) {
          end++;
        }
        if (end - start > bestCount) {
          bestCount = end - start;
          bestStart = start;
          bestEnd = end - 1;
        }
      }
      return { number, days, start: days[bestStart], end: days[bestEnd] };
    });
  const cutoffs = clusters.map((c, index) => {
    // A match at the end of a long weekend still belongs in that week's snapshot before the
    // next round starts. Later rearrangements count in the week they were actually played.
    const next = clusters[index + 1];
    const cutoff = c.days.findLast((day) => !next || day < next.start);
    return { number: c.number, cutoff: cutoff && cutoff > c.end ? cutoff : c.end };
  });
  if (competitionId === PREMIER_LEAGUE_ID && seasonYear === 2022) {
    // All ten fixtures on this weekend were postponed. Preserve the dated observation.
    const rest = cutoffs.filter(({ number }) => number !== 7);
    rest.push({ number: 7, cutoff: '2022-09-12' });
    return rest.sort((a, b) => a.number - b.number);
  }
  return cutoffs;
}

type MatchResult = TrackerFixture & TrackerResult;
type Tally = StandingRow & { teamId: number; sortName: string };

function headToHead(group: Tally[], results: MatchResult[]) {
  const stats = new Map(group.map(({ teamId }) => [teamId, { points: 0, away: 0 }]));
  const pairings = new Set<string>();
  for (const game of results) {
    const home = stats.get(game.homeTeamId);
    const away = stats.get(game.awayTeamId);
    if (!home || !away) continue;
    pairings.add([game.homeTeamId, game.awayTeamId].join(':'));
    home.points += game.homeScore > game.awayScore ? 3 : Number(game.homeScore === game.awayScore);
    away.points += game.awayScore > game.homeScore ? 3 : Number(game.homeScore === game.awayScore);
    away.away += game.awayScore;
  }
  return pairings.size === group.length * (group.length - 1) ? stats : null;
}

function trackerOrder(rows: Tally[], results: MatchResult[], seasonFinished: boolean) {
  const totals = (row: Tally) => [row.points, row.goalDiff ?? 0, row.goalsFor ?? 0].join(':');
  const sorted = [...rows].sort(
    (a, b) =>
      b.points - a.points ||
      (b.goalDiff ?? 0) - (a.goalDiff ?? 0) ||
      (b.goalsFor ?? 0) - (a.goalsFor ?? 0),
  );
  const buckets: Tally[][] = [];
  for (const row of sorted) {
    const bucket = buckets.at(-1);
    if (bucket && totals(bucket[0]) === totals(row)) bucket.push(row);
    else buckets.push([row]);
  }

  return buckets.flatMap((group) => {
    if (group.length < 2) return group;
    const h2h = seasonFinished ? headToHead(group, results) : null;
    return group.sort((a, b) => {
      const home = h2h?.get(a.teamId);
      const away = h2h?.get(b.teamId);
      const headToHeadOrder = home && away ? away.points - home.points || away.away - home.away : 0;
      return headToHeadOrder || ENGLISH.compare(a.sortName, b.sortName) || a.teamId - b.teamId;
    });
  });
}

function rankEgyptRegularPhase(rows: Tally[], results: MatchResult[]) {
  const awayGoals = new Map<number, number>();
  for (const { awayTeamId, awayScore } of results) {
    awayGoals.set(awayTeamId, (awayGoals.get(awayTeamId) ?? 0) + awayScore);
  }
  // Egyptian Pro League regulations, Article 15.1 (2024/25 and 2025/26).
  // The recorded fixtures do not establish disciplinary totals or a drawing of lots.
  function compare(a: Tally, b: Tally) {
    return (
      b.points - a.points ||
      (b.goalDiff ?? 0) - (a.goalDiff ?? 0) ||
      (b.goalsFor ?? 0) - (a.goalsFor ?? 0) ||
      (awayGoals.get(b.teamId) ?? 0) - (awayGoals.get(a.teamId) ?? 0)
    );
  }
  const sorted = rows.sort(
    (a, b) => compare(a, b) || ENGLISH.compare(a.sortName, b.sortName) || a.teamId - b.teamId,
  );
  let rank = 1;
  return sorted.map((row, index) => {
    const previous = sorted[index - 1];
    if (previous && compare(previous, row) !== 0) rank = index + 1;
    return { ...row, rank };
  });
}

export function buildStandingsTrackerEdition({
  competitionId,
  seasonYear,
  teams,
  fixtures,
  adjustments = [],
  lastCompleteRound = Infinity,
  today,
}: {
  competitionId: number;
  seasonYear: number;
  teams: (TrackerTeam & { sortName?: string })[];
  fixtures: TrackerFixture[];
  adjustments?: TrackerAdjustment[];
  lastCompleteRound?: number;
  today: string;
}): TrackerEdition {
  const table = new Map<number, Tally>(
    teams.map((team) => [
      team.id,
      {
        competitionId,
        seasonYear,
        teamId: team.id,
        sortName: team.sortName ?? team.name,
        groupLabel: '',
        rank: 0,
        played: 0,
        points: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDiff: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        form: null,
        description: null,
        team: null,
      },
    ]),
  );
  const schedule = [...new Map(fixtures.map((fixture) => [fixture.id, fixture])).values()].filter(
    (fixture) =>
      fixture.homeTeamId !== fixture.awayTeamId &&
      table.has(fixture.homeTeamId) &&
      table.has(fixture.awayTeamId),
  );
  const played = schedule
    .filter(isTrackerResult)
    .sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt) || a.id - b.id);
  const egyptArchive = competitionId === 233 && (seasonYear === 2024 || seasonYear === 2025);
  const cutoffByWeek = roundCutoffs(competitionId, seasonYear, schedule);
  const finalRound = cutoffByWeek.at(-1);
  const finalResultDay = played.at(-1)?.day;
  // An earlier round can finish after the final scheduled round. Count these results at
  // the end of the regular phase, where the next scheduled cutoff would ordinarily exist.
  if (egyptArchive && finalRound && finalResultDay && finalResultDay > finalRound.cutoff) {
    finalRound.cutoff = finalResultDay;
  }
  const unresolvedDay = schedule
    .filter(
      (fixture) =>
        !isTrackerResult(fixture) &&
        !NOT_PLAYED.has(fixture.status) &&
        // An explicitly interrupted historical match has no result to apply. It
        // may remain unplayed while subsequent matchweeks are completed.
        !(
          competitionId !== PREMIER_LEAGUE_ID &&
          fixture.day < today &&
          (fixture.status === 'INT' || fixture.status === 'SUSP')
        ),
    )
    .map((fixture) => fixture.day)
    .sort()[0];
  const pointsChanges = [...adjustments].sort((a, b) =>
    a.effectiveDate.localeCompare(b.effectiveDate),
  );
  const weeks: TrackerWeek[] = [];
  let nextMatch = 0;
  let nextAdjustment = 0;
  let previousRanks = new Map<number, number>();
  let lastCutoff = '';

  for (const { number, cutoff } of cutoffByWeek) {
    if (
      number > lastCompleteRound ||
      cutoff > today ||
      (unresolvedDay && cutoff >= unresolvedDay)
    ) {
      break;
    }
    if (cutoff <= lastCutoff) continue;
    const newResults: TrackerResult[] = [];
    while (nextMatch < played.length && played[nextMatch].day <= cutoff) {
      const { id, homeTeamId, awayTeamId, homeScore, awayScore, kickoffAt, href } =
        played[nextMatch++];
      const home = table.get(homeTeamId)!;
      const away = table.get(awayTeamId)!;
      applyResult(home, homeScore, awayScore);
      applyResult(away, awayScore, homeScore);
      newResults.push({ id, homeTeamId, awayTeamId, homeScore, awayScore, kickoffAt, href });
    }
    if (!nextMatch) continue;

    while (
      nextAdjustment < pointsChanges.length &&
      pointsChanges[nextAdjustment].effectiveDate <= cutoff
    ) {
      const change = pointsChanges[nextAdjustment++];
      const team = table.get(change.teamId);
      if (team) team.points += change.points;
    }

    const seasonFinished = nextMatch === teams.length * (teams.length - 1);
    const isPremierLeague = competitionId === PREMIER_LEAGUE_ID;
    const totals = [...table.values()];
    const recorded = played.slice(0, nextMatch);
    const ordered = isPremierLeague
      ? trackerOrder(totals, recorded, seasonFinished)
      : egyptArchive
        ? rankEgyptRegularPhase(totals, recorded)
        : rankProvisionalStandings(
            totals
              .sort((a, b) => ENGLISH.compare(a.sortName, b.sortName) || a.teamId - b.teamId)
              .map((row, index) => ({ ...row, rank: index + 1 })),
            recorded.map(({ status, ...fixture }) => ({ ...fixture, statusCode: status })),
          );
    const rows = ordered.map<TrackerRow>((row, index) => ({
      teamId: row.teamId!,
      rank: egyptArchive ? row.rank : index + 1,
      played: row.played,
      points: row.points,
      goalDifference: row.goalDiff ?? 0,
      previousRank: previousRanks.get(row.teamId!) ?? null,
      zone: isPremierLeague && index >= 17 ? 'relegation' : undefined,
    }));
    weeks.push({ number, cutoff, rows, results: newResults });
    previousRanks = new Map(rows.map(({ teamId, rank }) => [teamId, rank]));
    lastCutoff = cutoff;
  }

  return {
    teams: teams.map(({ id, name, logo }) => ({ id, name, logo })),
    weeks,
  };
}
