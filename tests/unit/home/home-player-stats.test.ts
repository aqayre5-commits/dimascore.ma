import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { HomePlayerStats } from '@/components/home/HomePlayerStats';
import type { HomePlayerStatsSnapshot } from '@/lib/home/player-stats';
import en from '@/lib/i18n/messages/en.json';

const initialTopScorers: HomePlayerStatsSnapshot = {
  competitionId: 200,
  season: 2026,
  players: [
    {
      id: 42,
      slug: 'test-scorer-42',
      name: 'Example Scorer',
      team: 'Wydad AC',
      teamLogo: null,
      value: 8,
    },
  ],
};

function renderStats(competitionId: number, season: number, snapshot = initialTopScorers): string {
  const client = new QueryClient();
  const stats = createElement(HomePlayerStats, {
    competitionId,
    competitionName: 'Example League',
    season,
    locale: 'en',
    labels: {
      heading: en.home.playerStats,
      chooseStat: en.home.chooseStat,
      loading: en.home.loadingStats,
      error: en.home.statsError,
      retry: en.home.retryStats,
    },
    initialTopScorers: snapshot,
  });
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale: 'en',
    messages: en,
    timeZone: 'UTC',
    children: undefined,
  };
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(NextIntlClientProvider, intl, stats),
    ),
  );
}

it.each([
  { competitionId: 39, season: 2026 },
  { competitionId: 200, season: 2025 },
])(
  'keeps initial scorers scoped to their league and season ($competitionId, $season)',
  ({ competitionId, season }) => {
    const html = renderStats(competitionId, season);
    expect(html).not.toContain('Example Scorer');
    expect(html).toContain(en.home.loadingStats);
  },
);

it('renders the empty-data state for an empty server snapshot', () => {
  const html = renderStats(200, 2026, { ...initialTopScorers, players: [] });
  expect(html).toContain(en.leaguePage.noDataForCompetition);
  expect(html).not.toContain(en.home.loadingStats);
});
