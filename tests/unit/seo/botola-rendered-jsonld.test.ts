import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server';
import { renderLeaguePage } from '@/app/[locale]/(app)/competition/[country]/[tournament]/render-league-page';
import { CompetitionTrackerPage } from '@/components/league/tracker/CompetitionTrackerPage';
import { BotolaSeasonOpenerPage } from '@/components/seo/BotolaSeasonOpenerPage';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { BASE_URL } from '@/lib/constants/site';
import type { FixtureWithTeams, StandingRow } from '@/lib/db/queries';
import type { TopPlayerRow } from '@/lib/db/queries/league';
import type { TeamSnapshot } from '@/lib/db/queries-hydrate';
import type { JsonLdGraph } from '@/lib/seo/jsonld';
import { botolaPublicPath } from '@/lib/seo/botola-public-routes';
import { playerHref } from '@/lib/seo/person-paths';
import { teamHref } from '@/lib/team/hub-paths';
import { botolaRoundPath } from '@/lib/seo/botola-round-urls';
import { botolaTrackerPath } from '@/lib/seo/botola-tracker-paths';
import { botolaSeasonOpenerPath } from '@/lib/seo/botola-season-opener';
import { competitionAlternates } from '@/lib/seo/competition-canonical';

const { fixturesByEdition, standingsByEdition, scorersByEdition } = vi.hoisted(() => ({
  fixturesByEdition: new Map<number, FixtureWithTeams[]>(),
  standingsByEdition: new Map<number, StandingRow[]>(),
  scorersByEdition: new Map<number, TopPlayerRow[]>(),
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
vi.mock('@/lib/seo/competition-calendar-data', () => ({
  hasCompetitionCalendarData: async (_id: number, year: number) =>
    year === 2024 || year === 2025,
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
vi.mock('@/lib/db/queries', () => ({
  getStandings: async (_db: unknown, _id: number, year: number) =>
    standingsByEdition.get(year) ?? [],
}));
vi.mock('@/lib/db/queries/league', () => ({
  getLeagueRounds: async () => [
    { roundNumber: 10, round: 'Regular Season - 10' },
    { roundNumber: 11, round: 'Regular Season - 11' },
  ],
  getCurrentRound: async () => 10,
  getLeagueFixtures: async (_db: unknown, _id: number, year: number) =>
    fixturesByEdition.get(year) ?? [],
  getCompetitionTeams: async () => [],
  getLeaguePlayerLeaders: async (
    _db: unknown,
    _id: number,
    year: number,
    _locale: string,
    _limit: number,
    metric: string,
  ) => {
    const rows = metric === 'goals' ? scorersByEdition.get(year) ?? [] : [];
    return { rows, source: rows.length ? 'recordedEvents' : null };
  },
  getLeagueStatsMeta: async () => ({ playerCount: 0, throughAt: null }),
}));
vi.mock('@/lib/db/queries/premier-league-clean-sheets', () => ({
  getCompetitionCleanSheets: async () => ({ complete: false, leaders: [] }),
}));
vi.mock('@/components/chrome/SeoBreadcrumb', () => ({ SeoBreadcrumb: () => null }));
vi.mock('@/components/match/centre/font', () => ({ mcFont: { variable: '' } }));
vi.mock('@/components/league/template/CompetitionPage', () => ({
  CompetitionPage: ({ section, stats }: { section?: string; stats: ReactNode }) =>
    section === 'stats' ? stats : null,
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
  const scripts = [...html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)];
  expect(scripts.length).toBeGreaterThan(0);
  return scripts.flatMap(([, script]) => (JSON.parse(script) as JsonLdGraph)['@graph']);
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

it.each(['ar', 'fr', 'en'] as const)(
  'connects the %s Premier League matchweek to its archived season',
  async (locale) => {
    const premierEntry = resolveCompetitionEntry('premier-league')!;
    const premier = {
      ...competition,
      id: premierEntry.competitionId,
      slug: 'premier-league',
      countryCode: 'GB',
      name: { ar: 'الدوري الإنجليزي الممتاز', fr: 'Premier League', en: 'Premier League' },
    };
    fixturesByEdition.set(2025, [fixture(8603, new Date('2025-11-02T15:00:00Z'))]);
    const markup = renderToStaticMarkup(
      await renderLeaguePage(premier, premierEntry, locale, locale, '2025', '10'),
    );
    const nodes = jsonLdNodes(markup);
    const url = competitionAlternates(premierEntry, locale, 2025, 2026, '/round/10').canonical;
    const leagueId = `${BASE_URL}/#competition-${premier.id}`;
    const seasonId = `${leagueId}-season-2025`;
    const roundId = `${seasonId}-round-10`;
    expect(nodes.find((node) => node['@id'] === `${url}#webpage`)).toMatchObject({
      about: { '@id': leagueId },
      isPartOf: expect.arrayContaining([{ '@id': roundId }]),
      mainEntity: { '@id': `${url}#fixtures` },
    });
    expect(nodes.find((node) => node['@id'] === roundId)).toMatchObject({
      '@type': 'Collection',
      isPartOf: { '@id': seasonId },
      url,
    });
    expect(nodes.find((node) => node['@id'] === seasonId)).toMatchObject({
      about: { '@id': leagueId },
      url: competitionAlternates(premierEntry, locale, 2025, 2026).canonical,
    });
  },
);

describe('rendered Botola Pro Calendar and Tracker JSON-LD', () => {
  it.each(['ar', 'fr', 'en'] as const)(
    'links %s Calendar rows directly to their matchweeks and previous Calendars',
    async (locale) => {
      const stream = await renderToReadableStream(await BotolaSeasonOpenerPage({ locale }));
      const html = await new Response(stream).text();
      for (const round of [10, 11]) {
        const href = `href="${botolaRoundPath(locale, round, 2026)}"`;
        expect(html.split(href)).toHaveLength(2);
      }
      expect(html).not.toContain('?matchweek=');
      for (const year of [2024, 2025]) {
        expect(html).toContain(`href="${botolaPublicPath(locale, `/${year}/calendar`)}"`);
      }
    },
  );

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

describe('rendered Botola Pro archive lists', () => {
  function verifiedArchive(year: number) {
    const teams = Array.from({ length: 16 }, (_, index) =>
      club(1_000 + index, `club-${index + 1}`, `Club ${index + 1}`),
    );
    const fixtures = teams.flatMap((homeTeam) =>
      teams.flatMap((awayTeam) => {
        if (homeTeam.id === awayTeam.id) return [];
        const homeWon = homeTeam.id < awayTeam.id;
        return [{
          ...fixture(homeTeam.id * 100 + awayTeam.id, new Date(`${year}-12-13T12:00:00Z`), 'FT'),
          homeTeam,
          awayTeam,
          homeTeamId: homeTeam.id,
          awayTeamId: awayTeam.id,
          homeScore: homeWon ? 1 : 0,
          awayScore: homeWon ? 0 : 1,
        }];
      }),
    );
    const rows = teams.map((team, index) => {
      const won = (teams.length - index - 1) * 2;
      const lost = index * 2;
      return {
        competitionId: competition.id,
        seasonYear: year,
        groupLabel: 'League',
        team,
        teamId: team.id,
        rank: index + 1,
        played: won + lost,
        won,
        drawn: 0,
        lost,
        goalsFor: won,
        goalsAgainst: lost,
        goalDiff: won - lost,
        points: won * 3,
        form: null,
        description: null,
      };
    });
    return { fixtures, rows };
  }

  it.each(['ar', 'fr', 'en'] as const)('links %s archive standings to the verified final order', async (locale) => {
    const year = 2025;
    const { fixtures, rows } = verifiedArchive(year);
    fixturesByEdition.set(year, fixtures);
    standingsByEdition.set(year, rows);
    const html = renderToStaticMarkup(
      await renderLeaguePage(competition, entry, locale, locale, String(year), undefined, {
        section: 'standings',
      }),
    );
    const nodes = jsonLdNodes(html);
    const url = new URL(botolaPublicPath(locale, `/${year}/standings`), BASE_URL).href;
    const listId = `${url}#standings`;
    expect(nodes.find((node) => node['@id'] === `${url}#webpage`)).toMatchObject({
      '@type': 'CollectionPage',
      mainEntity: { '@id': listId },
    });
    expect(nodes.find((node) => node['@id'] === listId)).toMatchObject({
      '@type': 'ItemList',
      numberOfItems: rows.length,
      itemListElement: rows.map(({ team, rank }) => ({
        position: rank,
        item: {
          '@type': 'SportsTeam',
          '@id': `${BASE_URL}/#team-${team.id}`,
          url: BASE_URL + teamHref(locale, team),
        },
      })),
    });
  });

  it('omits archive standings when the final match ledger is incomplete', async () => {
    const year = 2024;
    const { fixtures, rows } = verifiedArchive(year);
    fixturesByEdition.set(year, fixtures.slice(1));
    standingsByEdition.set(year, rows);
    const html = renderToStaticMarkup(
      await renderLeaguePage(competition, entry, 'en', 'en', String(year), undefined, {
        section: 'standings',
      }),
    );
    expect(jsonLdNodes(html)).not.toContainEqual(expect.objectContaining({ '@type': 'ItemList' }));
  });

  it.each(['ar', 'fr', 'en'] as const)('links %s archive stats to the visible scorers in the displayed order', async (locale) => {
    const year = 2025;
    const scorers = Array.from({ length: 22 }, (_, index) => ({
      playerId: 900 + index,
      playerSlug: `scorer-${index + 1}`,
      playerName: locale === 'ar' ? `لاعب ${index + 1}` : `Player ${index + 1}`,
      playerPhoto: null,
      teamName: 'Club',
      teamLogo: null,
      goals: 22 - index,
      assists: 0,
    }));
    scorersByEdition.set(year, scorers);
    const stream = await renderToReadableStream(
      await renderLeaguePage(competition, entry, locale, locale, String(year), undefined, {
        section: 'stats',
      }),
    );
    const nodes = jsonLdNodes(await new Response(stream).text());
    const url = new URL(botolaPublicPath(locale, `/${year}/stats`), BASE_URL).href;
    expect(nodes.find((node) => node['@id'] === `${url}#webpage`)).toMatchObject({
      '@type': 'CollectionPage',
    });
    expect(nodes.find((node) => node['@id'] === `${url}#top-scorers`)).toMatchObject({
      '@type': 'ItemList',
      mainEntityOfPage: { '@id': `${url}#webpage` },
      numberOfItems: 20,
      itemListElement: scorers.slice(0, 20).map((scorer, index) => ({
        position: index + 1,
        item: {
          '@type': 'Person',
          '@id': `${BASE_URL}/#player-${scorer.playerId}`,
          name: scorer.playerName,
          url: BASE_URL + playerHref(locale, scorer.playerSlug),
        },
      })),
    });
  });

  it('omits an archive stats list when no scorer data is available', async () => {
    const year = 2024;
    const stream = await renderToReadableStream(
      await renderLeaguePage(competition, entry, 'en', 'en', String(year), undefined, {
        section: 'stats',
      }),
    );
    expect(jsonLdNodes(await new Response(stream).text())).not.toContainEqual(
      expect.objectContaining({ '@type': 'ItemList' }),
    );
  });
});
