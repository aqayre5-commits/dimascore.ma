import { describe, expect, it, vi } from 'vitest';
import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server';
import { renderLeaguePage } from '@/app/[locale]/(app)/competition/[country]/[tournament]/render-league-page';
import { CompetitionTrackerPage } from '@/components/league/tracker/CompetitionTrackerPage';
import type { CompetitionPageProps } from '@/components/league/template/CompetitionPage';
import { BotolaSeasonOpenerPage } from '@/components/seo/BotolaSeasonOpenerPage';
import { PREMIER_LEAGUE_ID } from '@/lib/competitions/premier-league-featured';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { BASE_URL } from '@/lib/constants/site';
import type { FixtureWithTeams } from '@/lib/db/queries';
import type { TeamSnapshot } from '@/lib/db/queries-hydrate';
import type { JsonLdGraph } from '@/lib/seo/jsonld';
import { botolaCalendarPath } from '@/lib/seo/botola-calendar-urls';
import { botolaRoundPath } from '@/lib/seo/botola-round-urls';
import { botolaTrackerPath } from '@/lib/seo/botola-tracker-paths';
import { botolaSeasonOpenerPath } from '@/lib/seo/botola-season-opener';

const { fixturesByEdition, renderCompetition } = vi.hoisted(() => ({
  fixturesByEdition: new Map<number, FixtureWithTeams[]>(),
  renderCompetition: vi.fn<(props: CompetitionPageProps) => null>(() => null),
}));

vi.mock('next/cache', () => ({ cacheLife: () => undefined }));
vi.mock('next-intl/server', () => ({
  getTranslations: async () => Object.assign((key: string) => key, { has: () => true }),
  setRequestLocale: () => undefined,
}));
vi.mock('@/lib/competitions/league-season-query', () => ({
  resolveCompetitionSeason: async (_id: number, year = 2026) => ({
    seasonYear: year,
    currentSeasonYear: 2026,
    seasons: [2026, 2025, 2024].map((edition) => ({ year: edition, fixtureCount: 2 })),
  }),
}));
vi.mock('@/lib/competitions/cached-competition', () => ({
  getCachedCompetition: async () => competition,
}));
vi.mock('@/lib/competitions/standings-tracker-data', () => ({
  getStandingsTrackerSeasons: async () => [2026, 2025],
  getStandingsTrackerEdition: async () => ({
    teams: [],
    weeks: [{ number: 10, rows: [] }],
    roundPageNumbers: [10],
  }),
}));
vi.mock('@/lib/directory/country', () => ({ getDirectoryCountry: async () => null }));
vi.mock('@/lib/db/queries', () => ({ getStandings: async () => [] }));
vi.mock('@/lib/db/queries/league', () => ({
  getLeagueRounds: async () => [
    { roundNumber: 10, round: 'Regular Season - 10' },
    { roundNumber: 11, round: 'Regular Season - 11' },
  ],
  getCurrentRound: async () => 10,
  getLeagueFixtures: async (_db: unknown, _id: number, year: number) =>
    fixturesByEdition.get(year) ?? [],
  getCompetitionTeams: async () => [],
}));
vi.mock('@/components/chrome/SeoBreadcrumb', () => ({ SeoBreadcrumb: () => null }));
vi.mock('@/components/match/centre/font', () => ({ mcFont: { variable: '' } }));
vi.mock('@/components/league/template/CompetitionPage', () => ({
  CompetitionPage: renderCompetition,
  LeagueStatsPanel: () => null,
}));
vi.mock('@/components/league/template/PremierLeagueMatchweek', () => ({
  CompetitionXI: () => null,
}));
vi.mock('@/components/league/template/CompetitionBits', () => ({
  CompetitionIdentity: () => null,
}));
vi.mock('@/components/league/template/LeagueNavigation', () => ({
  LeagueNavigation: () => null,
}));
vi.mock('@/components/league/tracker/StandingsTracker', () => ({
  StandingsTracker: () => null,
}));

const competition = {
  id: LEAGUE_IDS.BOTOLA_PRO_1,
  slug: 'botola-pro',
  name: { en: 'Botola Pro', fr: 'Botola Pro', ar: 'البطولة الاحترافية' },
  countryCode: 'MA',
  type: 'League',
  logoUrl: null,
  logoStatus: null,
};
const entry = resolveCompetitionEntry('botola-pro')!;

function jsonLdNodes(html: string) {
  const script = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)?.[1];
  expect(script).toBeDefined();
  return (JSON.parse(script!) as JsonLdGraph)['@graph'];
}

function club(id: number, slug: string, name: string): TeamSnapshot {
  return {
    id,
    slug,
    name: { en: name },
    shortName: {},
    code: null,
    countryCode: 'MA',
    logoUrl: null,
    isNational: false,
  };
}

function fixture(id: number, kickoffAt: Date, statusCode = 'NS'): FixtureWithTeams {
  return {
    id,
    round: 'Regular Season - 10',
    roundNumber: 10,
    kickoffAt,
    statusCode,
    homeTeamId: null,
    awayTeamId: null,
    homeScore: null,
    awayScore: null,
    homeScoreHt: null,
    awayScoreHt: null,
    homeScorePen: null,
    awayScorePen: null,
    venueId: null,
    homeTeam: null,
    awayTeam: null,
    venue: null,
  };
}

describe('rendered Botola Pro matchweek JSON-LD', () => {
  it.each([
    ['en', 2026],
    ['fr', 2025],
    ['ar', 2025],
  ] as const)('lists the fixtures on the canonical %s %i Round 10 page', async (locale, year) => {
    const homeTeam = club(968, 'wydad-ac-968', 'Wydad AC');
    const awayTeam = club(976, 'raja-ca-976', 'Raja CA');
    fixturesByEdition.set(year, [
      {
        ...fixture(8002, new Date(`${year}-12-14T16:00:00Z`)),
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeTeam,
        awayTeam,
      },
      fixture(8001, new Date(`${year}-12-13T16:00:00Z`)),
      fixture(8003, new Date(`${year}-12-15T16:00:00Z`), 'PST'),
    ]);
    const html = renderToStaticMarkup(
      await renderLeaguePage(competition, entry, locale, locale, String(year), '10'),
    );
    const nodes = jsonLdNodes(html);
    const url = new URL(botolaRoundPath(locale, 10, year), BASE_URL).href;
    const leagueId = `${BASE_URL}/#competition-200`;
    expect(nodes.filter((node) => node['@id'] === leagueId)).toEqual([
      expect.objectContaining({ '@type': 'SportsOrganization' }),
    ]);
    expect(nodes.find((node) => node['@id'] === `${url}#webpage`)).toMatchObject({
      about: { '@id': leagueId },
      mainEntity: { '@id': `${url}#fixtures` },
    });
    expect(nodes.find((node) => node['@id'] === `${url}#fixtures`)).toMatchObject({
      '@type': 'ItemList',
      numberOfItems: 2,
      itemListElement: [
        { position: 1, url: `${BASE_URL}/${locale}/match/8001` },
        { position: 2, url: `${BASE_URL}/${locale}/match/wydad-ac-vs-raja-ca-8002` },
      ],
    });
  });

  it('omits the fixture list when the stored round has no listed games', async () => {
    fixturesByEdition.set(2025, []);
    const html = renderToStaticMarkup(
      await renderLeaguePage(competition, entry, 'en', 'en', '2025', '11'),
    );
    expect(html).toContain(`"about":{"@id":"${BASE_URL}/#competition-200"}`);
    expect(html).not.toContain('"@type":"ItemList"');
    expect(html).not.toContain('"mainEntity"');
  });
});

describe('Premier League Calendar and matchweek navigation', () => {
  it.each([
    ['ar', 2026],
    ['fr', 2025],
    ['en', 2024],
  ] as const)('links the %s %i Overview and Fixtures to the same edition', async (locale, year) => {
    const premier = {
      ...competition,
      id: PREMIER_LEAGUE_ID,
      slug: 'premier-league',
      countryCode: 'GB-ENG',
    };
    const premierEntry = resolveCompetitionEntry(premier.slug)!;
    const root = `/${locale}/competition/england/premier-league`;
    const edition = year === 2026 ? root : `${root}/${year}`;

    renderToStaticMarkup(
      await renderLeaguePage(premier, premierEntry, locale, locale, String(year)),
    );
    expect(renderCompetition.mock.lastCall?.[0].calendarLink?.href).toBe(
      `${root}/${year}/calendar`,
    );

    renderToStaticMarkup(
      await renderLeaguePage(premier, premierEntry, locale, locale, String(year), undefined, {
        section: 'fixtures',
        selectedMatchweek: 11,
      }),
    );
    expect(renderCompetition.mock.lastCall?.[0]).toMatchObject({
      calendarLink: { href: `${root}/${year}/calendar` },
      roundPageHrefs: { 10: `${edition}/round/10`, 11: `${edition}/round/11` },
      selectedMatchweek: 11,
    });

    for (const [round, neighbor, direction] of [
      [10, 11, 'next'],
      [11, 10, 'previous'],
    ] as const) {
      renderToStaticMarkup(
        await renderLeaguePage(premier, premierEntry, locale, locale, String(year), String(round)),
      );
      const roundPage = renderCompetition.mock.lastCall?.[0];
      expect(roundPage?.section).toBe('fixtures');
      expect(roundPage?.defaultRound).toBe(round);
      expect(roundPage?.calendarLink?.href).toBe(`${root}/${year}/calendar`);
      expect(roundPage?.sectionHrefs?.fixtures).toBe(`${edition}/fixtures`);
      expect(Object.entries(roundPage?.roundNavigation ?? {}).filter(([, href]) => href)).toEqual([
        [direction, `${edition}/round/${neighbor}`],
      ]);
    }
  });
});

describe('rendered Botola Pro Calendar and Tracker JSON-LD', () => {
  it.each(['ar', 'fr', 'en'] as const)('connects the %s Calendar page to its league entity', async (locale) => {
    const stream = await renderToReadableStream(await BotolaSeasonOpenerPage({ locale }));
    const nodes = jsonLdNodes(await new Response(stream).text());
    const calendar = new URL(botolaSeasonOpenerPath(locale), BASE_URL).href;
    const leagueId = `${BASE_URL}/#competition-200`;
    expect(nodes.find((node) => node['@id'] === `${calendar}#webpage`)).toMatchObject({
      url: calendar,
      about: { '@id': leagueId },
      breadcrumb: { '@id': `${calendar}#breadcrumb` },
    });
    expect(nodes).toContainEqual(expect.objectContaining({
      '@id': `${calendar}#breadcrumb`,
      '@type': 'BreadcrumbList',
    }));
    expect(nodes.filter((node) => node['@id'] === leagueId)).toEqual([
      expect.objectContaining({ '@type': 'SportsOrganization' }),
    ]);
  });

  it.each(['ar', 'fr', 'en'] as const)('uses direct, season-specific URLs in the %s Calendars', async (locale) => {
    for (const year of [2024, 2025, 2026]) {
      const html = renderToStaticMarkup(await BotolaSeasonOpenerPage({ locale, year }));
      expect(html).toContain(`href="${botolaRoundPath(locale, 10, year)}"`);
      expect(html).toContain(`href="${botolaRoundPath(locale, 11, year)}"`);
      expect(html).not.toContain('?matchweek=');
      expect(html.includes('startDateBody')).toBe(year === 2026);
      if (year === 2026) {
        for (const archiveYear of [2024, 2025]) {
          expect(html).toContain(`href="${botolaCalendarPath(locale, archiveYear)}"`);
        }
      }
    }
  });

  it.each([2026, 2025])('connects the %i Tracker page with published data', async (year) => {
    const stream = await renderToReadableStream(
      CompetitionTrackerPage({
        params: Promise.resolve({ locale: 'en', tournament: 'botola-pro' }),
        searchParams: Promise.resolve({ season: String(year) }),
        localizedBotola: true,
      }),
    );
    const nodes = jsonLdNodes(await new Response(stream).text());
    const tracker = new URL(botolaTrackerPath('en', year), BASE_URL).href;
    const leagueId = `${BASE_URL}/#competition-200`;
    expect(nodes.find((node) => node['@id'] === `${tracker}#webpage`)).toMatchObject({
      about: { '@id': leagueId },
    });
    expect(nodes.filter((node) => node['@id'] === leagueId)).toEqual([
      expect.objectContaining({ '@type': 'SportsOrganization' }),
    ]);
  });

  it('omits the Tracker graph for an edition without coverage', async () => {
    const stream = await renderToReadableStream(
      CompetitionTrackerPage({
        params: Promise.resolve({ locale: 'en', tournament: 'botola-pro' }),
        searchParams: Promise.resolve({ season: '2024' }),
        localizedBotola: true,
      }),
    );
    expect(await new Response(stream).text()).not.toContain('application/ld+json');
  });
});
