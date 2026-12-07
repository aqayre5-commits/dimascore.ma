import { describe, expect, it, vi } from 'vitest';
import type { ResolvingMetadata } from 'next';
import { generateMetadata as competitionHubMetadata } from '@/app/[locale]/(app)/competition/[country]/[tournament]/page';
import { generateMetadata as competitionSeasonMetadata } from '@/app/[locale]/(app)/competition/[country]/[tournament]/[season]/page';
import { competitionBracketMetadata } from '@/app/[locale]/(app)/competition/[country]/[tournament]/competition-bracket';
import { BASE_URL } from '@/lib/constants/site';
import { locales } from '@/lib/i18n/config';
import { competitionRoundMetadata } from '@/lib/seo/competition-round-metadata';
import { directoryIndexMetadata } from '@/lib/seo/country-directory-metadata';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';

vi.mock(
  '@/app/[locale]/(app)/competition/[country]/[tournament]/competition-content',
  async () => ({
    resolveEntry: (await import('@/lib/competitions/resolve-competition')).resolveCompetitionEntry,
    CompetitionContent: () => null,
  }),
);
vi.mock('next-intl/server', () => ({
  getTranslations: async () => Object.assign((key: string) => key, { has: () => true }),
}));
vi.mock('next/cache', () => ({ cacheLife: () => undefined }));
vi.mock('@/lib/competitions/cached-competition', () => ({
  getCachedCompetition: async () => null,
}));
vi.mock('@/lib/competitions/league-season-query', () => ({
  resolveCompetitionSeason: async (_id: number, requestedYear?: number) => ({
    seasonYear: requestedYear ?? 2026,
    currentSeasonYear: 2026,
    requestedOutOfWindow: false,
  }),
}));
vi.mock('@/lib/competitions/season-redirect', () => ({
  requirePublicEdition: async () => ({ currentSeasonYear: 2026 }),
}));
vi.mock('@/lib/seo/competition-season-indexability', () => ({
  isCompetitionEditionIndexable: async () => true,
}));
vi.mock('@/lib/seo/competition-season-lookup', () => ({
  lookupCompetitionRounds: async (competitionId: number) => ({
    type: competitionId === 2 ? 'Cup' : 'League',
    rounds: [{ round: 'Regular Season - 8', roundNumber: 8 }],
    groupLabels: [],
  }),
}));

describe.each(locales)('Open Graph metadata in %s', (locale) => {
  it('shares the country directory index using its canonical URL', async () => {
    const metadata = await directoryIndexMetadata(locale);
    const url = new URL(`/${locale}/countries`, BASE_URL).href;
    expect(metadata.alternates?.canonical).toBe(url);
    expect(metadata.openGraph).toMatchObject({ url, images: [DEFAULT_SHARE_IMAGE] });
  });

  it.each([
    ['france', 'ligue-1', 'france/ligue-1'],
    ['fifa', 'world-cup-2026', 'world/world-cup/2026'],
  ])('keeps file-based share artwork on the %s/%s hub', async (country, tournament, path) => {
    const metadata = await competitionHubMetadata({
      params: Promise.resolve({ locale, country, tournament }),
    });
    const url = new URL(`/${locale}/competition/${path}`, BASE_URL).href;
    expect(metadata.alternates?.canonical).toBe(url);
    expect(metadata.openGraph).toMatchObject({ url });
    expect(metadata.openGraph).not.toHaveProperty('images');
  });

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

    for (const [metadata, path] of [
      [season, 'france/ligue-1/2025'],
      [round, 'france/ligue-1/round/8'],
      [bracket, 'europe/uefa-champions-league/bracket'],
    ] as const) {
      const url = new URL(`/${locale}/competition/${path}`, BASE_URL).href;
      expect(metadata.alternates?.canonical).toBe(url);
      expect(metadata.openGraph).toMatchObject({ url, images: [DEFAULT_SHARE_IMAGE] });
    }
  });
});

it('retains generated competition images when a round defines its own Open Graph URL', async () => {
  const images = [
    { url: new URL('/en/competition/france/ligue-1/opengraph-image', BASE_URL).href },
  ];
  const parent = Promise.resolve({ openGraph: { images } }) as ResolvingMetadata;
  const metadata = await competitionRoundMetadata('en', 'ligue-1', '8', { parent });
  expect(metadata.openGraph).toMatchObject({
    url: new URL('/en/competition/france/ligue-1/round/8', BASE_URL).href,
    images,
  });
});
