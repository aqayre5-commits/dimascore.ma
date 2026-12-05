import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { HomePage } from '@/components/home/HomePage';
import type { HomeFeaturedSnapshot } from '@/lib/home/editorial-types';
import type { HomeFixture } from '@/lib/home/model';
import ar from '@/lib/i18n/messages/ar.json';

it('renders the Arabic Home snapshot before applying a warm live cache', () => {
  const kickoffAt = new Date('2026-12-05T17:00:00Z');
  const now = Date.parse('2026-12-05T18:25:00Z');
  const fixture: HomeFixture = {
    id: 1,
    competitionId: 39,
    seasonYear: 2026,
    kickoffAt,
    liveRevision: 1,
    statusCode: '2H',
    minute: 85,
    round: null,
    roundNumber: null,
    homeTeamId: null,
    awayTeamId: null,
    homeScore: 1,
    awayScore: 0,
    homeScoreHt: 0,
    awayScoreHt: 0,
    homeScorePen: null,
    awayScorePen: null,
    venueId: null,
    homeTeam: null,
    awayTeam: null,
    venue: null,
  };
  const featured: HomeFeaturedSnapshot = {
    observedAt: now,
    refreshAt: now + 60_000,
    hero: {
      fixture: { ...fixture, kickoffAt: kickoffAt.toISOString() },
      competition: {
        id: 39,
        slug: 'premier-league',
        name: { ar: 'الدوري الإنجليزي الممتاز' },
        type: 'League',
        countryCode: 'EN',
        logoUrl: null,
        displayPriority: 1,
      },
    },
    upcoming: [],
  };
  const client = new QueryClient();
  client.setQueryData(['live-fixtures'], {
    fixtures: [{ ...fixture, minute: 87, liveRevision: 2 }],
  });
  client.setQueryData(['home-featured-morocco'], {
    ...featured,
    observedAt: now + 60_000,
    hero: null,
  });

  const labels = {
    ...ar.home,
    heading: ar.homepage.pageHeading,
    featuredMatch: ar.leaguePage.featuredMatch,
    today: ar.homepage.today,
    yesterday: ar.homepage.yesterday,
    tomorrow: ar.homepage.tomorrow,
    liveTag: ar.matchDetail.live,
    halfTime: ar.matchDetail.halfTime,
    fullTime: ar.matchDetail.fullTime,
    playerStats: {
      heading: ar.home.playerStats,
      chooseStat: ar.home.chooseStat,
      loading: ar.home.loadingStats,
      error: ar.home.statsError,
      retry: ar.home.retryStats,
    },
  };
  const home = createElement(HomePage, {
    locale: 'ar',
    todayKey: '2026-12-05',
    now,
    dayKeys: ['2026-12-05'],
    fixtures: [fixture],
    competitions: {},
    editorialOrder: [],
    standings: [],
    featured,
    labels,
  });
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale: 'ar',
    timeZone: 'Africa/Casablanca',
    messages: ar,
    children: undefined,
  };
  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(NextIntlClientProvider, intl, home),
    ),
  );

  expect(html.match(/>85′</g)).toHaveLength(2);
  expect(html).not.toContain('87′');
});
