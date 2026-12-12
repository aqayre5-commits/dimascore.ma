import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { getCompetitionRouteRounds } from '@/lib/seo/competition-round-metadata';
import { getMatchNavigation } from '@/lib/seo/match-navigation';

vi.mock('@/lib/competitions/league-season-query', () => ({
  resolveCompetitionSeason: vi.fn(),
}));
vi.mock('@/lib/seo/competition-round-metadata', () => ({
  getCompetitionRouteRounds: vi.fn(),
}));
vi.mock('@/lib/directory/country', () => ({ getDirectoryCountry: async () => null }));
vi.mock('next-intl/server', () => ({
  getTranslations: async () => (_key: string, values: { n: number }) => String(values.n),
}));

const playOff = {
  competition: {
    id: LEAGUE_IDS.BOTOLA_PRO_1,
    slug: 'botola-pro',
    name: { en: 'Botola Pro' },
    countryCode: 'MA',
    type: 'League',
    logoUrl: null,
  },
  seasonYear: 2025,
  round: 'Final',
  roundNumber: 37,
  groupLabel: null,
};

describe('match round navigation', () => {
  beforeEach(() => {
    vi.mocked(resolveCompetitionSeason).mockImplementation(async (_competition, year = 2026) => ({
      seasonYear: year,
      seasons: [],
      currentSeasonYear: 2026,
      requestedOutOfWindow: false,
    }));
    vi.mocked(getCompetitionRouteRounds).mockResolvedValue({
      type: 'League',
      rounds: [
        { round: 'Regular Season - 9', roundNumber: 9 },
        { round: 'Final', roundNumber: 37 },
      ],
      groupLabels: [],
    });
  });

  it.each([
    ['ar', '/ar/كرة-القدم/المغرب/البطولة-الاحترافية/2025/الجولة/37', 'مباريات السد'],
    ['fr', '/fr/football/maroc/botola-pro/2025/journee/37', 'Barrages d’accession et de maintien'],
    ['en', '/en/football/morocco/botola-pro/2025/round/37', 'Promotion and relegation play-offs'],
  ] as const)('uses the published %s play-off URL and label', async (locale, roundHref, label) => {
    await expect(getMatchNavigation(playOff, locale)).resolves.toMatchObject({
      roundHref,
      roundLabel: label,
    });
  });

  it('retains the year for the current season’s Botola round', async () => {
    const match = { ...playOff, seasonYear: 2026, round: 'Regular Season - 9', roundNumber: 9 };
    const navigation = await getMatchNavigation(match, 'fr');
    expect(navigation.roundHref).toBe('/fr/football/maroc/botola-pro/2026/journee/9');
  });

  it('keeps the play-off label as text when the round is absent from the published snapshot', async () => {
    vi.mocked(getCompetitionRouteRounds).mockResolvedValueOnce({
      type: 'League',
      rounds: [],
      groupLabels: [],
    });
    await expect(getMatchNavigation(playOff, 'en')).resolves.toMatchObject({
      roundHref: undefined,
      roundLabel: 'Promotion and relegation play-offs',
    });
  });
});
