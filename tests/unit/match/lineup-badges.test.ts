/**
 * Line-up badges count stored fixture_events. Goal rows stack. Two yellow cards
 * (the feed's usual second yellow: Yellow, Yellow, Red) become one second-yellow
 * badge. A straight red stays red. Null ids stay on the named shirt (PR #92).
 */
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import en from '@/lib/i18n/messages/en.json';
import ar from '@/lib/i18n/messages/ar.json';
import fr from '@/lib/i18n/messages/fr.json';
import { Lineups } from '@/components/match/centre/Lineups';
import type { LineupPlayer, MatchEvent, MatchLineup } from '@/lib/db/queries/match-detail';
import {
  buildIncidents,
  lineupBadges,
  pitchSide,
  pitchSlots,
  playerHistory,
  type HistoryEntry,
} from '@/lib/match/match-centre';
import { keyLineups } from '@/lib/match/player-identity';
import type { McMatch } from '@/components/match/centre/types';

const HOME = 84;
const AWAY = 110;

function entry(kind: HistoryEntry['kind'], minute: number): HistoryEntry {
  return { kind, minute, extra: null, partner: null };
}

function slot(
  id: number | null,
  name: string,
  number: number,
  grid: string,
  pos: string,
): LineupPlayer {
  return { id: id as number, name, number, pos, grid, photoUrl: null, birthDate: null };
}

function lineup(
  teamId: number,
  starters: LineupPlayer[],
  substitutes: LineupPlayer[] = [],
): MatchLineup {
  return { teamId, formation: '4-4-2', coach: null, starters, substitutes, colors: null };
}

function event(
  partial: Partial<MatchEvent> & Pick<MatchEvent, 'id' | 'minute' | 'type'>,
): MatchEvent {
  return {
    extraMinute: null,
    detail: null,
    comments: null,
    teamId: HOME,
    player: null,
    assist: null,
    ...partial,
  };
}

const person = (id: number | null, name: string) => ({ id, name: { en: name } });

describe('lineupBadges', () => {
  it('stacks goals and keeps an own goal on its own badge', () => {
    const badges = lineupBadges([
      entry('goal', 36),
      entry('goal', 65),
      entry('own', 70),
      entry('goal', 69),
    ]);
    expect(badges.filter((b) => b.kind === 'goal')).toEqual([{ kind: 'goal', count: 3 }]);
    expect(badges.filter((b) => b.kind === 'own')).toEqual([{ kind: 'own', count: 1 }]);
  });

  it('turns two yellow cards plus the dismissal red into one second yellow', () => {
    // Stored shape for a second yellow (fixture 1557439, Cole Palmer: 71' yellow, 80' yellow, 80' red).
    const badges = lineupBadges([entry('yellow', 71), entry('yellow', 80), entry('red', 80)]);
    expect(badges.map((b) => b.kind)).toEqual(['secondYellow']);
    expect(badges[0]).toEqual({ kind: 'secondYellow', count: 2 });
  });

  it('keeps a straight red, and a yellow plus a straight red, as separate cards', () => {
    expect(lineupBadges([entry('red', 55)])).toEqual([{ kind: 'red', count: 1 }]);
    expect(lineupBadges([entry('yellow', 20), entry('red', 88)])).toEqual([
      { kind: 'yellow', count: 1 },
      { kind: 'red', count: 1 },
    ]);
  });

  it('treats a provider-marked second yellow as that badge and does not add another red', () => {
    const badges = lineupBadges([entry('yellow', 40), entry('secondYellow', 77), entry('red', 77)]);
    expect(badges).toEqual([{ kind: 'secondYellow', count: 2 }]);
  });
});

describe('badges follow PR #92 null-id identity', () => {
  const home = lineup(HOME, [
    slot(null, 'Jiang Yuhan', 21, '1:1', 'G'),
    slot(656107, 'Zhang Xuyao', 2, '2:1', 'D'),
    slot(null, 'Nan Zixun', 4, '2:2', 'D'),
    slot(653260, 'J. Li', 5, '2:3', 'D'),
    slot(null, 'Jin Yucheng', 3, '2:4', 'D'),
    slot(644417, 'Zhaolei Kuang', 7, '3:1', 'F'),
    slot(null, 'Zhou Yunuo', 6, '3:2', 'M'),
    slot(null, 'Pan Chaowei', 13, '3:3', 'M'),
    slot(659508, 'He Sifan', 11, '3:4', 'M'),
    slot(null, 'Zhao Songyuan', 9, '4:1', 'F'),
    slot(null, 'Wan Xiang', 10, '4:2', 'M'),
  ]);
  const away = lineup(AWAY, [
    slot(null, 'Kirikiti Biu', 20, '1:1', 'G'),
    slot(null, 'Somit Maharaj', 12, '2:1', 'D'),
    slot(null, 'Ayush Mani Naidu', 17, '2:2', 'D'),
    slot(null, 'Sialesi Vatanatawake', 2, '2:3', 'D'),
    slot(null, 'Jack Raiyawa', 18, '2:4', 'D'),
    slot(null, 'Ryan Swami', 13, '3:1', 'F'),
    slot(null, 'Maikah Dau', 6, '3:2', 'M'),
    slot(null, 'Kanav Gounder', 3, '3:3', 'D'),
    slot(null, 'Aidan Ali', 19, '3:4', 'M'),
    slot(null, 'Saula Muatini', 15, '4:1', 'F'),
    slot(null, 'Isoa Baselala', 14, '4:2', 'F'),
  ]);

  it('counts a null-id scorer on that shirt only', () => {
    const keyed = keyLineups([home, away]);
    const incidents = buildIncidents(
      [
        event({
          id: 1,
          minute: 36,
          type: 'Goal',
          detail: 'Normal Goal',
          player: person(null, 'Wan Xiang'),
        }),
        event({
          id: 2,
          minute: 65,
          type: 'Goal',
          detail: 'Normal Goal',
          player: person(null, 'Wan Xiang'),
        }),
        event({
          id: 3,
          minute: 69,
          type: 'Goal',
          detail: 'Penalty',
          player: person(null, 'Wan Xiang'),
        }),
        event({
          id: 4,
          minute: 12,
          type: 'Goal',
          detail: 'Normal Goal',
          teamId: AWAY,
          player: person(null, 'Isoa Baselala'),
        }),
      ],
      HOME,
      keyed,
      'en',
    );
    const side = pitchSide(keyed[0]);
    const xiang = side.xi.find((id) => side.players[id].name === 'Wan Xiang')!;
    const awaySide = pitchSide(keyed[1]);
    const baselala = awaySide.xi.find((id) => awaySide.players[id].name === 'Isoa Baselala')!;
    expect(lineupBadges(playerHistory(incidents, xiang))).toEqual([{ kind: 'goal', count: 3 }]);
    expect(lineupBadges(playerHistory(incidents, baselala))).toEqual([{ kind: 'goal', count: 1 }]);
    const others = side.xi.filter((id) => id !== xiang);
    for (const id of others) expect(playerHistory(incidents, id)).toEqual([]);
  });

  it('does not attach nameless null-id events to a shirt', () => {
    const keyed = keyLineups([home, away]);
    const incidents = buildIncidents(
      [
        event({ id: 1, minute: 3, type: 'Goal', detail: 'Normal Goal' }),
        event({ id: 2, minute: 28, type: 'Card', detail: 'Yellow Card' }),
        event({ id: 3, minute: 40, type: 'Card', detail: 'Yellow Card' }),
      ],
      HOME,
      keyed,
      'en',
    );
    const side = pitchSide(keyed[0]);
    for (const id of side.xi) expect(lineupBadges(playerHistory(incidents, id))).toEqual([]);
  });

  it('maps two yellows and a straight red onto the resolved shirts', () => {
    const keyed = keyLineups([home, away]);
    const incidents = buildIncidents(
      [
        event({
          id: 1,
          minute: 71,
          type: 'Card',
          detail: 'Yellow Card',
          teamId: AWAY,
          player: person(null, 'Isoa Baselala'),
        }),
        event({
          id: 2,
          minute: 80,
          type: 'Card',
          detail: 'Yellow Card',
          teamId: AWAY,
          player: person(null, 'Isoa Baselala'),
        }),
        event({
          id: 3,
          minute: 80,
          type: 'Card',
          detail: 'Red Card',
          teamId: AWAY,
          player: person(null, 'Isoa Baselala'),
        }),
        event({
          id: 4,
          minute: 55,
          type: 'Card',
          detail: 'Red Card',
          player: person(644417, 'Zhaolei Kuang'),
        }),
        event({
          id: 5,
          minute: 33,
          type: 'Card',
          detail: 'Second Yellow card',
          player: person(null, 'Wan Xiang'),
        }),
      ],
      HOME,
      keyed,
      'en',
    );
    const homeSide = pitchSide(keyed[0]);
    const awaySide = pitchSide(keyed[1]);
    const baselala = awaySide.xi.find((id) => awaySide.players[id].name === 'Isoa Baselala')!;
    const kuang = homeSide.xi.find((id) => homeSide.players[id].name === 'Zhaolei Kuang')!;
    const xiang = homeSide.xi.find((id) => homeSide.players[id].name === 'Wan Xiang')!;
    expect(playerHistory(incidents, xiang).map((e) => e.kind)).toEqual(['secondYellow']);
    expect(lineupBadges(playerHistory(incidents, baselala))).toEqual([
      { kind: 'secondYellow', count: 2 },
    ]);
    expect(lineupBadges(playerHistory(incidents, kuang))).toEqual([{ kind: 'red', count: 1 }]);
    expect(lineupBadges(playerHistory(incidents, xiang))).toEqual([
      { kind: 'secondYellow', count: 2 },
    ]);
    const onPitch = pitchSlots(awaySide, incidents, true);
    expect(onPitch.find((s) => s.id === baselala)?.dismissed).toBe(true);
  });
});

describe('line-up markup', () => {
  const xi = (names: string[]) =>
    names.map((name, i) =>
      slot(1000 + i, name, i + 1, `${Math.floor(i / 4) + 1}:${(i % 4) + 1}`, i === 0 ? 'G' : 'M'),
    );

  function render(locale: 'en' | 'fr' | 'ar', messages: typeof en) {
    const homeXi = xi([
      'Y. Diouf',
      'Abdelmonem',
      'Ndayishimiye',
      'Seidu',
      'Nkounkou',
      'Boudaoui',
      'Witsel',
      'Clauss',
      'Amoura',
      'S. Diop',
      'E. Wahi',
    ]);
    homeXi[1] = { ...homeXi[1], pos: 'D' };
    homeXi[3] = { ...homeXi[3], pos: null };
    homeXi[10] = slot(162707, 'E. Wahi', 11, '4:3', 'F');
    const awayXi = xi([
      'Konaté',
      'Ouzenadji',
      'Boura',
      'Monfray',
      'Maronnier',
      'Karim',
      'Diawara',
      'M. Diop',
      'Mille',
      'Ifnaoui',
      'Cole Palmer',
    ]);
    awayXi[10] = slot(152982, 'Cole Palmer', 20, '4:3', 'F');
    const events: MatchEvent[] = [
      event({
        id: 1493413,
        minute: 36,
        type: 'Goal',
        detail: 'Normal Goal',
        player: person(162707, 'Sepe Elye Wahi'),
      }),
      event({
        id: 1493416,
        minute: 65,
        type: 'Goal',
        detail: 'Normal Goal',
        player: person(162707, 'Sepe Elye Wahi'),
      }),
      event({
        id: 1493419,
        minute: 69,
        type: 'Goal',
        detail: 'Normal Goal',
        player: person(162707, 'Sepe Elye Wahi'),
      }),
      event({
        id: 1,
        minute: 71,
        type: 'Card',
        detail: 'Yellow Card',
        teamId: AWAY,
        player: person(152982, 'Cole Palmer'),
      }),
      event({
        id: 2,
        minute: 80,
        type: 'Card',
        detail: 'Yellow Card',
        teamId: AWAY,
        player: person(152982, 'Cole Palmer'),
      }),
      event({
        id: 3,
        minute: 80,
        type: 'Card',
        detail: 'Red Card',
        teamId: AWAY,
        player: person(152982, 'Cole Palmer'),
      }),
    ];
    const lineups: [MatchLineup, MatchLineup] = [lineup(HOME, homeXi), lineup(AWAY, awayXi)];
    const incidents = buildIncidents(events, HOME, lineups, locale);
    const match = {
      bcp: locale === 'ar' ? 'ar-MA' : locale === 'en' ? 'en-GB' : 'fr-MA',
      locale,
      home: { id: HOME, name: 'Nice', href: null, logo: null },
      away: { id: AWAY, name: 'Estac Troyes', href: null, logo: null },
    } as McMatch;
    return renderToString(
      h(NextIntlClientProvider, {
        locale,
        messages,
        timeZone: 'Africa/Casablanca',
        children: h(Lineups, {
          m: match,
          phase: 'finished',
          lineups,
          incidents,
          state: 'full',
        }),
      }),
    );
  }

  it('names goal and second-yellow badges once with their minutes in each language', () => {
    const html = {
      en: render('en', en),
      fr: render('fr', fr),
      ar: render('ar', ar),
    };
    for (const locale of ['en', 'fr', 'ar'] as const) {
      expect(html[locale]).toContain('×3');
      expect(html[locale]).toContain('lu-second');
      expect(html[locale]).toContain('E. Wahi');
      expect(html[locale]).toContain('Cole Palmer');
      const buttons = html[locale].match(/<button[^>]*class="lu-player(?: [^"]*)?"[^>]*>/g) ?? [];
      const scorer = buttons.find((button) => button.includes('E. Wahi'));
      const dismissed = buttons.find((button) => button.includes('Cole Palmer'));
      expect(scorer).toContain('aria-label=');
      expect(scorer).not.toContain(' title=');
      for (const minute of ['36′', '65′', '69′']) expect(scorer).toContain(minute);
      expect(dismissed).toContain('71′');
      expect(dismissed?.match(/80′/g)).toHaveLength(1);
      expect(dismissed).not.toContain(' title=');
    }
    expect(html.en).toContain('3 goals');
    expect(html.en).toContain('2 yellow cards / sent off');
    expect(html.fr).toContain('3 buts');
    expect(html.fr).toContain('2 cartons jaunes / expulsé');
    expect(html.ar).toContain('3 أهداف');
    expect(html.ar).toContain('بطاقتان صفراوان / طرد');
    expect(html.en.match(/lu-tag lu-has-count/g)?.length).toBeGreaterThan(0);
  });

  it('labels recorded pitch positions in each language and omits unknown positions', () => {
    for (const [locale, messages] of [
      ['en', en],
      ['fr', fr],
      ['ar', ar],
    ] as const) {
      const roles = messages.matchCentre.lineups;
      const buttons =
        render(locale, messages).match(/<button[^>]*class="lu-player(?: [^"]*)?"[^>]*>/g) ?? [];
      for (const [name, role] of [
        ['Y. Diouf', roles.role0],
        ['Abdelmonem', roles.role1],
        ['Boudaoui', roles.role2],
        ['E. Wahi', roles.role3],
      ]) {
        expect(buttons.find((button) => button.includes(name))).toContain(` · ${role} ·`);
      }
      const unknown = buttons.find((button) => button.includes('Seidu'));
      expect(unknown).toContain(`Seidu · ${roles.finished}`);
    }
  });
});
