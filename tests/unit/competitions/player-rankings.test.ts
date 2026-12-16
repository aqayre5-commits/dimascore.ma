import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { mapAssists, mapScorers, PlayerRanking } from '@/components/league/template/CompetitionBits';

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/components/shared/IntentLink', () => ({
  IntentLink: ({ children, ...props }: { href: string; children: ReactNode }) =>
    createElement('a', props, children),
}));

describe('competition player rankings', () => {
  it('numbers tied players consecutively and preserves their displayed totals', () => {
    const players = [9, 6, 6, 4].map((value, index) => ({
      id: index + 1,
      slug: `player-${index + 1}`,
      name: `Player ${index + 1}`,
      team: 'Club',
      teamLogo: null,
      value,
    }));
    const table = renderToStaticMarkup(
      createElement(PlayerRanking, { title: 'Goals', players, locale: 'en' }),
    );
    const positions = [...table.matchAll(/<td class="stand-pos">(\d+)<\/td>/g)];
    const totals = [...table.matchAll(/<td class="stand-num">(\d+)<\/td>/g)];

    expect(positions.map(([, position]) => Number(position))).toEqual([1, 2, 3, 4]);
    expect(totals.map(([, value]) => Number(value))).toEqual([9, 6, 6, 4]);
  });

  it.each([
    ['ar', 'الوداد الرياضي'],
    ['fr', 'Wydad AC'],
    ['en', 'Wydad AC'],
  ] as const)('links the club recorded with the statistics separately in %s', (locale, teamName) => {
    const stat = {
      playerId: 42,
      playerSlug: 'player-42',
      playerName: 'Player 42',
      playerPhoto: null,
      teamName,
      teamLogo: null,
      club: { slug: 'wydad-ac-968', countryCode: 'MA' },
      goals: 9,
      assists: 5,
    };
    const clubPath = `/${locale}/team/morocco/wydad-ac`;
    const playerPath = `/${locale}/player/player-42`;

    for (const players of [mapScorers([stat]), mapAssists([stat])]) {
      const table = renderToStaticMarkup(
        createElement(PlayerRanking, { title: 'Leaders', players, locale, linkClubs: true }),
      );
      const anchors = [...table.matchAll(/<a ([^>]*)>(.*?)<\/a>/gu)];
      expect(anchors).toHaveLength(2);
      expect(anchors[0][1]).toContain(`href="${clubPath}"`);
      expect(anchors[0][1]).toContain(`aria-label="${teamName}"`);
      expect(anchors[1][1]).toContain(`href="${playerPath}"`);
      expect(anchors[1][2]).toBe('<bdi>Player 42</bdi>');
      expect(anchors.every(([, , content]) => !content.includes('<a'))).toBe(true);
    }

    const withoutClub = mapScorers([{ ...stat, club: undefined }]);
    const fallback = renderToStaticMarkup(
      createElement(PlayerRanking, {
        title: 'Leaders',
        players: withoutClub,
        locale,
        linkClubs: true,
      }),
    );
    expect(fallback.match(/<a /g)).toHaveLength(1);
    expect(fallback).toContain(teamName);

    const unscoped = renderToStaticMarkup(
      createElement(PlayerRanking, { title: 'Leaders', players: mapScorers([stat]), locale }),
    );
    expect(unscoped).not.toContain(clubPath);
  });

  it('renders only the first 20 rows until the ranking is expanded', () => {
    const players = Array.from({ length: 25 }, (_, index) => ({
      id: index + 1,
      slug: `player-${index + 1}`,
      name: `Player ${index + 1}`,
      team: 'Club',
      teamLogo: null,
      value: 25 - index,
    }));
    const table = renderToStaticMarkup(
      createElement(PlayerRanking, { title: 'Goals', players, locale: 'en' }),
    );

    expect(table.match(/<td class="stand-pos">/g)).toHaveLength(20);
    expect(table).not.toContain('/joueur/player-21');
    expect(table).toContain('aria-expanded="false"');
  });
});
