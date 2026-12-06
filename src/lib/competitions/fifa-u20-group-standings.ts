import type { FixtureWithTeams, StandingRow } from '@/lib/db/queries';
import type { TeamSnapshot } from '@/lib/db/queries-hydrate';

type GroupFixture = Pick<
  FixtureWithTeams,
  'round' | 'statusCode' | 'homeTeam' | 'awayTeam' | 'homeScore' | 'awayScore'
>;

type VerifiedRow = [country: string, points: number, goalsFor: number, goalsAgainst: number];

// FIFA's Chile 2025 group results and knockout pairings confirm this final order.
// https://www.fifa.com/en/articles/u20-world-cup-match-schedule
// Chile beat Egypt to second on team conduct, and Colombia edged Norway on the same criterion.
// https://www.fifa.com/en/tournaments/mens/u20worldcup/chile-2025/articles/chile-egypt-follow-up
// https://figc.it/media/272403/programma-mondiale-under-20-2025.pdf
const GROUPS: Record<string, VerifiedRow[]> = {
  A: [
    ['JP', 9, 7, 0],
    ['CL', 3, 3, 5],
    ['EG', 3, 3, 5],
    ['NZ', 3, 3, 6],
  ],
  B: [
    ['UA', 7, 5, 3],
    ['PY', 4, 4, 4],
    ['KR', 4, 3, 3],
    ['PA', 1, 4, 6],
  ],
  C: [
    ['MA', 6, 4, 2],
    ['MX', 5, 5, 4],
    ['ES', 4, 3, 4],
    ['BR', 1, 3, 5],
  ],
  D: [
    ['AR', 9, 8, 2],
    ['IT', 4, 3, 3],
    ['AU', 3, 4, 6],
    ['CU', 1, 4, 8],
  ],
  E: [
    ['US', 6, 13, 3],
    ['ZA', 6, 8, 3],
    ['FR', 6, 8, 4],
    ['NC', 0, 1, 20],
  ],
  F: [
    ['CO', 5, 2, 1],
    ['NO', 5, 2, 1],
    ['NG', 4, 4, 4],
    ['SA', 1, 3, 5],
  ],
};

type TeamTotals = {
  team: TeamSnapshot;
  opponents: Set<string>;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
};

export function supportsVerifiedFifaU20GroupStandings(competitionId: number, seasonYear: number) {
  return competitionId === 490 && seasonYear === 2025;
}

export function verifiedFifaU20GroupStandings(
  competitionId: number,
  seasonYear: number,
  fixtures: readonly GroupFixture[],
): StandingRow[] {
  if (!supportsVerifiedFifaU20GroupStandings(competitionId, seasonYear)) return [];

  const groupByCountry = new Map(
    Object.entries(GROUPS).flatMap(([group, rows]) => rows.map(([country]) => [country, group])),
  );
  const totals = new Map<string, TeamTotals>();

  for (const fixture of fixtures) {
    if (!/^group stage\s*-\s*[1-3]$/i.test(fixture.round?.trim() ?? '')) continue;
    const { homeTeam, awayTeam, homeScore, awayScore } = fixture;
    const homeCountry = homeTeam?.countryCode?.toUpperCase();
    const awayCountry = awayTeam?.countryCode?.toUpperCase();
    const group = homeCountry && groupByCountry.get(homeCountry);
    if (
      !homeTeam ||
      !awayTeam ||
      !homeCountry ||
      !awayCountry ||
      !group ||
      group !== groupByCountry.get(awayCountry) ||
      homeCountry === awayCountry ||
      fixture.statusCode !== 'FT' ||
      homeScore == null ||
      awayScore == null ||
      !Number.isSafeInteger(homeScore) ||
      !Number.isSafeInteger(awayScore) ||
      homeScore < 0 ||
      awayScore < 0
    )
      return [];

    const participants = [
      {
        country: homeCountry,
        opponent: awayCountry,
        team: homeTeam,
        scored: homeScore,
        conceded: awayScore,
      },
      {
        country: awayCountry,
        opponent: homeCountry,
        team: awayTeam,
        scored: awayScore,
        conceded: homeScore,
      },
    ];
    for (const { country, opponent, team, scored, conceded } of participants) {
      const row = totals.get(country) ?? {
        team,
        opponents: new Set<string>(),
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
      };
      if (row.team.id !== team.id || row.opponents.has(opponent)) return [];
      row.opponents.add(opponent);
      row.goalsFor += scored;
      row.goalsAgainst += conceded;
      if (scored > conceded) row.won++;
      else if (scored === conceded) row.drawn++;
      else row.lost++;
      totals.set(country, row);
    }
  }

  const standings: StandingRow[] = [];
  for (const [groupLabel, rows] of Object.entries(GROUPS)) {
    for (const [index, [country, points, goalsFor, goalsAgainst]] of rows.entries()) {
      const row = totals.get(country);
      if (
        !row ||
        row.opponents.size !== 3 ||
        3 * row.won + row.drawn !== points ||
        row.goalsFor !== goalsFor ||
        row.goalsAgainst !== goalsAgainst
      )
        return [];
      standings.push({
        competitionId,
        seasonYear,
        groupLabel,
        rank: index + 1,
        teamId: row.team.id,
        team: row.team,
        points,
        played: 3,
        won: row.won,
        drawn: row.drawn,
        lost: row.lost,
        goalsFor,
        goalsAgainst,
        goalDiff: goalsFor - goalsAgainst,
        form: null,
        description: null,
      });
    }
  }
  return standings;
}
