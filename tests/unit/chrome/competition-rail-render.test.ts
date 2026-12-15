import { createElement, type ComponentProps, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CompetitionCategoryList,
  CompetitionFavourites,
  CompetitionRail,
} from '@/components/match/centre/CompetitionRail';
import type { CompetitionRailProps } from '@/components/match/centre/competition-rail-data';
import en from '@/lib/i18n/messages/en.json';
import type { FavPlayer } from '@/lib/favourites/store';

const followedComps = vi.hoisted(() => new Set<number>());
const savedPlayers = vi.hoisted(() => [] as FavPlayer[]);

vi.mock('@/hooks/useFollows', () => ({
  useFollows: () => ({ followedComps, savedPlayers }),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/en/competition/england/premier-league/tracker',
  useRouter: () => ({ prefetch: vi.fn() }),
}));
const botola = {
  id: 200,
  label: 'Botola Pro',
  href: '/en/competition/morocco/botola-pro',
  logo: null,
  searchTerms: [],
};
const throneCup = {
  id: 822,
  label: 'Moroccan Throne Cup',
  href: '/en/competition/morocco/coupe-du-trone',
  logo: null,
  searchTerms: [],
};
const premier = {
  id: 39,
  label: 'Premier League',
  href: '/en/competition/england/premier-league',
  logo: null,
  searchTerms: [],
};
const confederationCup = {
  id: 20,
  label: 'CAF Confederation Cup',
  href: '/en/competition/africa/caf-confederation-cup',
  logo: '/competitions/rail/20-light.png',
  darkLogo: '/competitions/rail/20-dark.png',
  searchTerms: [],
};
const props: CompetitionRailProps = {
  countriesHref: '/en/countries',
  groups: [
    { id: 'leagues', entries: [botola, premier] },
    { id: 'cups', entries: [throneCup] },
  ],
  openGroups: [
    { id: 'popular', entries: [botola, premier, throneCup, confederationCup] },
    { id: 'tournaments', entries: [] },
    { id: 'qualifiers', entries: [] },
    { id: 'womensClubs', entries: [] },
  ],
};

function renderWithIntl(children: ReactNode) {
  const intlProps: ComponentProps<typeof NextIntlClientProvider> = {
    locale: 'en',
    timeZone: 'UTC',
    messages: { matchCentre: { rail: en.matchCentre.rail } },
    children,
  };

  return renderToStaticMarkup(createElement(NextIntlClientProvider, intlProps));
}

describe('shared competition rail navigation', () => {
  it('places the competition destinations once in the approved open sequence', () => {
    const rail = renderWithIntl(createElement(CompetitionRail, props));
    const ordered = [
      'Popular competitions',
      'Tournaments',
      'Find a competition',
      'Qualifiers',
      'Women’s club competitions',
      'Country directory',
    ];
    const positions = ordered.map((label) => rail.indexOf(label));
    expect(positions).not.toContain(-1);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    for (const entry of [botola, premier, throneCup, confederationCup]) {
      expect(rail.split('href="' + entry.href + '"')).toHaveLength(2);
    }
    expect(rail).toMatch(
      /class="competition-rail-mark competition-rail-mark--light"[^>]*src="\/competitions\/rail\/20-light\.png"[^>]*width="22"[^>]*height="22"/,
    );
    expect(rail).toMatch(
      /class="competition-rail-mark competition-rail-mark--dark"[^>]*src="\/competitions\/rail\/20-dark\.png"[^>]*width="22"[^>]*height="22"/,
    );
    expect(rail).toMatch(
      /<a[^>]*aria-current="location"[^>]*href="\/en\/competition\/england\/premier-league"/,
    );
    expect(rail).toMatch(
      /<\/div><a[^>]*data-rail-country-directory="true"[^>]*href="\/en\/countries"/,
    );
    expect(rail).not.toContain('By type');
    expect(rail).not.toContain('Favourites');
  });

  it('shows the full existing category in its own navigation view', () => {
    const moreEntries = Array.from({ length: 3 }, (_, i) => ({
      id: i + 900,
      label: 'League ' + (i + 1),
      href: '/en/competition/morocco/league-' + (i + 1),
      logo: null,
      searchTerms: [],
    }));
    const groups = [
      { id: 'leagues' as const, entries: [...props.groups[0].entries, ...moreEntries] },
      props.groups[1],
    ];
    const list = renderWithIntl(
      createElement(CompetitionCategoryList, { groups, category: 'leagues' }),
    );

    expect(list).toContain('data-rail-category="leagues"');
    expect(list).toContain('aria-label="Find a competition"');
    expect(list).toContain('href="' + moreEntries[2].href + '"');
    expect(list).toMatch(
      /<a[^>]*aria-current="location"[^>]*href="\/en\/competition\/england\/premier-league"/,
    );
    expect(list).not.toContain(throneCup.href);
    expect(list).not.toContain('By country');
    expect(list).not.toContain('<h2');
  });
});

describe('standalone favourites', () => {
  beforeEach(() => {
    followedComps.clear();
    savedPlayers.length = 0;
  });

  it('preserves the saved order and ignores unavailable competitions', () => {
    followedComps.add(822).add(99999).add(200);
    const saved = renderWithIntl(createElement(CompetitionFavourites, { groups: props.groups }));
    expect(saved).toContain('data-competition-favourites');
    expect(saved).toContain('aria-label="Favourites"');
    expect(saved).not.toContain('99999');
    expect(saved).not.toContain('Premier League');
    expect(saved.indexOf(throneCup.label)).toBeLessThan(saved.indexOf(botola.label));
  });

  it('lists a followed player by canonical profile and supports ID-only entries', () => {
    savedPlayers.push({ id: 9, t: 1, n: 'Achraf Hakimi', slug: 'a-hakimi-9' }, { id: 10, t: 2 });
    const saved = renderWithIntl(createElement(CompetitionFavourites, { groups: props.groups }));
    expect(saved).toContain('>Players</h2>');
    expect(saved).toContain('href="/en/player/a-hakimi-9"');
    expect(saved).toContain('>Achraf Hakimi</bdi>');
    expect(saved).toContain('href="/en/player/10"');
    expect(saved).not.toContain('No saved competitions or players');
  });

  it('shows the empty state when no saved competition or player is available', () => {
    followedComps.add(99999);
    const saved = renderWithIntl(createElement(CompetitionFavourites, { groups: props.groups }));
    expect(saved).toContain('No saved competitions or players');
    expect(saved).not.toContain('href=');
  });
});
