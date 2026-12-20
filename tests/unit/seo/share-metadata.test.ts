import { describe, expect, it, vi } from 'vitest';
import type { ResolvingMetadata } from 'next';
import { generateMetadata as competitionHubMetadata } from '@/app/[locale]/(app)/competition/[country]/[tournament]/page';
import { generateMetadata as competitionSeasonMetadata } from '@/app/[locale]/(app)/competition/[country]/[tournament]/[season]/page';
import { competitionBracketMetadata } from '@/app/[locale]/(app)/competition/[country]/[tournament]/competition-bracket';
import { generateMetadata as competitionTrackerMetadata } from '@/app/[locale]/(app)/competition/[country]/[tournament]/tracker/page';
import { generateMetadata as leagueSectionMetadata } from '@/app/[locale]/(app)/league-view/[tournament]/[tab]/[[...edition]]/page';
import { botolaTrackerRoute } from '@/components/league/tracker/BotolaTrackerRoute';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { BASE_URL } from '@/lib/constants/site';
import { botolaRoundPath } from '@/lib/seo/botola-round-urls';
import { botolaTrackerPath } from '@/lib/seo/botola-tracker-paths';
import { locales, type Locale } from '@/lib/i18n/config';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { competitionAlternates } from '@/lib/seo/competition-canonical';
import { competitionRoundMetadata } from '@/lib/seo/competition-round-metadata';
import { directoryIndexMetadata } from '@/lib/seo/country-directory-metadata';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';

function canonical(tournament: string, locale: Locale, year: number | null = null, suffix = '') {
  return competitionAlternates(resolveCompetitionEntry(tournament)!, locale, year, 2026, suffix)
    .canonical;
}

const getStandings = vi.hoisted(() => vi.fn(async () => [{ teamId: 1 }]));

vi.mock(
  '@/app/[locale]/(app)/competition/[country]/[tournament]/competition-content',
  async () => ({
    resolveEntry: (await import('@/lib/competitions/resolve-competition')).resolveCompetitionEntry,
    CompetitionContent: () => null,
  }),
);
vi.mock('next-intl/server', () => ({
  getTranslations: async () =>
    Object.assign((key: string, values?: { n: number }) => (values ? `${key} ${values.n}` : key), {
      has: () => true,
    }),
}));
vi.mock('next/cache', () => ({ cacheLife: () => undefined }));
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  connection: async () => undefined,
}));
vi.mock('@/lib/competitions/cached-competition', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/competitions/cached-competition')>()),
  getCachedCompetition: async (id: number) => {
    if (id === LEAGUE_IDS.CHAMPIONS_LEAGUE) {
      return {
        id,
        type: 'Cup',
        name: {
          en: 'UEFA Champions League',
          fr: 'Ligue des Champions',
          ar: 'دوري أبطال أوروبا',
        },
      };
    }
    if (id === 39) return { id, type: 'League', name: { fr: 'Premier League' } };
    return id === 44 ? { id, type: 'League', name: { en: "Women's Super League" } } : null;
  },
}));
vi.mock('@/lib/db/queries', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db/queries')>()),
  getStandings,
}));
vi.mock('@/components/league/tracker/CompetitionTrackerPage', () => ({
  CompetitionTrackerPage: () => null,
  resolveTrackerSelection: async (_id: number, year: number) => ({
    year,
    trackerYears: [2025, 2026],
  }),
  trackerRequestedSeason: (year: string) => Number(year),
}));
vi.mock('@/components/league/template/CompetitionBits', () => ({
  CompetitionMatchRow: () => null,
  PlayerRanking: () => null,
}));
vi.mock('@/app/[locale]/(app)/competition/[country]/[tournament]/render-league-page', () => ({
  getCachedLeagueOverview: async () => ({ fixtures: [{}], standings: [{}] }),
  getCachedLeagueStats: async () => ({ topScorers: [{}] }),
  renderLeaguePage: () => null,
}));
vi.mock('@/lib/home/player-stats.server', () => ({ getHomePlayerStats: async () => [] }));
vi.mock('@/lib/competitions/league-season-query', () => ({
  resolveCompetitionSeason: async (_id: number, requestedYear?: number) => {
    const seasonYear = requestedYear ?? 2026;
    return {
      seasonYear,
      currentSeasonYear: 2026,
      requestedOutOfWindow: false,
      seasons: [{ year: seasonYear, fixtureCount: 1 }],
    };
  },
}));
vi.mock('@/lib/competitions/season-redirect', () => ({
  requirePublicEdition: async () => ({ currentSeasonYear: 2026 }),
}));
vi.mock('@/lib/seo/competition-season-indexability', () => ({
  isCompetitionEditionIndexable: async () => true,
}));
vi.mock('@/lib/seo/competition-season-lookup', () => ({
  lookupCompetitionRounds: async (competitionId: number, year: number) => ({
    type: competitionId === 2 || competitionId === 525 ? 'Cup' : 'League',
    rounds:
      competitionId === 525
        ? [
            { round: '1st Qualifying Round Semi-finals', roundNumber: null },
            { round: '2nd Qualifying Round 3rd Place Finals', roundNumber: null },
          ]
        : [
            { round: 'Regular Season - 8', roundNumber: 8 },
            ...(competitionId === 2 ? [{ round: 'League Stage - 5', roundNumber: 5 }] : []),
            ...(competitionId === LEAGUE_IDS.BOTOLA_PRO_1 && year === 2025
              ? [{ round: 'Final', roundNumber: 37 }]
              : []),
          ],
    groupLabels: [],
  }),
}));

describe.each(locales)('Open Graph metadata in %s', (locale) => {
  it('describes the Champions League overview with available league-phase standings', async () => {
    const metadata = await competitionHubMetadata({
      params: Promise.resolve({ locale, country: 'uefa', tournament: 'uefa-champions-league' }),
    });
    const standings = {
      en: 'league-phase standings',
      fr: 'classement de la phase de ligue',
      ar: 'ترتيب مرحلة الدوري',
    }[locale];
    expect(metadata.title).toContain(standings);
    expect(metadata.title).toMatch(/ \| DimaScore$/);
    expect(metadata.description).toContain(standings);
    expect(metadata.alternates?.canonical).toBe(canonical('uefa-champions-league', locale));
    expect(metadata.openGraph).toMatchObject({ description: metadata.description });
    if (locale === 'fr') {
      expect(metadata.description).toContain('de la Ligue des champions 2026/27');
    }
  });

  it.each([2025, 2026])('shares the Botola Tracker’s selected %i season', async (year) => {
    const images = [{ url: new URL(`/${locale}/opengraph-image`, BASE_URL).href }];
    const parent = Promise.resolve({ openGraph: { images } }) as ResolvingMetadata;
    const metadata = await botolaTrackerRoute(locale).generateMetadata(
      {
        params: Promise.resolve({ locale }),
        searchParams: Promise.resolve({ season: String(year) }),
      },
      parent,
    );
    const url = new URL(botolaTrackerPath(locale, year), BASE_URL).href;
    expect(metadata.alternates?.canonical).toBe(url);
    expect(metadata.openGraph).toMatchObject({
      url,
      title: metadata.title,
      description: metadata.description,
      images,
    });
    expect(metadata.twitter).toMatchObject({
      title: metadata.title,
      description: metadata.description,
    });
  });

  it('shares the country directory index using its canonical URL', async () => {
    const metadata = await directoryIndexMetadata(locale);
    const url = new URL(`/${locale}/countries`, BASE_URL).href;
    expect(metadata.alternates?.canonical).toBe(url);
    expect(metadata.openGraph).toMatchObject({ url, images: [DEFAULT_SHARE_IMAGE] });
  });

  it('keeps file-based share artwork on a league hub', async () => {
    const metadata = await competitionHubMetadata({
      params: Promise.resolve({ locale, country: 'france', tournament: 'ligue-1' }),
    });
    const url = canonical('ligue-1', locale);
    expect(metadata.alternates?.canonical).toBe(url);
    expect(metadata.openGraph).toMatchObject({ url });
    expect(metadata.openGraph).not.toHaveProperty('images');
  });

  it.each([
    ['fifa', 'world-cup-2026'],
    ['caf', 'afcon-2025'],
    ['caf', 'wafcon-2024'],
    ['caf', 'wafcon-2026'],
  ])('shares the %s/%s edition without using a renderer image URL', async (country, tournament) => {
    const metadata = await competitionHubMetadata({
      params: Promise.resolve({ locale, country, tournament }),
    });
    const url = canonical(tournament, locale);
    expect(metadata.alternates?.canonical).toBe(url);
    expect(metadata.openGraph).toMatchObject({ url, images: [DEFAULT_SHARE_IMAGE] });
  });

  it.each(['fixtures', 'standings', 'stats'])(
    'shares league %s using its canonical URL',
    async (tab) => {
      for (const edition of [[], ['2025']]) {
        const metadata = await leagueSectionMetadata({
          params: Promise.resolve({ locale, tournament: 'fa-wsl', tab, edition }),
        });
        const url = canonical('fa-wsl', locale, edition.length ? 2025 : 2026, `/${tab}`);
        expect(metadata.alternates?.canonical).toBe(url);
        expect(metadata.title).toMatch(/ \| DimaScore$/);
        expect(metadata.description).toContain(edition.length ? '2025/26' : '2026/27');
        expect(metadata.openGraph).toMatchObject({
          url,
          description: metadata.description,
          images: [DEFAULT_SHARE_IMAGE],
        });
      }
    },
  );

  it('shares the season, round and bracket with an explicit fallback image', async () => {
    const league = { locale, country: 'france', tournament: 'ligue-1' };
    const season = await competitionSeasonMetadata({
      params: Promise.resolve({ ...league, season: '2025' }),
    });
    const round = await competitionRoundMetadata(locale, league.tournament, '8');
    const bracket = await competitionBracketMetadata({
      locale,
      country: 'uefa',
      tournament: 'uefa-champions-league',
    });

    for (const [metadata, url] of [
      [season, canonical('ligue-1', locale, 2025)],
      [round, canonical('ligue-1', locale, 2026, '/round/8')],
      [bracket, canonical('uefa-champions-league', locale, 2026, '/bracket')],
    ] as const) {
      expect(metadata.alternates?.canonical).toBe(url);
      expect(metadata.openGraph).toMatchObject({ url, images: [DEFAULT_SHARE_IMAGE] });
      expect(metadata.title).toMatch(/ \| DimaScore$/);
    }
    expect(round.description).toContain('2026/27 · roundNumber 8');
    expect(round.openGraph).toMatchObject({ description: round.description });
    expect(bracket.description).toContain('2026/27 · bracketPageTitle');
    expect(bracket.openGraph).toMatchObject({ description: bracket.description });
  });

  it('uses the translated league phase label for UEFA matchdays', async () => {
    const metadata = await competitionRoundMetadata(
      locale,
      'uefa-champions-league',
      'league-stage-5',
    );
    const label = 'leaguePhase · matchday 5';
    expect(metadata.title).toMatch(new RegExp(`${label} \\| DimaScore$`));
    expect(metadata.description).toContain(label);
    expect(metadata.alternates?.canonical).toBe(
      canonical('uefa-champions-league', locale, 2026, '/round/league-stage-5'),
    );
  });

  it('describes the selected league Tracker edition', async () => {
    const metadata = await competitionTrackerMetadata({
      params: Promise.resolve({ locale, country: 'england', tournament: 'premier-league' }),
      searchParams: Promise.resolve({ season: '2025' }),
    });
    const url = `${canonical('premier-league', locale, null, '/tracker')}?season=2025`;
    expect(metadata.alternates?.canonical).toBe(url);
    expect(metadata.title).toMatch(/2025\/26.* \| DimaScore$/);
    expect(metadata.description).toContain('2025/26');
    expect(metadata.robots).toMatchObject({ index: true });
    expect(metadata.openGraph).toMatchObject({ url });
  });

  it('describes the fixtures and results of archived tournament editions', async () => {
    const edition = await competitionSeasonMetadata({
      params: Promise.resolve({
        locale,
        country: 'world',
        tournament: 'world-cup',
        season: '2022',
      }),
    });
    expect(edition.description).toContain('2022');
    expect(edition.description).not.toEqual(edition.title);
    expect(edition.openGraph).toMatchObject({ description: edition.description });
  });
});

it('uses natural French wording on the Premier League overview', async () => {
  const metadata = await competitionHubMetadata({
    params: Promise.resolve({ locale: 'fr', country: 'england', tournament: 'premier-league' }),
  });
  expect(metadata.title).toBe(
    'Premier League 2026/27 : résultats, calendrier et classement | DimaScore',
  );
  expect(metadata.description).toContain('résultats de la Premier League 2026/27');
});

it('includes standings only for Champions League editions with a populated league-phase table', async () => {
  const params = (season: string) =>
    Promise.resolve({ locale: 'en', country: 'uefa', tournament: 'uefa-champions-league', season });
  const oldEdition = await competitionSeasonMetadata({ params: params('2023') });
  expect(oldEdition.title).toBe('UEFA Champions League 2023/24: fixtures and results | DimaScore');
  expect(oldEdition.description).not.toContain('league-phase standings');

  const leaguePhaseEdition = await competitionSeasonMetadata({ params: params('2024') });
  expect(leaguePhaseEdition.title).toContain('league-phase standings | DimaScore');

  getStandings.mockResolvedValueOnce([]);
  const emptyEdition = await competitionSeasonMetadata({ params: params('2025') });
  expect(emptyEdition.title).toBe(
    'UEFA Champions League 2025/26: fixtures and results | DimaScore',
  );
  expect(emptyEdition.description).not.toContain('league-phase standings');
});

it.each([
  ['en', 'world', 'world-cup', '2018', 'World Cup 2018 — Results and group standings'],
  ['en', 'world', 'world-cup', '2022', 'World Cup 2022 — Results and group standings'],
  ['ar', 'europe', 'euro', '2020', 'يورو 2020 — نتائج المباريات'],
  ['fr', 'europe', 'euro', '2020', 'Euro 2020 — Résultats des matchs'],
  ['fr', 'africa', 'afcon', '2021', 'CAN 2021 — Résultats des matchs'],
  ['fr', 'africa', 'afcon', '2023', 'CAN 2023 — Résultats et classements des groupes'],
  ['en', 'europe', 'euro', '2020', 'euro 2020: fixtures and results'],
])(
  'uses the expected archive title for %s/%s/%s/%s',
  async (locale, country, tournament, season, title) => {
    const metadata = await competitionSeasonMetadata({
      params: Promise.resolve({ locale, country, tournament, season }),
    });
    expect(metadata.title).toBe(`${title} | DimaScore`);
    expect(metadata.openGraph).toMatchObject({ title });
  },
);

it('retains generated competition images when a round defines its own Open Graph URL', async () => {
  const images = [
    { url: new URL('/en/competition/france/ligue-1/opengraph-image', BASE_URL).href },
  ];
  const parent = Promise.resolve({ openGraph: { images } }) as ResolvingMetadata;
  const metadata = await competitionRoundMetadata('en', 'ligue-1', '8', { parent });
  expect(metadata.openGraph).toMatchObject({
    url: canonical('ligue-1', 'en', 2026, '/round/8'),
    images,
  });
});

it.each([
  ['1st-qualifying-round-semi-finals', 'Qualifs 1 · Demi-finales'],
  ['2nd-qualifying-round-3rd-place-finals', 'Qualifs 2 · 3e place'],
])('keeps the qualifying round and stage in the French title for %s', async (round, label) => {
  const metadata = await competitionRoundMetadata('fr', 'uwcl', round);
  expect(metadata.title).toBe(`uwcl 2026/27 · ${label} | DimaScore`);
  expect(metadata.openGraph).toMatchObject({ title: `uwcl 2026/27 · ${label}` });
  expect(metadata.description).toContain(round.replace(/-/g, ' '));
});

it.each([
  ['ar', 'مباريات السد', 'مباريات matchday 8 من botolaPro 2025/26'],
  ['fr', 'Barrages d’accession et de maintien', 'botolaPro 2025/26 · matchday 8'],
  ['en', 'Promotion and relegation play-offs', 'botolaPro 2025/26 · roundNumber 8'],
] as const)(
  'labels archived Botola rounds on the existing %s URLs',
  async (locale, label, title) => {
    const metadata = await competitionRoundMetadata(locale, 'botola-pro', '37', { year: 2025 });
    expect(metadata.title).toBe(`botolaPro 2025/26 · ${label} | DimaScore`);
    expect(metadata.description).toContain(label);
    expect(metadata.openGraph).toMatchObject({ title: `botolaPro 2025/26 · ${label}` });
    expect(metadata.alternates?.canonical).toBe(
      new URL(botolaRoundPath(locale, 37, 2025), BASE_URL).href,
    );
    const regularRound = await competitionRoundMetadata(locale, 'botola-pro', '8', { year: 2025 });
    expect(regularRound.title).toBe(`${title} | DimaScore`);
  },
);
