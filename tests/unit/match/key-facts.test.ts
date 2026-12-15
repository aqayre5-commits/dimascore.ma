import { describe, expect, it } from 'vitest';
import {
  buildKeyFacts,
  formatLongMatchDate,
  formatMoroccoKickoff,
  formatShortMatchDate,
  moroccoOffsetLabel,
} from '@/lib/match/key-facts';
import { buildMatchH1, buildMatchMeta, getMatchContentState } from '@/lib/seo/match-metadata';

const ko = new Date('2026-11-20T19:45:00Z');

/** What the runtime's own Intl/tz data says Morocco's offset is at that instant. */
function intlOffset(d: Date): string {
  return (
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', timeZoneName: 'longOffset' })
      .formatToParts(d)
      .find((p) => p.type === 'timeZoneName')?.value ?? ''
  );
}

describe('Morocco kick-off', () => {
  // Summer kick-off: 12 Jul 2026, under the old GMT+1 rule. Winter kick-off: 13 Dec 2026, after
  // Morocco's 20 Sept 2026 return to GMT (decree 2.26.530, tzdata 2026 releases).
  const summer = new Date('2026-07-12T19:00:00Z');
  const winter = new Date('2026-12-13T19:00:00Z');

  it('derives the label from Intl, not a hard-coded offset', () => {
    expect(intlOffset(summer)).toBe('GMT+01:00');
    expect(moroccoOffsetLabel(summer)).toBe('GMT+1');
    expect(intlOffset(winter)).toMatch(/^GMT(\+00:00)?$/);
    expect(moroccoOffsetLabel(winter)).toBe('GMT');
  });

  it('shows the Morocco wall-clock time with that offset', () => {
    expect(formatMoroccoKickoff(summer, 'en')).toContain('20:00 Morocco time (GMT+1)');
    expect(formatMoroccoKickoff(winter, 'en')).toContain('19:00 Morocco time (GMT)');
    expect(formatMoroccoKickoff(winter, 'fr')).toContain('heure marocaine (GMT)');
    expect(formatMoroccoKickoff(winter, 'ar')).toContain('بتوقيت المغرب (GMT)');
  });
});

describe('buildKeyFacts', () => {
  const base = {
    locale: 'en' as const,
    kickoffAt: ko,
    homeId: 1,
    awayId: 2,
    homeName: 'Raja',
    awayName: 'Wydad',
  };

  it('always leads with kick-off as a <time> value and skips missing data', () => {
    const facts = buildKeyFacts(base);
    expect(facts).toHaveLength(1);
    expect(facts[0]).toMatchObject({ label: 'Kick-off', dateTime: ko.toISOString() });
  });

  it('adds venue, possession, shots on target and H2H only when present', () => {
    const facts = buildKeyFacts({
      ...base,
      venue: 'Stade Mohamed V',
      teamStats: [
        {
          teamId: 1,
          stats: [
            { type: 'Ball Possession', value: '58%' },
            { type: 'Shots on Goal', value: 6 },
          ],
        },
        {
          teamId: 2,
          stats: [
            { type: 'Ball Possession', value: '42%' },
            { type: 'Shots on Goal', value: 2 },
          ],
        },
      ],
      h2h: { played: 5, homeWins: 2, draws: 2, awayWins: 1 },
    });
    expect(facts.map((f) => f.label)).toEqual([
      'Kick-off',
      'Venue',
      'Possession',
      'Shots on target',
      'Head-to-head',
    ]);
    expect(facts[2].value).toBe('58% – 42%');
    expect(facts[4].value).toBe('5 meetings: Raja 2, draws 2, Wydad 1');
  });

  it('omits H2H with no meetings', () => {
    expect(
      buildKeyFacts({ ...base, h2h: { played: 0, homeWins: 0, draws: 0, awayWins: 0 } }),
    ).toHaveLength(1);
  });
});

describe('match titles carry the date', () => {
  const m = { home: 'Raja', away: 'Wydad', competition: 'Botola Pro', state: 'upcoming' as const };

  it('puts the date in upcoming titles and every description, per locale', () => {
    for (const locale of ['en', 'fr', 'ar'] as const) {
      const dateLabel = formatShortMatchDate(ko, locale);
      const meta = buildMatchMeta({ ...m, locale, dateLabel });
      expect(meta.title).toContain(dateLabel);
      expect(meta.description).toContain(dateLabel);
      expect(meta.description.toLowerCase()).not.toMatch(/tv|chaîne|القناة/);
    }
  });

  it('keeps distinct titles for two meetings of the same pairing', () => {
    const a = buildMatchMeta({ ...m, locale: 'en', dateLabel: '20 Nov' });
    const b = buildMatchMeta({ ...m, locale: 'en', dateLabel: '12 Apr' });
    expect(a.title).not.toBe(b.title);
  });

  it.each([
    [
      'ar',
      'أستون فيلا للسيدات',
      'لندن سيتي ليونيسز للسيدات',
      '20 دجنبر',
      'أستون فيلا للسيدات ضد لندن سيتي ليونيسز للسيدات (20 دجنبر)',
    ],
    [
      'fr',
      'Borussia Mönchengladbach',
      'Eintracht Frankfurt',
      '12 déc.',
      'Borussia Mönchengladbach – Eintracht Frankfurt (12 déc.)',
    ],
  ])(
    'keeps both names and the date in the %s title for a long pairing',
    (locale, home, away, dateLabel, title) => {
      const meta = buildMatchMeta({ ...m, locale, home, away, dateLabel });
      expect(meta.title).toBe(title);
      expect(meta.description).toContain(dateLabel);
    },
  );

  it('still works without a date', () => {
    expect(buildMatchMeta({ ...m, locale: 'fr' }).title).toBe('Raja – Wydad : heure du match');
  });

  it('describes the scheduled match without promising unconfirmed lineups', () => {
    expect(buildMatchMeta({ ...m, locale: 'fr' }).description).not.toContain('compo probable');
    expect(buildMatchMeta({ ...m, locale: 'en' }).title).toContain('kickoff time');
    expect(buildMatchMeta({ ...m, locale: 'ar' }).title).toContain('موعد المباراة');
  });

  it('describes score updates without promising a live stream', () => {
    const meta = buildMatchMeta({ ...m, locale: 'ar', state: getMatchContentState('HT') });
    expect(meta.title).toContain('النتيجة المباشرة');
    expect(meta.title).not.toContain('بث مباشر');
    expect(meta.description).not.toContain('0–0');
  });

  it.each([
    ['PST', 'postponed', 'Match postponed'],
    ['Canc', 'cancelled', 'Match cancelled'],
    ['SUSP', 'suspended', 'Match suspended'],
    ['TBD', 'tbd', 'Kickoff to be confirmed'],
  ])('keeps %s metadata and headings on the recorded status', (status, expected, label) => {
    const state = getMatchContentState(status);
    expect(state).toBe(expected);
    const input = { ...m, locale: 'en', state, dateLabel: '20 Nov' };
    expect(buildMatchMeta(input).title).toContain(label);
    expect(buildMatchMeta(input).description).not.toContain('20 Nov');
    expect(buildMatchH1(input)).toContain(label);
  });

  it('uses a finished status when the provider has yet to publish a result', () => {
    const input = { ...m, locale: 'en', state: getMatchContentState('FT') };
    expect(buildMatchMeta(input).title).toBe('Raja vs Wydad: match ended');
    expect(buildMatchMeta(input).description).toContain('The final score is unavailable');
  });

  it('puts the year in finished descriptions but keeps titles short', () => {
    const fin = { ...m, state: 'finished' as const, homeScore: 2, awayScore: 1 };
    for (const locale of ['en', 'fr', 'ar'] as const) {
      const meta = buildMatchMeta({
        ...fin,
        locale,
        dateLabel: formatShortMatchDate(ko, locale),
        dateLabelLong: formatLongMatchDate(ko, locale),
      });
      expect(meta.description).toContain(formatLongMatchDate(ko, locale));
      expect(meta.description).toContain('2026');
      expect(meta.title).not.toContain('2026');
    }
    expect(
      buildMatchMeta({ ...fin, locale: 'fr', dateLabel: '20 nov.', dateLabelLong: '20 nov. 2026' })
        .description,
    ).toContain('le 20 nov. 2026');
  });
});

describe('Botola Pro match metadata', () => {
  const fullTime = {
    state: 'finished' as const,
    homeScore: 0,
    awayScore: 0,
    botola: { matchweek: 10, hasLineups: true, hasKeyEvents: true },
  };
  const kickoff = new Date('2026-12-13T17:00:00Z');

  it.each([
    {
      locale: 'en',
      home: 'Wydad AC',
      away: 'Maghreb Fès',
      competition: 'Botola Pro',
      description:
        'Wydad AC drew 0–0 with Maghreb Fès on 13 December 2026 in Botola Pro Matchweek 10. See the lineups and key events.',
    },
    {
      locale: 'fr',
      home: 'Wydad AC',
      away: 'Maghreb de Fès',
      competition: 'Botola Pro',
      description:
        'Wydad AC et le Maghreb de Fès ont fait match nul 0–0 le 13 décembre 2026 lors de la 10e journée de Botola Pro. Retrouvez les compositions et les faits marquants.',
    },
    {
      locale: 'ar',
      home: 'الوداد الرياضي',
      away: 'المغرب الفاسي',
      competition: 'البطولة الاحترافية',
      description:
        'تعادل الوداد الرياضي والمغرب الفاسي 0–0 يوم 13 دجنبر 2026 ضمن الجولة 10 من البطولة الاحترافية. اطّلع على أحداث المباراة والتشكيلتين.',
    },
  ] as const)('shows the approved full-time metadata in $locale', ({ description, ...fixture }) => {
    const input = {
      ...fullTime,
      ...fixture,
      dateLabelLong: formatLongMatchDate(kickoff, fixture.locale, 'long'),
    };
    const h1 = `${fixture.home} 0–0 ${fixture.away} — ${fixture.competition}`;
    expect(buildMatchMeta(input)).toEqual({ title: `${h1} | DimaScore`, description });
    expect(buildMatchH1(input)).toBe(h1);
  });

  it('omits missing matchweeks and sections from the description', () => {
    const meta = buildMatchMeta({
      ...fullTime,
      locale: 'en',
      competition: 'Botola Pro',
      home: 'Wydad AC',
      away: 'Maghreb Fès',
      dateLabelLong: formatLongMatchDate(kickoff, 'en', 'long'),
      botola: { matchweek: null, hasLineups: false, hasKeyEvents: false },
    });
    expect(meta.description).toBe(
      'Wydad AC drew 0–0 with Maghreb Fès on 13 December 2026 in Botola Pro.',
    );
  });
});
