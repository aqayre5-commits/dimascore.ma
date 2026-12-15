import { describe, expect, it } from 'vitest';
import { verifiedFifaU20GroupStandings } from '@/lib/competitions/fifa-u20-group-standings';
import type { TeamSnapshot } from '@/lib/db/queries-hydrate';
import { competitionRoundSlugs } from '@/lib/seo/competition-rounds';

const groups = [
  'JP2EG0 CL2NZ1 EG1NZ2 CL0JP2 NZ0JP3 EG2CL1',
  'KR1UA2 PY3PA2 PA1UA1 KR0PY0 UA2PY1 PA1KR2',
  'MA2ES0 BR2MX2 ES2MX2 BR1MA2 ES1BR0 MX1MA0',
  'IT1AU0 CU1AR3 IT2CU2 AR4AU1 AR1IT0 AU3CU1',
  'FR2ZA1 US9NC1 US3FR0 ZA5NC0 ZA2US1 NC0FR6',
  'NO1NG0 CO1SA0 CO0NO0 NG3SA2 SA1NO1 NG1CO1',
];

const teams = new Map<string, TeamSnapshot>();
function team(countryCode: string): TeamSnapshot {
  const current = teams.get(countryCode);
  if (current) return current;
  const snapshot = {
    id: teams.size + 1,
    name: { en: countryCode },
    slug: countryCode.toLowerCase(),
    countryCode,
    code: null,
    logoUrl: null,
    shortName: {},
    isNational: true,
  };
  teams.set(countryCode, snapshot);
  return snapshot;
}

const fixtures = groups.flatMap((group) =>
  group.split(' ').map(([h1, h2, homeScore, a1, a2, awayScore], index) => ({
    round: `Group Stage - ${Math.floor(index / 2) + 1}`,
    statusCode: 'FT',
    homeTeam: team(h1 + h2),
    awayTeam: team(a1 + a2),
    homeScore: Number(homeScore),
    awayScore: Number(awayScore),
  })),
);

describe('verified FIFA U-20 World Cup archive standings', () => {
  it('uses all 36 results and preserves official fair-play and mini-table orders', () => {
    const rows = verifiedFifaU20GroupStandings(490, 2025, fixtures);
    const order = (group: string) =>
      rows.filter((row) => row.groupLabel === group).map((row) => row.team?.countryCode);
    expect(rows).toHaveLength(24);
    expect(order('A')).toEqual(['JP', 'CL', 'EG', 'NZ']);
    expect(order('E')).toEqual(['US', 'ZA', 'FR', 'NC']);
    expect(order('F')).toEqual(['CO', 'NO', 'NG', 'SA']);
    expect(rows.find((row) => row.team?.countryCode === 'MA')).toMatchObject({
      groupLabel: 'C',
      rank: 1,
      played: 3,
      won: 2,
      lost: 1,
      points: 6,
      goalDiff: 2,
    });
  });

  it('refuses incomplete, conflicting, duplicate or other-edition results', () => {
    const corrected = [{ ...fixtures[0], awayScore: 1 }, ...fixtures.slice(1)];
    expect(verifiedFifaU20GroupStandings(490, 2025, corrected)).toEqual([]);
    expect(verifiedFifaU20GroupStandings(490, 2025, [...fixtures, fixtures[0]])).toEqual([]);
    expect(verifiedFifaU20GroupStandings(490, 2025, fixtures.slice(1))).toEqual([]);
    expect(verifiedFifaU20GroupStandings(490, 2027, fixtures)).toEqual([]);
    expect(verifiedFifaU20GroupStandings(538, 2025, fixtures)).toEqual([]);
  });

  it('makes the six verified group tables and best-thirds stage available as round URLs', () => {
    const groupLabels = verifiedFifaU20GroupStandings(490, 2025, fixtures).map(
      (row) => row.groupLabel,
    );
    const { available, indexable } = competitionRoundSlugs(490, 2025, {
      type: 'Cup',
      rounds: [],
      groupLabels,
    });
    for (const slug of [
      'group-a',
      'group-b',
      'group-c',
      'group-d',
      'group-e',
      'group-f',
      'best-thirds',
    ]) {
      expect(available.has(slug)).toBe(true);
      expect(indexable.has(slug)).toBe(false);
    }
  });
});
