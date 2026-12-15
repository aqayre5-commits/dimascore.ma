import { describe, expect, it } from 'vitest';
import {
  buildH2HNarrative,
  buildLiveNarrative,
  buildMatchAnswer,
  buildMatchFaq,
  buildRecap,
  narrativeScorers,
  resultClause,
  summarizeH2H,
} from '@/lib/seo/match-narrative';
import type { MatchEvent } from '@/lib/db/queries/match-detail';

const t = { home: 'Everton', away: 'Chelsea' };

it('keeps unavailable live scores out of the prose', () => {
  const input = { ...t, homeScore: 0, awayScore: null, competition: 'League', locale: 'en' };
  expect(buildLiveNarrative({ ...input, scorers: [] })).toBe(
    'The score for Everton vs Chelsea is unavailable.',
  );
  expect(buildMatchAnswer({ ...input, state: 'finished', kickoffLabel: '' })).not.toContain('0–0');
});

it('names only confirmed scorers and preserves penalties, own goals and added time', () => {
  const goal = (id: number, teamId: number, detail: string): MatchEvent => ({
    id,
    minute: 90,
    extraMinute: id,
    type: 'Goal',
    detail,
    comments: null,
    teamId,
    player: { id, name: { en: 'English name', ar: 'اسم اللاعب' } },
    assist: null,
  });
  const events = [goal(2, 1, 'Penalty'), goal(3, 2, 'Own Goal')];
  const input = { events, homeId: 1, awayId: 2, locale: 'ar' };
  const scorers = narrativeScorers({ ...input, score: [1, 1] });
  expect(scorers).toEqual([
    { name: 'اسم اللاعب', minute: 90, extra: 2, side: 'home', isPenalty: true, isOwnGoal: false },
    { name: 'اسم اللاعب', minute: 90, extra: 3, side: 'away', isPenalty: false, isOwnGoal: true },
  ]);
  expect(narrativeScorers({ ...input, score: [0, 1] })).toEqual([]);
});

it('describes past meetings from the current teams’ perspective', () => {
  const h2h = summarizeH2H(
    [
      { homeTeamId: 2, awayTeamId: 1, homeScore: 3, awayScore: 1 },
      { homeTeamId: 1, awayTeamId: 2, homeScore: 0, awayScore: 0 },
      { homeTeamId: 1, awayTeamId: 2, homeScore: null, awayScore: null },
    ],
    1,
    2,
  );
  expect(h2h).toEqual({ played: 2, homeWins: 0, draws: 1, awayWins: 1 });
  expect(buildH2HNarrative({ ...t, h2h, locale: 'en' })).toContain(
    '0 wins for Everton, 1 for Chelsea',
  );
});

describe('resultClause: the leading side’s score comes first', () => {
  it('finished, en', () => {
    const r = (hs: number, as: number) =>
      resultClause({ ...t, state: 'finished', homeScore: hs, awayScore: as, locale: 'en' });
    expect(r(0, 2)).toBe('Chelsea beat Everton 2–0');
    expect(r(3, 1)).toBe('Everton beat Chelsea 3–1');
    expect(r(1, 1)).toBe('Everton and Chelsea drew 1–1');
  });

  it('finished, fr and ar', () => {
    const fr = (hs: number, as: number) =>
      resultClause({ ...t, state: 'finished', homeScore: hs, awayScore: as, locale: 'fr' });
    expect(fr(0, 2)).toBe("Chelsea s'est imposé 2–0 face à Everton");
    expect(fr(2, 1)).toBe('Everton a battu Chelsea 2–1');
    expect(fr(0, 0)).toBe('Everton et Chelsea ont fait match nul 0–0');
    const ar = (hs: number, as: number) =>
      resultClause({ ...t, state: 'finished', homeScore: hs, awayScore: as, locale: 'ar' });
    expect(ar(0, 2)).toBe('فاز Chelsea على Everton 2–0');
    expect(ar(2, 0)).toBe('فاز Everton على Chelsea 2–0');
    expect(ar(1, 1)).toBe('تعادل Everton وChelsea 1–1');
  });

  it('live', () => {
    const r = (hs: number, as: number, locale: string) =>
      resultClause({ ...t, state: 'live', homeScore: hs, awayScore: as, locale });
    expect(r(0, 1, 'en')).toBe('Chelsea lead Everton 1–0');
    expect(r(2, 1, 'en')).toBe('Everton lead Chelsea 2–1');
    expect(r(1, 1, 'en')).toBe('Everton and Chelsea are level at 1–1');
    expect(r(0, 1, 'fr')).toBe('Chelsea mène 1–0 face à Everton');
    expect(r(0, 1, 'ar')).toBe('Chelsea يتقدّم على Everton 1–0');
  });
});

describe('match prose never puts the loser’s score first', () => {
  const scorers = [
    { name: 'Pedro Neto', minute: 46, side: 'away' as const, isPenalty: false, isOwnGoal: false },
    { name: 'Pedro Neto', minute: 90, side: 'away' as const, isPenalty: false, isOwnGoal: false },
  ];
  for (const locale of ['en', 'fr', 'ar']) {
    it(`away win, ${locale}`, () => {
      const answer = buildMatchAnswer({
        ...t,
        state: 'finished',
        homeScore: 0,
        awayScore: 2,
        competition: 'Premier League',
        kickoffLabel: 'x',
        locale,
      });
      const recap = buildRecap({
        ...t,
        homeScore: 0,
        awayScore: 2,
        scorers,
        competition: 'Premier League',
        locale,
      });
      const live = buildLiveNarrative({
        ...t,
        homeScore: 0,
        awayScore: 2,
        scorers,
        minute: 60,
        competition: 'Premier League',
        locale,
      });
      for (const s of [answer, recap, live]) {
        expect(s).not.toContain('0–2');
        expect(s).toContain('2–0');
      }
    });
  }

  it('uses the article in en', () => {
    const recap = buildRecap({
      ...t,
      homeScore: 0,
      awayScore: 2,
      scorers,
      competition: 'Premier League',
      locale: 'en',
    });
    expect(recap).toBe(
      "Chelsea beat Everton 2–0 in the Premier League. Chelsea: Pedro Neto (46'), Pedro Neto (90'). Chelsea kept a clean sheet.",
    );
  });
});

describe('penalty shoot-outs are never worded as a draw', () => {
  // Everton 1–1 Chelsea, Chelsea win 5–4 on penalties (away win on pens).
  const base = { ...t, homeScore: 1, awayScore: 1, homePen: 4, awayPen: 5 };
  const expected: Record<string, string> = {
    en: 'Chelsea beat Everton 5–4 on penalties after a 1–1 draw',
    fr: "Chelsea s'est imposé 5–4 aux tirs au but face à Everton, après un nul 1–1",
    ar: 'فاز Chelsea على Everton 5–4 بركلات الترجيح بعد التعادل 1–1',
  };
  for (const locale of ['en', 'fr', 'ar']) {
    it(`penalty away win, ${locale}`, () => {
      expect(resultClause({ ...base, state: 'finished', locale })).toBe(expected[locale]);
      const recap = buildRecap({
        ...base,
        scorers: [
          { name: 'Calvert-Lewin', minute: 20, side: 'home', isPenalty: false, isOwnGoal: false },
          { name: 'Palmer', minute: 70, side: 'away', isPenalty: false, isOwnGoal: false },
        ],
        competition: 'FA Cup',
        locale,
      });
      const answer = buildMatchAnswer({
        ...base,
        state: 'finished',
        competition: 'FA Cup',
        kickoffLabel: 'x',
        locale,
      });
      const faq = buildMatchFaq({ ...base, state: 'finished', locale });
      for (const s of [recap, answer, faq[0].a]) {
        expect(s.startsWith(expected[locale])).toBe(true);
        expect(s).not.toMatch(/\bdrew\b|match nul|^تعادل/);
      }
    });
  }

  it('penalty home win, en', () => {
    expect(
      resultClause({
        ...t,
        state: 'finished',
        homeScore: 0,
        awayScore: 0,
        homePen: 3,
        awayPen: 1,
        locale: 'en',
      }),
    ).toBe('Everton beat Chelsea 3–1 on penalties after a 0–0 draw');
  });

  it('pens are ignored when the match was not level', () => {
    expect(
      resultClause({
        ...t,
        state: 'finished',
        homeScore: 0,
        awayScore: 2,
        homePen: 5,
        awayPen: 4,
        locale: 'en',
      }),
    ).toBe('Chelsea beat Everton 2–0');
  });
});

describe('FAQ score answer: winner first, a draw names no winner', () => {
  const faq = (hs: number, as: number, locale: string) =>
    buildMatchFaq({ ...t, state: 'finished', homeScore: hs, awayScore: as, locale })[0].a;
  it('en', () => {
    expect(faq(0, 2, 'en')).toBe('Chelsea beat Everton 2–0.');
    expect(faq(1, 1, 'en')).toBe('Everton and Chelsea drew 1–1.');
  });
  it('fr', () => {
    expect(faq(0, 2, 'fr')).toBe("Chelsea s'est imposé 2–0 face à Everton.");
    expect(faq(1, 1, 'fr')).toBe('Everton et Chelsea ont fait match nul 1–1.');
  });
  it('ar', () => {
    expect(faq(0, 2, 'ar')).toBe('فاز Chelsea على Everton 2–0.');
    expect(faq(1, 1, 'ar')).toBe('تعادل Everton وChelsea 1–1.');
    expect(faq(1, 1, 'ar')).not.toContain('لصالح');
    expect(faq(2, 2, 'ar')).not.toContain('لصالح');
  });
});

describe('draws and away wins in the summary prose, en/fr/ar', () => {
  const draw: Record<string, string> = {
    en: 'Everton and Chelsea drew 1–1',
    fr: 'Everton et Chelsea ont fait match nul 1–1',
    ar: 'تعادل Everton وChelsea 1–1',
  };
  for (const locale of ['en', 'fr', 'ar']) {
    it(`draw, ${locale}`, () => {
      const recap = buildRecap({
        ...t,
        homeScore: 1,
        awayScore: 1,
        scorers: [],
        competition: 'X',
        locale,
      });
      const answer = buildMatchAnswer({
        ...t,
        state: 'finished',
        homeScore: 1,
        awayScore: 1,
        competition: 'X',
        kickoffLabel: 'x',
        locale,
      });
      for (const s of [recap, answer]) {
        expect(s.startsWith(draw[locale])).toBe(true);
        expect(s).not.toContain('لصالح');
      }
    });
  }
});
