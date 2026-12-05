import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PlayerRanking } from '@/components/league/template/CompetitionBits';

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/components/shared/IntentLink', () => ({
  IntentLink: ({ href, children }: { href: string; children: ReactNode }) =>
    createElement('a', { href }, children),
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
