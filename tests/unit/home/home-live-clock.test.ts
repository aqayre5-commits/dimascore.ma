import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { HomePage } from '@/components/home/HomePage';
import type { HomeFeaturedSnapshot } from '@/lib/home/editorial-types';
import type { HomeFixture } from '@/lib/home/model';
import ar from '@/lib/i18n/messages/ar.json';

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ prefetch: vi.fn() }),
}));

it('renders the Arabic live snapshot and Botola leaders in the initial HTML', () => {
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
  const props: ComponentProps<typeof HomePage> = {
    locale: 'ar',
    todayKey: '2026-12-05',
    selectedDay: '2026-12-05',
    now,
    dayKeys: ['2026-12-04', '2026-12-05', '2026-12-06'],
    fixtures: [fixture],
    competitions: {},
    editorialOrder: [],
    standings: [
      {
        id: 200,
        season: 2026,
        label: 'البطولة المغربية',
        href: '/ar/competitions/morocco/botola-pro',
        logo: null,
        rows: [],
      },
      {
        id: 39,
        season: 2026,
        label: 'الدوري الإنجليزي الممتاز',
        href: '/ar/competitions/england/premier-league',
        logo: null,
        rows: [],
      },
    ],
    initialTopScorers: {
      competitionId: 200,
      season: 2026,
      players: [
        {
          id: 42,
          slug: 'test-scorer-42',
          name: 'هداف البطولة',
          team: 'الوداد الرياضي',
          teamLogo: null,
          value: 8,
        },
      ],
    },
    featured,
    labels,
  };
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale: 'ar',
    timeZone: 'Africa/Casablanca',
    messages: ar,
    children: undefined,
  };
  const render = (overrides: Partial<typeof props> = {}) =>
    renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client },
        createElement(
          NextIntlClientProvider,
          intl,
          createElement(HomePage, { ...props, ...overrides }),
        ),
      ),
    );
  const html = render();

  expect(html.match(/>85′</g)).toHaveLength(2);
  expect(html).not.toContain('87′');
  expect(html).toContain('هداف البطولة');
  expect(html).toContain('test-scorer-42');
  expect(html).not.toContain(ar.home.loadingStats);
  expect(html).toContain('href="/ar/matches/2026-12-04"');
  expect(html).toContain('href="/ar/matches/2026-12-06"');

  const datedHeading = 'مباريات كرة القدم يوم 6 ديسمبر 2026';
  const dated = render({
    datedView: true,
    selectedDay: '2026-12-06',
    fixtures: [
      fixture,
      { ...fixture, id: 2, kickoffAt: new Date('2026-12-06T16:00:00Z'), statusCode: 'NS' },
    ],
    standings: [],
    labels: { ...labels, heading: datedHeading },
  });
  expect(dated).toContain('<h1 id="home-matches-title">' + datedHeading);
  expect(dated).toContain('href="/ar/match/2"');
  expect(dated).not.toContain('href="/ar/match/1"');
});
