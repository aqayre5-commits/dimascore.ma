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
  getCompetitionCalendarFixtures: async () => [
    {
      id: 7030,
      round: 'Regular Season - 7',
      roundNumber: 7,
      kickoffAt: new Date('2025-11-09T17:00:00Z'),
      homeTeamId: 976,
      awayTeamId: 968,
    },
    {
      id: 7031,
      round: null,
      roundNumber: null,
      kickoffAt: new Date('2025-11-10T17:00:00Z'),
      homeTeamId: 968,
      awayTeamId: 976,
    },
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
  it.each(['ar', 'fr', 'en'] as const)(
    'renders real dates and season-correct links in %s',
    async (locale) => {
      const props = {
        params: Promise.resolve({ locale, tournament: 'botola-pro', season: '2025' }),
      };
      const metadata = await generateMetadata(props);
      const [hub, calendar, round, fixtures] = paths[locale];
      const canonical = new URL(`${hub}/2025/${calendar}`, BASE_URL).href;
      const roundHref = `${hub}/2025/${round}/7`;
      expect(metadata.title).toMatch(/2025\/26.*\| DimaScore$/);
      expect(metadata.alternates?.canonical).toBe(canonical);
      expect(metadata.alternates?.languages).toMatchObject({
        en: new URL('/en/football/morocco/botola-pro/2025/calendar', BASE_URL).href,
        fr: new URL('/fr/football/maroc/botola-pro/2025/calendrier', BASE_URL).href,
        ar: new URL('/ar/كرة-القدم/المغرب/البطولة-الاحترافية/2025/البرنامج', BASE_URL).href,
      });

      const html = await new Response(
        await renderToReadableStream(await CalendarPage(props)),
      ).text();
      expect(html).toContain(`href="${roundHref}"`);
      expect(html).toContain(`href="${hub}/2025/${fixtures}"`);
      expect(html).toContain(`href="/${locale}/match/wydad-ac-vs-raja-ca-7031"`);
      expect(html).toContain('dateTime="2025-11-10"');
      expect(html).toContain(`${canonical}#schedule`);
      expect(html).toContain('#competition-200-season-2025-round-7');
    },
  );
});
