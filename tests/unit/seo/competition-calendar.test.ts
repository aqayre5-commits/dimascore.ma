import { createTranslator } from 'next-intl';
import { renderToReadableStream } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import CalendarPage, {
  generateMetadata,
} from '@/app/[locale]/(app)/competition-calendar/[tournament]/[season]/page';
import { BASE_URL } from '@/lib/constants/site';
import ar from '@/lib/i18n/messages/ar.json';
import en from '@/lib/i18n/messages/en.json';
import fr from '@/lib/i18n/messages/fr.json';
import type { Locale } from '@/lib/i18n/config';

const messages = { ar, en, fr };
vi.mock('next-intl/server', () => ({
  getTranslations: async ({ locale, namespace }: { locale: Locale; namespace: keyof typeof en }) =>
    createTranslator({ locale, messages: messages[locale], namespace }),
  setRequestLocale: () => undefined,
}));
vi.mock('@/lib/competitions/cached-competition', () => ({
  getCachedCompetition: async () => ({
    name: { en: 'Botola Pro', fr: 'Botola Pro', ar: 'البطولة الاحترافية' },
    type: 'League',
    countryCode: 'MA',
  }),
}));
vi.mock('@/lib/competitions/season-redirect', () => ({
  requirePublicEdition: async () => ({ currentSeasonYear: 2026 }),
}));
vi.mock('@/lib/seo/competition-season-indexability', () => ({
  isCompetitionEditionIndexable: async () => true,
}));
vi.mock('@/lib/seo/competition-calendar-data', () => ({
  getCompetitionCalendarFixtures: async (_competitionId: number, year: number) => [
    {
      id: 7030,
      round: 'Regular Season - 7',
      roundNumber: 7,
      kickoffAt: new Date(`${year}-11-09T17:00:00Z`),
      homeTeamId: 976,
      awayTeamId: 968,
    },
    {
      id: 7031,
      round: null,
      roundNumber: null,
      kickoffAt: new Date(`${year}-11-10T17:00:00Z`),
      homeTeamId: 968,
      awayTeamId: 976,
    },
    ...(year === 2025
      ? [
          {
            id: 7032,
            round: 'Relegation Play-offs',
            roundNumber: 37,
            kickoffAt: new Date('2026-05-24T17:00:00Z'),
            homeTeamId: 976,
            awayTeamId: 968,
          },
        ]
      : []),
  ],
  getCalendarTeams: async () =>
    new Map([
      [968, { slug: 'wydad-ac-968', name: { en: 'Wydad AC' }, shortName: {}, code: null }],
      [976, { slug: 'raja-ca-976', name: { en: 'Raja CA' }, shortName: {}, code: null }],
    ]),
}));
vi.mock('@/components/chrome/SeoBreadcrumb', () => ({ SeoBreadcrumb: () => null }));
vi.mock('@/components/match/centre/font', () => ({ mcFont: { variable: '' } }));

const paths = {
  en: ['/en/football/morocco/botola-pro', 'calendar', 'round', 'fixtures'],
  fr: ['/fr/football/maroc/botola-pro', 'calendrier', 'journee', 'matchs'],
  ar: ['/ar/كرة-القدم/المغرب/البطولة-الاحترافية', 'البرنامج', 'الجولة', 'المباريات'],
} as const;

describe('archived competition Calendar', () => {
  it.each(
    (['ar', 'fr', 'en'] as const).flatMap((locale) =>
      [2024, 2025].map((year) => [locale, year] as const),
    ),
  )('renders dates and canonical matchweek links in %s for season %i', async (locale, year) => {
    const props = {
      params: Promise.resolve({ locale, tournament: 'botola-pro', season: String(year) }),
    };
    const metadata = await generateMetadata(props);
    const [hub, calendar, round, fixtures] = paths[locale];
    const canonical = new URL(`${hub}/${year}/${calendar}`, BASE_URL).href;
    const roundBase = `${hub}/${year}/${round}`;
    const seasonLabel = `${year}/${String(year + 1).slice(-2)}`;
    expect(metadata.title).toMatch(new RegExp(`${seasonLabel}.*\\| DimaScore$`));
    expect(metadata.alternates?.canonical).toBe(canonical);
    expect(metadata.alternates?.languages).toMatchObject({
      en: new URL(`/en/football/morocco/botola-pro/${year}/calendar`, BASE_URL).href,
      fr: new URL(`/fr/football/maroc/botola-pro/${year}/calendrier`, BASE_URL).href,
      ar: new URL(`/ar/كرة-القدم/المغرب/البطولة-الاحترافية/${year}/البرنامج`, BASE_URL).href,
    });

    const html = await new Response(await renderToReadableStream(await CalendarPage(props))).text();
    expect(html).toContain(`href="${roundBase}/7"`);
    expect(html).toContain(`href="${hub}/${year}/${fixtures}"`);
    expect(html).not.toContain('?matchweek=');
    if (year === 2025) expect(html).toContain(`href="${roundBase}/37"`);
    expect(html).toContain(`href="/${locale}/match/wydad-ac-vs-raja-ca-7031"`);
    expect(html).toContain(`dateTime="${year}-11-10"`);
    expect(html).toContain(`${canonical}#schedule`);
    expect(html).toContain(`#competition-200-season-${year}-round-7`);
  });
});
