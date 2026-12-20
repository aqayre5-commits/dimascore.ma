import { describe, expect, it } from 'vitest';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import type { MatchEvent } from '@/lib/db/queries/match-detail';
import { isVarOverturn, KEY_MOMENT_CAP, keyMoments } from '@/lib/match/match-view';
import { buildMatchRecap } from '@/lib/match/match-recap';
import { buildIncidents, keyMomentIncidents, KEY_METRICS } from '@/lib/match/match-centre';

const HOME = 10;
const AWAY = 20;
let nextId = 1;
function ev(p: Partial<MatchEvent> & { minute: number; type: string }): MatchEvent {
  return {
    id: nextId++,
    extraMinute: null,
    detail: null,
    comments: null,
    teamId: HOME,
    player: { id: 1, name: { en: 'Player' } },
    assist: null,
    ...p,
  };
}

describe('VAR overturns', () => {
  it('keeps decisions that change play and drops confirmations', () => {
    for (const d of [
      'Goal cancelled',
      'Goal Disallowed - offside',
      'Goal Disallowed - Foul',
      'Goal Disallowed',
      'Penalty cancelled',
      'Penalty awarded',
      'Red card cancelled',
      'Card upgrade',
      'Card upgrade cancelled',
      'Original decision changed',
    ])
      expect(isVarOverturn(d), d).toBe(true);
    for (const d of [
      'Goal confirmed',
      'Penalty confirmed',
      'Red card confirmed',
      'Card reviewed',
      'Card upgrade confirmed',
      null,
      '',
    ])
      expect(isVarOverturn(d), String(d)).toBe(false);
  });
});

describe('key moments (Overview option A)', () => {
  const feed = [
    ev({ minute: 5, type: 'Goal', detail: 'Normal Goal' }),
    ev({ minute: 12, type: 'Goal', detail: 'Penalty' }),
    ev({ minute: 20, type: 'Goal', detail: 'Own Goal', teamId: AWAY }),
    ev({ minute: 25, type: 'Goal', detail: 'Missed Penalty', teamId: AWAY }),
    ev({ minute: 30, type: 'Card', detail: 'Yellow Card' }),
    ev({ minute: 44, type: 'Card', detail: 'Red Card', teamId: AWAY }),
    ev({ minute: 50, type: 'subst', detail: 'Substitution 1' }),
    ev({ minute: 55, type: 'Var', detail: 'Goal cancelled' }),
    ev({ minute: 56, type: 'Var', detail: 'Goal confirmed' }),
    ev({ minute: 90, type: 'Goal', detail: 'Penalty', comments: 'Penalty Shootout' }),
  ];

  it('lists goals, pens, own goals, reds, missed pens and VAR overturns newest first', () => {
    const ids = keyMoments(feed).map((e) => `${e.minute}`);
    expect(ids).toEqual(['55', '44', '25', '20', '12', '5']);
  });

  it('works on incidents, with no yellows, subs, confirmations or shoot-out kicks', () => {
    const incidents = buildIncidents(feed, HOME, [], 'en');
    const moments = keyMomentIncidents(incidents);
    expect(moments.map((i) => `${i.minute}:${i.kind}`)).toEqual([
      '55:var',
      '44:red',
      '25:missedPenalty',
      '20:ownGoal',
      '12:penaltyGoal',
      '5:goal',
    ]);
    // Something else is stored (yellow, sub, VAR confirmation), so "All events" is shown.
    expect(incidents.length).toBeGreaterThan(moments.length);
  });

  it('treats a stored second yellow as a red-card moment', () => {
    const e = ev({ minute: 70, type: 'Card', detail: 'Second Yellow card' });
    expect(keyMoments([e])).toHaveLength(1);
    const m = keyMomentIncidents(buildIncidents([e], HOME, [], 'en'));
    expect(m.map((i) => i.kind)).toEqual(['secondYellow']);
  });

  it('caps at 8, keeping the most recent', () => {
    const many = Array.from({ length: 11 }, (_, i) =>
      ev({ minute: i + 1, type: 'Goal', detail: 'Normal Goal' }),
    );
    const out = keyMomentIncidents(buildIncidents(many, HOME, [], 'en'));
    expect(out).toHaveLength(KEY_MOMENT_CAP);
    expect(out[0].minute).toBe(11);
    expect(out[7].minute).toBe(4);
    expect(keyMoments(many)).toHaveLength(8);
  });

  it('has four key stats: xG, shots, on target, possession', () => {
    expect(KEY_METRICS).toEqual(['xg', 'shots', 'onTarget', 'possession']);
  });
});

describe('full-time recap', () => {
  const goal = (minute: number, teamId: number, name: string, extraMinute: number | null = null) =>
    ev({ type: 'Goal', minute, extraMinute, teamId, player: { id: 1, name: { en: name } } });
  const red = (minute: number, teamId: number | null) =>
    ev({
      type: 'Card',
      detail: 'Red Card',
      minute,
      teamId,
      player: { id: 2, name: { en: 'B. Barcola' } },
    });
  const recap = (
    events: MatchEvent[],
    score: [number | null, number | null] = [1, 0],
    status = 'FT',
    penalties: [number | null, number | null] = [null, null],
  ) =>
    buildMatchRecap({
      status,
      teams: [
        { id: HOME, name: 'Chelsea' },
        { id: AWAY, name: 'Liverpool' },
      ],
      score,
      penalties,
      events,
      locale: 'en',
    });

  it('leads with Barcola’s dismissal and keeps the fixture score in home-away order', () => {
    expect(
      recap(
        [
          goal(87, HOME, 'Estêvão'),
          red(60, AWAY),
          goal(17, HOME, 'M. Caicedo'),
          goal(82, HOME, 'E. Emegha'),
        ],
        [3, 0],
      ),
    ).toEqual({
      moment: { key: 'redDefeat', values: { player: 'Barcola' } },
      score: { home: 3, away: 0 },
    });
  });

  it('uses the reviewed Arabic surname for Barcola in a Premier League recap', () => {
    const input = {
      status: 'FT',
      teams: [
        { id: HOME, name: 'تشيلسي' },
        { id: AWAY, name: 'ليفربول' },
      ],
      score: [1, 0],
      penalties: [null, null],
      events: [
        goal(17, HOME, 'M. Caicedo'),
        ev({
          type: 'Card',
          detail: 'Red Card',
          minute: 60,
          teamId: AWAY,
          player: { id: 161904, name: { en: 'B. Barcola' } },
        }),
      ],
      locale: 'ar',
      competitionId: 39,
    } satisfies Parameters<typeof buildMatchRecap>[0];
    expect(buildMatchRecap(input)?.moment).toEqual({
      key: 'redDefeat',
      values: { player: 'باركولا' },
    });
    expect(buildMatchRecap({ ...input, locale: 'fr' })?.moment.values).toEqual({
      player: 'Barcola',
    });
  });

  it('uses the opener when a dismissal at three down adds little context', () => {
    expect(
      recap([goal(10, HOME, 'A'), goal(15, HOME, 'B'), goal(25, HOME, 'C'), red(60, AWAY)], [3, 0])
        ?.moment,
    ).toEqual({ key: 'openingGoal', values: { player: 'A' } });
  });

  it('names the player behind comebacks, late winners and late equalisers', () => {
    expect(recap([goal(5, HOME, 'A'), goal(54, AWAY, 'B'), goal(88, AWAY, 'C')], [1, 2])).toEqual({
      moment: { key: 'comebackPlayer', values: { player: 'C' } },
      score: { home: 1, away: 2 },
    });
    expect(recap([goal(90, AWAY, 'A', 3)], [0, 1])).toEqual({
      moment: { key: 'lateWinPlayer', values: { player: 'A' } },
      score: { home: 0, away: 1 },
    });
    expect(recap([goal(5, HOME, 'A'), goal(80, AWAY, 'B')], [1, 1])).toEqual({
      moment: { key: 'lateDrawPlayer', values: { player: 'B' } },
      score: { home: 1, away: 1 },
    });
  });

  it('keeps an attributable card when the goal sequence is incomplete', () => {
    expect(recap([goal(17, HOME, 'A'), red(60, AWAY)], [3, 0])).toEqual({
      moment: { key: 'redDefeat', values: { player: 'Barcola' } },
      score: { home: 3, away: 0 },
    });
    expect(recap([red(60, HOME)], [0, 0])).toEqual({
      moment: { key: 'red', values: { player: 'Barcola' } },
      score: { home: 0, away: 0 },
    });
    expect(recap([goal(17, HOME, 'A'), red(60, null)], [3, 0])).toBeNull();
  });

  it('uses the verified Arabic surname in a Botola Pro recap only', () => {
    const input = {
      status: 'FT',
      teams: [
        { id: HOME, name: 'Wydad AC' },
        { id: AWAY, name: 'Maghreb Fès' },
      ],
      score: [0, 0],
      penalties: [null, null],
      events: [
        ev({
          type: 'Card',
          detail: 'Red Card',
          minute: 45,
          teamId: AWAY,
          player: { id: 146786, name: { en: 'A. Khafifi' } },
        }),
      ],
      locale: 'ar',
    } satisfies Parameters<typeof buildMatchRecap>[0];
    expect(buildMatchRecap({ ...input, competitionId: LEAGUE_IDS.BOTOLA_PRO_1 })?.moment).toEqual({
      key: 'red',
      values: { player: 'خفيفي' },
    });
    expect(buildMatchRecap(input)?.moment.values).toEqual({ player: 'Khafifi' });
  });

  it('distinguishes the shoot-out score from the match score', () => {
    const kick = ev({ type: 'Goal', detail: 'Penalty', minute: 120, comments: 'Penalty Shootout' });
    expect(recap([kick], [0, 0], 'PEN', [4, 5])).toEqual({
      moment: { key: 'shootout', values: { team: 'Liverpool', score: '5-4' } },
      score: { home: 0, away: 0 },
    });
    expect(recap([kick], [0, 0], 'PEN')).toBeNull();
  });

  it('uses verified event copy when the player is unnamed or scored an own goal', () => {
    const anon = ev({ type: 'Goal', minute: 15, player: null });
    expect(recap([anon])?.moment).toEqual({ key: 'openingTeam', values: { minute: '15′' } });
    const own = ev({ type: 'Goal', detail: 'Own Goal', minute: 42 });
    expect(recap([own], [1, 0], 'AET')?.moment).toEqual({ key: 'openingOwnGoal' });
  });

  it('only appears after a played result with a score and additional verified context', () => {
    const events = [goal(17, HOME, 'A')];
    for (const code of [
      'NS',
      '1H',
      'HT',
      '2H',
      'ET',
      'P',
      'INT',
      'PST',
      'CANC',
      'ABD',
      'WO',
      'AWD',
    ]) {
      expect(recap(events, [1, 0], code), code).toBeNull();
    }
    expect(recap(events, [null, 0])).toBeNull();
    expect(recap([])).toBeNull();
    expect(recap([], [0, 0])).toBeNull();
  });
});
