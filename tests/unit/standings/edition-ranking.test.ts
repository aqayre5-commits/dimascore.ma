import { describe, expect, it } from 'vitest';
import type { FixtureWithTeams, StandingRow } from '@/lib/db/queries';
import { rankProvisionalStandings, type RankingFixture } from '@/lib/standings/ranking';
import { isConfirmedProviderStandings } from '@/lib/standings/provider-snapshot';
import { applyComputedStandings } from '@/lib/standings/compute';
import { overlayLiveStandings } from '@/lib/standings/overlay-live';
import { buildGroups, knockoutPath, rankThirds } from '@/lib/competitions/group-stage';
import { getCompetitionFormat } from '@/lib/competitions/formats';
import { buildCupRounds, cupTieWinner } from '@/lib/competitions/domestic-ties';

function row(
  teamId: number,
  competitionId: number,
  seasonYear: number,
  extra: Partial<StandingRow> = {},
): StandingRow {
  return {
    teamId,
    competitionId,
    seasonYear,
    groupLabel: 'A',
    rank: teamId,
    points: 6,
    played: 3,
    won: 2,
    drawn: 0,
    lost: 1,
    goalsFor: 6,
    goalsAgainst: 4,
    goalDiff: 2,
    form: null,
    description: null,
    team: null,
    ...extra,
  };
}
function game(
  id: number,
  h: number,
  a: number,
  hs: number,
  as: number,
  round = 'Group Stage - 1',
): RankingFixture {
  return {
    id,
    homeTeamId: h,
    awayTeamId: a,
    homeScore: hs,
    awayScore: as,
    round,
    statusCode: 'FT',
  };
}
const ranks = (rows: StandingRow[]) => rows.map((r) => [r.teamId, r.rank, r.rankEnd]);

describe('verified ranking rules', () => {
  it('orders the same tie differently in Qatar 2022 and World Cup 2026', () => {
    const scores = [game(1, 1, 2, 0, 1)];
    const table = (year: number) => [
      row(1, 1, year, { goalDiff: 5 }),
      row(2, 1, year, { goalDiff: 2 }),
    ];
    expect(ranks(rankProvisionalStandings(table(2022), scores))).toEqual([
      [1, 1, 1],
      [2, 2, 2],
    ]);
    expect(ranks(rankProvisionalStandings(table(2026), scores))).toEqual([
      [2, 1, 1],
      [1, 2, 2],
    ]);
  });

  it('reapplies FIFA 2026 head-to-head when a mini-table separates one team', () => {
    const rows = [row(1, 1, 2026), row(2, 1, 2026), row(3, 1, 2026, { goalDiff: 20 })];
    const evidence = [game(1, 1, 2, 1, 0), game(2, 2, 3, 2, 1), game(3, 3, 1, 2, 1)];
    expect(rankProvisionalStandings(rows, evidence).map((r) => r.teamId)).toEqual([3, 1, 2]);
  });

  it('uses both Botola legs for a two-team tie and overall difference for three', () => {
    const table = [row(1, 200, 2026, { goalDiff: 8 }), row(2, 200, 2026)];
    const first = game(1, 2, 1, 2, 0, 'Regular Season - 4');
    const second = game(2, 1, 2, 1, 0, 'Regular Season - 19');
    expect(ranks(rankProvisionalStandings(table, [first]))).toEqual([
      [1, 1, 2],
      [2, 1, 2],
    ]);
    expect(rankProvisionalStandings(table, [first, second]).map((r) => r.teamId)).toEqual([2, 1]);
    expect(
      rankProvisionalStandings(
        [...table, row(3, 200, 2026, { goalDiff: 11 })],
        [first, second],
      ).map((r) => r.teamId),
    ).toEqual([3, 1, 2]);
  });

  it('uses the AFCON head-to-head result before overall goal difference', () => {
    const table = [row(1, 6, 2025, { goalDiff: 8 }), row(2, 6, 2025)];
    expect(rankProvisionalStandings(table, [game(1, 1, 2, 0, 1)]).map((r) => r.teamId)).toEqual([
      2, 1,
    ]);
  });

  it('uses CAF club away goals in a two-team direct tie and ignores a third knockout game', () => {
    const table = [row(1, 12, 2026, { goalDiff: 8 }), row(2, 12, 2026)];
    expect(
      rankProvisionalStandings(table, [
        game(1, 1, 2, 2, 1),
        game(2, 2, 1, 1, 0),
        game(3, 1, 2, 5, 0, 'Final'),
      ]).map((r) => r.teamId),
    ).toEqual([2, 1]);
  });

  it.each([61, 135, 140])(
    'uses direct results at the appropriate stage for league %s',
    (competition) => {
      const table = [row(1, competition, 2025, { goalsFor: 8 }), row(2, competition, 2025)];
      const wins = [
        game(1, 2, 1, 2, 0, 'Regular Season - 1'),
        game(2, 1, 2, 1, 0, 'Regular Season - 20'),
      ];
      expect(rankProvisionalStandings(table, wins).map((r) => r.teamId)).toEqual([2, 1]);
    },
  );

  it('uses La Liga overall goal difference until both direct games are final', () => {
    const table = [
      ...[1, 2, 3, 4].map((teamId) => row(teamId, 140, 2026, { points: 30 - teamId })),
      row(5, 140, 2026, { points: 22, goalDiff: 0 }),
      row(6, 140, 2026, { points: 22, goalDiff: -6 }),
    ];
    const firstLeg = game(1, 6, 5, 2, 0, 'Regular Season - 5');
    const returnLeg = game(2, 5, 6, 1, 0, 'Regular Season - 24');
    expect(
      ranks(rankProvisionalStandings(table, [firstLeg, { ...returnLeg, statusCode: '2H' }])).slice(
        -2,
      ),
    ).toEqual([
      [5, 5, 5],
      [6, 6, 6],
    ]);
    expect(ranks(rankProvisionalStandings(table, [firstLeg, returnLeg])).slice(-2)).toEqual([
      [6, 5, 5],
      [5, 6, 6],
    ]);
  });

  it('uses goals scored for an incomplete La Liga tie and keeps indistinguishable ranks shared', () => {
    const moreGoals = row(2, 140, 2026, { goalsFor: 8 });
    expect(ranks(rankProvisionalStandings([row(1, 140, 2026), moreGoals], []))).toEqual([
      [2, 1, 1],
      [1, 2, 2],
    ]);
    expect(ranks(rankProvisionalStandings([row(1, 140, 2026), row(2, 140, 2026)], []))).toEqual([
      [1, 1, 2],
      [2, 1, 2],
    ]);
  });

  it('uses overall goal difference and goals in Serie A until direct fixtures are recorded', () => {
    const table = [row(1, 135, 2026), row(2, 135, 2026, { goalDiff: 4 })];
    const firstLeg = game(1, 1, 2, 2, 0, 'Regular Season - 5');
    const returnLeg = game(2, 2, 1, 1, 0, 'Regular Season - 24');
    expect(ranks(rankProvisionalStandings(table, [firstLeg]))).toEqual([
      [2, 1, 1],
      [1, 2, 2],
    ]);
    expect(
      rankProvisionalStandings(table, [firstLeg, returnLeg]).map(({ teamId }) => teamId),
    ).toEqual([1, 2]);
    expect(
      rankProvisionalStandings([row(1, 135, 2026), row(2, 135, 2026, { goalsFor: 8 })], []).map(
        ({ teamId }) => teamId,
      ),
    ).toEqual([2, 1]);
  });

  it('uses scoring and win totals before an incomplete Ligue 1 or Botola tie', () => {
    for (const competitionId of [61, 200, 201]) {
      const table = [row(1, competitionId, 2026), row(2, competitionId, 2026, { goalsFor: 8 })];
      const firstLeg = game(1, 1, 2, 2, 0, 'Regular Season - 5');
      expect(ranks(rankProvisionalStandings(table, [firstLeg]))).toEqual([
        [2, 1, 1],
        [1, 2, 2],
      ]);
    }
  });

  it('keeps a Bundesliga tie shared when both overall measures and a direct result remain unresolved', () => {
    const table = [row(1, 78, 2026), row(2, 78, 2026)];
    const firstLeg = game(1, 1, 2, 2, 0, 'Regular Season - 5');
    const returnLeg = { ...game(2, 2, 1, 1, 0, 'Regular Season - 24'), statusCode: '2H' };
    expect(ranks(rankProvisionalStandings(table, [firstLeg, returnLeg]))).toEqual([
      [1, 1, 2],
      [2, 1, 2],
    ]);
    expect(ranks(rankProvisionalStandings([table[0], { ...table[1], goalDiff: 4 }], []))).toEqual([
      [2, 1, 1],
      [1, 2, 2],
    ]);
  });

  it('uses UEFA away goals, shares equal live ranks and keeps unknown criteria unresolved', () => {
    const table = [row(1, 2, 2026, { played: 1 }), row(2, 2, 2026, { played: 1 })];
    const noGoals = game(1, 1, 2, 0, 0, 'League Stage - 1');
    const goals = game(1, 1, 2, 1, 1, 'League Stage - 1');
    expect(rankProvisionalStandings(table, [goals]).map((r) => r.teamId)).toEqual([2, 1]);
    expect(ranks(rankProvisionalStandings(table, [noGoals]))).toEqual([
      [1, 1, 2],
      [2, 1, 2],
    ]);
    expect(ranks(rankProvisionalStandings(table, []))).toEqual([
      [1, 1, 2],
      [2, 1, 2],
    ]);
  });

  it('uses known overall totals to order provisional ties without assigning official ranks', () => {
    const table = [
      row(1, 6, 2025, { goalDiff: 0 }),
      row(2, 6, 2025, { goalDiff: 3 }),
      row(3, 6, 2025, { goalDiff: 3, goalsFor: 8 }),
    ];
    expect(ranks(rankProvisionalStandings(table, []))).toEqual([
      [3, 1, 3],
      [2, 1, 3],
      [1, 1, 3],
    ]);
  });
});

describe('Tunisian Ligue 1', () => {
  it('orders Club Africain fifth and CA Bizertin sixth while their official tie is unresolved', () => {
    const table = [
      ...[1, 2, 3, 4].map((teamId) => row(teamId, 202, 2026, { points: 22 - teamId })),
      row(981, 202, 2026, { rank: 5, points: 14, played: 9, goalDiff: 1, goalsFor: null }),
      row(988, 202, 2026, { rank: 5, points: 14, played: 8, goalDiff: 2, goalsFor: null }),
    ];
    const firstLeg = game(1, 981, 988, 1, 0, 'Regular Season - 6');
    const pendingReturnLeg = {
      ...game(2, 988, 981, 0, 0, 'Regular Season - 21'),
      statusCode: '2H',
    };
    const reconciled = applyComputedStandings(
      table,
      [firstLeg, pendingReturnLeg].map((f) => ({ ...f, seasonYear: 2026 })),
      2026,
    );
    expect(ranks(reconciled).slice(4)).toEqual([
      [988, 5, 6],
      [981, 5, 6],
    ]);
    expect(
      reconciled.slice(4).map(({ points, played, goalDiff }) => [points, played, goalDiff]),
    ).toEqual([
      [14, 8, 2],
      [14, 9, 1],
    ]);
  });

  it('uses completed direct points, then aggregate difference without away goals', () => {
    const table = [row(1, 202, 2026, { goalDiff: 8 }), row(2, 202, 2026)];
    const firstLeg = game(1, 2, 1, 2, 1, 'Regular Season - 5');
    const returnLeg = game(2, 1, 2, 3, 2, 'Regular Season - 20');
    const knockout = game(3, 1, 2, 4, 0, 'Final');
    expect(ranks(rankProvisionalStandings(table, [firstLeg, returnLeg, knockout]))).toEqual([
      [1, 1, 2],
      [2, 1, 2],
    ]);
    expect(
      ranks(rankProvisionalStandings(table, [firstLeg, { ...returnLeg, awayScore: 0 }])),
    ).toEqual([
      [1, 1, 1],
      [2, 2, 2],
    ]);
    expect(
      ranks(rankProvisionalStandings(table, [firstLeg, { ...returnLeg, homeScore: 2 }])),
    ).toEqual([
      [2, 1, 1],
      [1, 2, 2],
    ]);
  });

  it.each([
    ['goal difference', 0, 0, 1, 0],
    ['goals scored', 1, 0, 2, 1],
  ] as const)('uses verified first-leg %s ahead of full-season totals', (_, h1, a1, h2, a2) => {
    const table = [
      row(1, 202, 2026, { points: 30, goalDiff: 8 }),
      row(2, 202, 2026, { points: 30 }),
      ...Array.from({ length: 14 }, (_, index) => row(index + 3, 202, 2026, { points: index })),
    ];
    const schedule = [
      game(1, 1, 2, 0, 0, 'Regular Season - 1'),
      game(2, 2, 1, 0, 0, 'Regular Season - 16'),
      ...Array.from({ length: 14 }, (_, index) => [
        game(3 + index * 2, 1, index + 3, 0, 0, `Regular Season - ${index + 2}`),
        game(4 + index * 2, 2, ((index + 1) % 14) + 3, 0, 0, `Regular Season - ${index + 2}`),
      ]).flat(),
    ];
    schedule[2] = { ...schedule[2], homeScore: h1, awayScore: a1 };
    schedule[3] = { ...schedule[3], homeScore: h2, awayScore: a2 };
    expect(ranks(rankProvisionalStandings(table, schedule)).slice(0, 2)).toEqual([
      [2, 1, 1],
      [1, 2, 2],
    ]);
    expect(ranks(rankProvisionalStandings(table, schedule.slice(0, -1))).slice(0, 2)).toEqual([
      [1, 1, 2],
      [2, 1, 2],
    ]);
  });
});

describe('stage and archive isolation', () => {
  it('keeps provider rank when covered and omits knockout games from a fallback or overlay', () => {
    const table = [row(1, 1, 2026), row(2, 1, 2026)];
    const final = game(5, 1, 2, 6, 0, 'Final');
    const computed = applyComputedStandings(table, [{ ...final, seasonYear: 2026 }], 2026);
    expect(computed).toEqual(table);
    expect(overlayLiveStandings(table, [{ ...final, statusCode: '2H' }]).rows).toBe(table);
    expect(
      overlayLiveStandings(table, [{ ...game(6, 1, 2, 0, 0), statusCode: '2H', seasonYear: 2022 }])
        .rows,
    ).toBe(table);
  });

  it('keeps a deduction and ignores duplicate finals when rebuilding a lagging group', () => {
    const table = [
      row(1, 1, 2026, {
        played: 1,
        won: 1,
        drawn: 0,
        points: 2,
        providerObservedAt: '2026-12-12T08:00:00.000Z',
      }),
      row(2, 1, 2026, { played: 1, won: 0, drawn: 0, points: 0 }),
      row(3, 1, 2026, { played: 0, won: 0, drawn: 0, points: 0 }),
    ];
    const f = { ...game(2, 1, 3, 2, 0), seasonYear: 2026 };
    const rebuilt = applyComputedStandings(
      table,
      [{ ...game(1, 1, 2, 1, 0), seasonYear: 2026 }, f, f],
      2026,
    );
    expect(rebuilt[0]).toMatchObject({ teamId: 1, points: 5, played: 2, provisional: true });
    expect(rebuilt[0]).not.toHaveProperty('providerObservedAt');
    expect(table[0].providerObservedAt).toBe('2026-12-12T08:00:00.000Z');
  });

  it('repairs an impossible stored league rank without overriding points or provider tie-breaks', () => {
    const table = [
      row(1, 135, 2026, { rank: 1, points: 35 }),
      row(2, 135, 2026, { rank: 2, points: 30, won: 10, drawn: 2 }),
      row(3, 135, 2026, { rank: 2, points: 29, goalDiff: 4 }),
      row(4, 135, 2026, { rank: 4, points: 29, goalDiff: 6 }),
      row(5, 135, 2026, { rank: 5, points: 25 }),
      row(6, 135, 2026, { rank: 5, points: 25 }),
    ];
    const repaired = applyComputedStandings(table, [], 2026);
    expect(ranks(repaired)).toEqual([
      [1, 1, 1],
      [2, 2, 2],
      [3, 3, 3],
      [4, 4, 4],
      [5, 5, 6],
      [6, 5, 6],
    ]);
    expect(repaired.map(({ points }) => points)).toEqual([35, 30, 29, 29, 25, 25]);
    expect(repaired[1]).toMatchObject({ points: 30, won: 10, drawn: 2, provisional: true });
    expect(
      applyComputedStandings(
        table.map((r, i) => ({ ...r, rank: i + 1 })),
        [],
        2026,
      ),
    ).toEqual(table.map((r, i) => ({ ...r, rank: i + 1 })));
  });

  it('withholds an unresolved best-third qualification cut', () => {
    const rows = ['A', 'B', 'C'].map((groupLabel, i) =>
      row(i + 1, 1, 2026, { groupLabel, rank: 3, points: i === 0 ? 5 : 4 }),
    );
    expect(
      rankThirds(buildGroups(rows), 2).map(({ rank, qualifies }) => [rank, qualifies]),
    ).toEqual([
      [1, true],
      [2, false],
      [2, false],
    ]);
  });

  it('keeps Qatar at 16 qualifiers, 2026 at 32, and the archived UWCL league-phase bands', () => {
    expect(knockoutPath([], getCompetitionFormat(1, 2022))[0]).toBe('round-of-16');
    expect(knockoutPath([], getCompetitionFormat(1, 2026))[0]).toBe('round-of-32');
    expect(
      getCompetitionFormat(525, 2025)?.tableRules?.map((band) => [band.from, band.to]),
    ).toEqual([
      [1, 4],
      [5, 12],
      [13, 18],
    ]);
    expect(getCompetitionFormat(2, 2023)?.leaguePhase).toBeUndefined();
  });
});

describe('knockout results', () => {
  const fixture = (
    id: number,
    round: string,
    h: number,
    a: number,
    hs: number,
    as: number,
    pen: [number, number] | null = null,
  ) =>
    ({
      ...game(id, h, a, hs, as, round),
      kickoffAt: new Date(2026, 4, id),
      statusCode: pen ? 'PEN' : 'FT',
      homeScorePen: pen?.[0] ?? null,
      awayScorePen: pen?.[1] ?? null,
    }) as FixtureWithTeams;

  it('keeps one UEFA tie and two dated fixtures, waits for the second leg and uses its shootout', () => {
    const one = fixture(1, 'Semi-finals', 1, 2, 2, 1);
    const two = fixture(8, 'Semi-finals', 2, 1, 1, 0, [3, 4]);
    expect(cupTieWinner(buildCupRounds(2, 2026, [one])[0].ties[0])).toBeNull();
    const [round] = buildCupRounds(2, 2026, [two, one]);
    expect(round.ties).toHaveLength(1);
    expect(round.fixtures.map((f) => f.id)).toEqual([1, 8]);
    expect(cupTieWinner(round.ties[0])).toBe(1);
  });

  it('decides a single UEFA final by shootout and an archived CAF tie by away goals', () => {
    const [final] = buildCupRounds(2, 2026, [fixture(12, 'Final', 1, 2, 1, 1, [3, 4])]);
    expect(final.twoLegged).toBe(false);
    expect(cupTieWinner(final.ties[0])).toBe(2);
    const [caf] = buildCupRounds(12, 2025, [
      fixture(1, 'Final', 1, 2, 2, 1),
      fixture(8, 'Final', 2, 1, 1, 0),
    ]);
    expect(caf.twoLegged).toBe(true);
    expect(cupTieWinner(caf.ties[0])).toBe(2);
  });
});

describe('confirmed provider standings', () => {
  it('requires one complete provider observation reconciled to final league fixtures', () => {
    const now = Date.parse('2026-12-13T12:00:00Z');
    const kickoffAt = new Date('2026-12-12T12:00:00Z');
    const fixtures = Array.from({ length: 8 }, (_, i) => ({
      ...game(i + 1, i * 2 + 1, i * 2 + 2, 2, 0, 'Regular Season - 1'),
      id: i + 1,
      kickoffAt,
    }));
    const rows = Array.from({ length: 16 }, (_, i) => {
      const id = i + 1;
      const win = i % 2 === 0;
      return row(id, 186, 2026, {
        providerObservedAt: new Date(now).toISOString(),
        played: 1,
        won: win ? 1 : 0,
        drawn: 0,
        lost: win ? 0 : 1,
        goalsFor: win ? 2 : 0,
        goalsAgainst: win ? 0 : 2,
        points: win ? 2 : 0,
        team: {
          id,
          slug: `club-${id}`,
          name: {},
          shortName: {},
          code: null,
          countryCode: 'DZ',
          logoUrl: null,
          isNational: false,
        },
      });
    });
    expect(isConfirmedProviderStandings(rows, fixtures, 186, 2026, now)).toBe(true);
    expect(isConfirmedProviderStandings(rows, [...fixtures, fixtures[0]], 186, 2026, now)).toBe(
      true,
    );
    expect(
      isConfirmedProviderStandings(
        [{ ...rows[0], providerObservedAt: undefined }, ...rows.slice(1)],
        fixtures,
        186,
        2026,
        now,
      ),
    ).toBe(false);
    expect(isConfirmedProviderStandings(rows, fixtures.slice(1), 186, 2026, now)).toBe(false);
    expect(
      isConfirmedProviderStandings(
        rows,
        [{ ...fixtures[0], kickoffAt: new Date(now + 1) }, ...fixtures.slice(1)],
        186,
        2026,
        now,
      ),
    ).toBe(false);
  });
});
