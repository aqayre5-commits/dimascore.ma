import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import type { StandingRow, FixtureWithTeams } from '@/lib/db/queries';
import { SCORED_STATUSES_ARRAY } from '@/lib/match-status';
import { isStandingsFixture, type RankingFixture } from './ranking';

const supportedLeagues = new Set<number>([
  LEAGUE_IDS.BOTOLA_PRO_1,
  LEAGUE_IDS.BOTOLA_2,
  LEAGUE_IDS.ALGERIA_LIGUE_1,
  LEAGUE_IDS.TUNISIA_LIGUE_1,
]);

export function expectedProviderStandingsTeams(competitionId: number): number | null {
  return supportedLeagues.has(competitionId) ? 16 : null;
}

type CompletedFixture = RankingFixture & Pick<FixtureWithTeams, 'id' | 'kickoffAt'>;
const completedStatuses = new Set<string>(SCORED_STATUSES_ARRAY);

export function isConfirmedProviderStandings(
  rows: readonly StandingRow[],
  fixtures: readonly CompletedFixture[],
  competitionId: number,
  seasonYear: number,
  now: number,
  teamCount = expectedProviderStandingsTeams(competitionId),
): boolean {
  const observation = rows[0]?.providerObservedAt;
  return (
    Boolean(observation) &&
    rows.every((row) => row.providerObservedAt === observation) &&
    standingsMatchResults(rows, fixtures, competitionId, seasonYear, now, teamCount)
  );
}

/** Older Botola archives may predate stored snapshot timestamps. Verify their final table against
 * every home and away pairing in the regular season before publishing its rankings. */
export function isConfirmedArchivedBotolaStandings(
  rows: readonly StandingRow[],
  fixtures: readonly CompletedFixture[],
  seasonYear: number,
  now: number,
): boolean {
  return isConfirmedArchivedLeagueStandings(
    rows,
    fixtures,
    LEAGUE_IDS.BOTOLA_PRO_1,
    seasonYear,
    now,
    16,
  );
}

/** Confirm an archive without provider timestamps from a complete regular-season schedule. */
export function isConfirmedArchivedLeagueStandings(
  rows: readonly StandingRow[],
  fixtures: readonly CompletedFixture[],
  competitionId: number,
  seasonYear: number,
  now: number,
  teamCount: number,
): boolean {
  return standingsMatchResults(rows, fixtures, competitionId, seasonYear, now, teamCount, true);
}

function standingsMatchResults(
  rows: readonly StandingRow[],
  fixtures: readonly CompletedFixture[],
  competitionId: number,
  seasonYear: number,
  now: number,
  expectedTeams: number | null,
  requireCompleteSchedule = false,
): boolean {
  if (expectedTeams == null || expectedTeams < 2 || rows.length !== expectedTeams) return false;

  const totals = new Map<
    number,
    {
      played: number;
      won: number;
      drawn: number;
      lost: number;
      goalsFor: number;
      goalsAgainst: number;
    }
  >();
  const ranks = new Set<number>();
  for (const row of rows) {
    if (
      row.teamId == null ||
      !row.team?.slug ||
      row.provisional ||
      totals.has(row.teamId) ||
      ranks.has(row.rank) ||
      !Number.isSafeInteger(row.rank) ||
      row.rank < 1 ||
      row.rank > expectedTeams
    )
      return false;
    ranks.add(row.rank);
    totals.set(row.teamId, { played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 });
  }

  const finished = new Set<number>();
  const homeAwayPairs = requireCompleteSchedule ? new Set<string>() : null;
  for (const fixture of fixtures) {
    if (
      !completedStatuses.has(fixture.statusCode) ||
      !isStandingsFixture(competitionId, seasonYear, fixture.round) ||
      finished.has(fixture.id)
    )
      continue;
    const kickoff = new Date(fixture.kickoffAt).getTime();
    if (
      !Number.isFinite(kickoff) ||
      kickoff > now ||
      fixture.homeTeamId == null ||
      fixture.awayTeamId == null ||
      fixture.homeScore == null ||
      fixture.awayScore == null ||
      fixture.homeTeamId === fixture.awayTeamId
    )
      return false;
    if (homeAwayPairs) {
      const pairing = `${fixture.homeTeamId}:${fixture.awayTeamId}`;
      if (homeAwayPairs.has(pairing)) return false;
      homeAwayPairs.add(pairing);
    }
    for (const [teamId, score, opponentScore] of [
      [fixture.homeTeamId, fixture.homeScore, fixture.awayScore],
      [fixture.awayTeamId, fixture.awayScore, fixture.homeScore],
    ]) {
      const team = totals.get(teamId);
      if (!team) return false;
      team.played++;
      team.goalsFor += score;
      team.goalsAgainst += opponentScore;
      team[score > opponentScore ? 'won' : score === opponentScore ? 'drawn' : 'lost']++;
    }
    finished.add(fixture.id);
  }
  return (
    finished.size > 0 &&
    (!homeAwayPairs || homeAwayPairs.size === expectedTeams * (expectedTeams - 1)) &&
    rows.every((row) => {
      const team = totals.get(row.teamId!)!;
      // Points and tie-breaks stay with the provider, including official deductions.
      return (
        row.played === team.played &&
        row.won === team.won &&
        row.drawn === team.drawn &&
        row.lost === team.lost &&
        row.goalsFor === team.goalsFor &&
        row.goalsAgainst === team.goalsAgainst
      );
    })
  );
}
