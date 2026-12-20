import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { PREMIER_LEAGUE_ID } from '@/lib/competitions/premier-league-featured';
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
    ['ar', '/ar/كرة-القدم/المغرب/البطولة-الاحترافية', 'الجولة', 'مباريات السد'],
    ['fr', '/fr/football/maroc/botola-pro', 'journee', 'Barrages d’accession et de maintien'],
    ['en', '/en/football/morocco/botola-pro', 'round', 'Promotion and relegation play-offs'],
  ] as const)(
    'links a %s play-off to its published season and round',
    async (locale, hub, round, label) => {
      await expect(getMatchNavigation(playOff, locale)).resolves.toMatchObject({
        competitionHref: `${hub}/2025`,
        roundHref: `${hub}/2025/${round}/37`,
        roundLabel: label,
      });
    },
  );

  it('retains the current Botola hub and the year on its round URL', async () => {
    const match = { ...playOff, seasonYear: 2026, round: 'Regular Season - 9', roundNumber: 9 };
    await expect(getMatchNavigation(match, 'fr')).resolves.toMatchObject({
      competitionHref: '/fr/football/maroc/botola-pro',
      roundHref: '/fr/football/maroc/botola-pro/2026/journee/9',
    });
  });

  it('does not link an unpublished Botola edition to the current season', async () => {
    vi.mocked(resolveCompetitionSeason).mockResolvedValueOnce({
      seasonYear: 2026,
      seasons: [],
      currentSeasonYear: 2026,
      requestedOutOfWindow: true,
    });
    await expect(getMatchNavigation(playOff, 'fr')).resolves.toMatchObject({
      competitionHref: null,
      roundHref: undefined,
      roundLabel: 'Barrages d’accession et de maintien',
    });
  });

  it('does not guess the Botola edition after a failed lookup', async () => {
    vi.mocked(resolveCompetitionSeason).mockRejectedValueOnce(new Error('Season data unavailable'));
    await expect(getMatchNavigation(playOff, 'ar')).resolves.toMatchObject({
      competitionHref: null,
      roundHref: undefined,
      roundLabel: 'مباريات السد',
    });
  });

  it('retains the league hub fallback outside Botola Pro', async () => {
    vi.mocked(resolveCompetitionSeason).mockResolvedValueOnce({
      seasonYear: 2026,
      seasons: [],
      currentSeasonYear: 2026,
      requestedOutOfWindow: true,
    });
    const match = {
      ...playOff,
      competition: {
        ...playOff.competition,
        id: PREMIER_LEAGUE_ID,
        countryCode: 'GB',
      },
    };
    await expect(getMatchNavigation(match, 'en')).resolves.toMatchObject({
      competitionHref: '/en/football/england/premier-league',
      editionHref: null,
      roundHref: undefined,
    });
  });

  it('links an archived non-Botola fixture to its exact edition and published matchweek', async () => {
    const match = {
      ...playOff,
      round: 'Regular Season - 9',
      roundNumber: 9,
      competition: {
        ...playOff.competition,
        id: PREMIER_LEAGUE_ID,
        countryCode: 'GB',
      },
    };
    await expect(getMatchNavigation(match, 'en')).resolves.toMatchObject({
      competitionHref: '/en/football/england/premier-league/2025',
      editionHref: '/en/football/england/premier-league/2025',
      roundHref: '/en/football/england/premier-league/2025/round/9',
      roundKey: '9',
    });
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
