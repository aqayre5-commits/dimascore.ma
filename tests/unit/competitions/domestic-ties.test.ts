import { describe, expect, it } from 'vitest';
import {
  buildCupRounds,
  cupTieWinner,
  defaultCupRound,
  fixtureLegLabel,
  canonicalUefaRound,
  isQualifyingRound,
  leaguePhaseMatchday,
} from '@/lib/competitions/domestic-ties';
import type { FixtureWithTeams } from '@/lib/db/queries';

function fx(
  id: number,
  round: string,
  home: number,
  away: number,
  kickoff: string,
  score?: [number, number],
): FixtureWithTeams {
  return {
    id,
    round,
    roundNumber: null,
    kickoffAt: new Date(kickoff),
    statusCode: score ? 'FT' : 'NS',
    homeTeamId: home,
    awayTeamId: away,
    homeScore: score ? score[0] : null,
    awayScore: score ? score[1] : null,
    homeScoreHt: null,
    awayScoreHt: null,
    homeScorePen: null,
    awayScorePen: null,
    venueId: null,
    homeTeam: null,
    awayTeam: null,
    venue: null,
  };
}

describe('buildCupRounds', () => {
  it('treats Copa del Rey semi-finals as two-legged ties', () => {
    const rounds = buildCupRounds(143, 2025, [
      fx(1, 'Semi-finals', 10, 20, '2025-02-25T20:00:00Z'),
      fx(2, 'Semi-finals', 20, 10, '2025-04-01T19:00:00Z'),
      fx(3, 'Final', 10, 30, '2025-04-26T19:00:00Z'),
    ]);
    const semis = rounds.find((r) => r.slug === 'semi-finals');
    expect(semis?.twoLegged).toBe(true);
    expect(semis?.ties).toHaveLength(1);
    expect(semis?.ties[0].fixtures.map((f) => f.id)).toEqual([1, 2]);
    const final = rounds.find((r) => r.slug === 'final');
    expect(final?.twoLegged).toBe(false);
  });

  it('keeps FA Cup ties as single matches', () => {
    const rounds = buildCupRounds(45, 2025, [
      fx(1, 'Semi-finals', 1, 2, '2025-04-26T16:00:00Z', [1, 0]),
    ]);
    expect(rounds[0].twoLegged).toBe(false);
    expect(rounds[0].ties[0].fixtures).toHaveLength(1);
  });

  it('groups unverified Coupe du Trône names under Earlier rounds', () => {
    const rounds = buildCupRounds(822, 2025, [
      fx(1, 'Regional 1', 1, 2, '2025-09-01T00:00:00Z'),
      fx(2, 'Quarter-finals', 1, 3, '2026-03-01T00:00:00Z'),
    ]);
    expect(rounds[0].slug).toBe('earlier-rounds');
    expect(rounds[0].fixtures).toHaveLength(1);
    expect(rounds.some((r) => r.slug === 'quarter-finals')).toBe(true);
  });

  it('picks a live or upcoming round as the default', () => {
    const now = new Date('2025-03-01T12:00:00Z');
    const rounds = buildCupRounds(143, 2025, [
      fx(1, 'Quarter-finals', 1, 2, '2025-02-06T00:00:00Z', [0, 5]),
      fx(2, 'Semi-finals', 3, 4, '2025-04-01T00:00:00Z'),
    ]);
    expect(defaultCupRound(rounds, now)?.slug).toBe('semi-finals');
  });

  it('labels a second fixture in a single-leg tie as a replay', () => {
    const rounds = buildCupRounds(45, 2025, [
      fx(1, 'Third Round', 1, 2, '2026-01-10T15:00:00Z', [1, 1]),
      fx(2, 'Third Round', 2, 1, '2026-01-21T19:45:00Z', [2, 0]),
    ]);
    const tie = rounds[0].ties[0];
    expect(fixtureLegLabel(tie, tie.fixtures[0])).toBe(null);
    expect(fixtureLegLabel(tie, tie.fixtures[1])).toBe('replay');
  });

  it('labels first and second legs of a two-legged UEFA tie', () => {
    const rounds = buildCupRounds(2, 2025, [
      fx(1, 'Round of 16', 1, 2, '2026-03-10T20:00:00Z', [1, 0]),
      fx(2, 'Round of 16', 2, 1, '2026-03-17T20:00:00Z', [0, 0]),
    ]);
    const tie = rounds[0].ties[0];
    expect(tie.twoLegged).toBe(true);
    expect(fixtureLegLabel(tie, tie.fixtures[0])).toBe('first');
    expect(fixtureLegLabel(tie, tie.fixtures[1])).toBe('second');
  });

  it('labels a lone scheduled match in a two-legged round as the first leg', () => {
    const rounds = buildCupRounds(2, 2026, [fx(1, 'Round of 16', 1, 2, '2027-03-10T20:00:00Z')]);
    const tie = rounds[0].ties[0];
    expect(tie.twoLegged).toBe(true);
    expect(fixtureLegLabel(tie, tie.fixtures[0])).toBe('first');
  });
});

describe('2027 AFCON U23 qualifiers', () => {
  it('names the three qualifying rounds, uses away goals and recognizes the return leg', () => {
    const rounds = buildCupRounds(1015, 2027, [
      fx(1, 'Quarter-finals', 1, 2, '2026-09-29T16:00:00Z', [2, 1]),
      fx(2, 'Semi-finals', 3, 4, '2026-11-11T16:00:00Z', [2, 1]),
      fx(3, 'Semi-finals', 4, 3, '2026-11-17T16:00:00Z', [1, 0]),
      fx(1651060, 'Final', 5, 6, '2027-03-22T16:00:00Z'),
      fx(1651066, 'Final', 6, 5, '2027-03-30T15:00:00Z'),
    ]);
    expect(rounds.map((round) => round.slug)).toEqual([
      '1st-qualifying-round',
      '2nd-qualifying-round',
      '3rd-qualifying-round',
    ]);
    expect(rounds.every((round) => round.twoLegged)).toBe(true);
    expect(cupTieWinner(rounds[0].ties[0])).toBeNull();
    expect(cupTieWinner(rounds[1].ties[0])).toBe(4);
    const marchTie = rounds[2].ties[0];
    expect(fixtureLegLabel(marchTie, marchTie.fixtures[1])).toBe('second');
    expect(cupTieWinner(marchTie)).toBeNull();
    expect(buildCupRounds(1015, 2023, [rounds[2].fixtures[0]])[0].slug).toBe('final');
  });
});

describe('UEFA league-phase cups', () => {
  it('orders qualifying, league-phase matchdays, then knockout rounds', () => {
    const rounds = buildCupRounds(2, 2026, [
      fx(1, 'Final', 1, 2, '2027-06-05T19:00:00Z'),
      fx(2, 'Round of 16', 1, 3, '2027-03-09T20:00:00Z'),
      fx(3, 'Knockout Round Play-offs', 4, 5, '2027-02-16T20:00:00Z'),
      fx(4, 'Knockout Round Play-offs', 5, 4, '2027-02-24T20:00:00Z'),
      fx(5, 'League Stage - 2', 6, 7, '2026-10-01T19:00:00Z'),
      fx(6, 'League Stage - 1', 7, 8, '2026-09-16T19:00:00Z'),
      fx(7, 'Play-offs', 9, 10, '2026-08-19T19:00:00Z'),
      fx(8, '3rd Qualifying Round', 9, 11, '2026-08-05T19:00:00Z'),
      fx(9, '1st Qualifying Round', 12, 13, '2026-07-08T19:00:00Z'),
    ]);
    expect(rounds.map((r) => r.slug)).toEqual([
      '1st-qualifying-round',
      '3rd-qualifying-round',
      'play-offs',
      'league-stage-1',
      'league-stage-2',
      'knockout-play-offs',
      'round-of-16',
      'final',
    ]);
    const po = rounds.find((r) => r.slug === 'knockout-play-offs')!;
    expect(po.twoLegged).toBe(true);
    expect(po.ties).toHaveLength(1);
  });

  it('reads the matchday from a league-phase round label', () => {
    expect(leaguePhaseMatchday('League Stage - 5')).toBe(5);
    expect(leaguePhaseMatchday('Round of 16')).toBeNull();
    expect(isQualifyingRound('2nd Qualifying Round')).toBe(true);
    expect(isQualifyingRound('Semi-finals')).toBe(false);
  });
});

describe('knockout play-offs naming', () => {
  it('names the 2025/26 "Round of 32" and the older "Knockout Round Play-offs" the same stage', () => {
    for (const label of ['Round of 32', 'Knockout Round Play-offs', 'Knockout Play-offs']) {
      expect(canonicalUefaRound(label)).toBe('Knockout play-offs');
    }
    expect(canonicalUefaRound('Round of 16')).toBe('Round of 16');
  });

  it.each([2, 3, 848])('competition %i: Round of 32 is the two-leg knockout play-offs', (id) => {
    const rounds = buildCupRounds(id, 2025, [
      fx(1, 'Round of 32', 4, 5, '2026-02-17T20:00:00Z', [1, 0]),
      fx(2, 'Round of 32', 5, 4, '2026-02-24T20:00:00Z', [2, 2]),
      fx(3, 'Round of 16', 1, 4, '2026-03-10T20:00:00Z', [1, 1]),
    ]);
    expect(rounds.map((r) => r.slug)).toEqual(['knockout-play-offs', 'round-of-16']);
    expect(rounds[0].label).toBe('Knockout play-offs');
    expect(rounds[0].twoLegged).toBe(true);
    expect(rounds[0].ties).toHaveLength(1);
  });

  it('keeps one round when both labels appear in the same season', () => {
    const rounds = buildCupRounds(2, 2025, [
      fx(1, 'Round of 32', 4, 5, '2026-02-17T20:00:00Z'),
      fx(2, 'Knockout Round Play-offs', 6, 7, '2026-02-18T20:00:00Z'),
    ]);
    expect(rounds).toHaveLength(1);
    expect(rounds[0].ties).toHaveLength(2);
  });

  it('leaves a domestic cup Round of 32 alone', () => {
    const rounds = buildCupRounds(45, 2025, [fx(1, 'Round of 32', 4, 5, '2026-02-17T20:00:00Z')]);
    expect(rounds[0].slug).toBe('round-of-32');
  });
});

describe('round order across qualifying, league phase and knockout', () => {
  it('puts the UECL "Playoff round" (August) before the league phase, not after it', () => {
    const rounds = buildCupRounds(848, 2026, [
      fx(1, 'League Stage - 1', 4, 5, '2026-10-02T20:00:00Z'),
      fx(2, 'Playoff Round', 6, 7, '2026-08-20T20:00:00Z'),
      fx(3, '3rd Qualifying Round', 8, 9, '2026-08-06T20:00:00Z'),
      fx(4, 'League Stage - 6', 4, 5, '2026-12-18T20:00:00Z'),
    ]);
    expect(rounds.map((r) => r.slug)).toEqual([
      '3rd-qualifying-round',
      'playoff-round',
      'league-stage-1',
      'league-stage-6',
    ]);
  });

  it('keeps the UCL qualifying play-offs ahead of matchday 1', () => {
    const rounds = buildCupRounds(2, 2026, [
      fx(1, 'League Stage - 1', 4, 5, '2026-09-16T20:00:00Z'),
      fx(2, 'Play-offs', 6, 7, '2026-08-25T20:00:00Z'),
    ]);
    expect(rounds.map((r) => r.slug)).toEqual(['play-offs', 'league-stage-1']);
  });

  it('maps Coupe du Trône "8th/16th Finals" to Round of 16 / 32 and sorts them', () => {
    const rounds = buildCupRounds(822, 2024, [
      fx(1, '8th Finals', 1, 2, '2025-06-01T20:00:00Z'),
      fx(2, '16th Finals', 3, 4, '2025-04-01T20:00:00Z'),
      fx(3, 'Quarter-finals', 5, 6, '2025-07-01T20:00:00Z'),
    ]);
    expect(rounds.map((r) => [r.label, r.slug])).toEqual([
      ['Round of 32', 'round-of-32'],
      ['Round of 16', 'round-of-16'],
      ['Quarter-finals', 'quarter-finals'],
    ]);
  });
});
