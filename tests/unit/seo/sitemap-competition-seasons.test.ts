import { PgDialect } from 'drizzle-orm/pg-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_URL } from '@/lib/constants/site';
import { getChunkEntries } from '@/lib/seo/sitemap/data';

const { execute, getSitemapTrackerEditions } = vi.hoisted(() => ({
  execute: vi.fn(),
  getSitemapTrackerEditions:
    vi.fn<(ids: number[]) => Promise<Array<{ competitionId: number; year: number }>>>(),
}));
vi.mock('@/lib/db/client', () => ({ db: { execute } }));
vi.mock('@/lib/directory/country', () => ({ getDirectoryCountries: async () => [] }));
vi.mock('@/lib/competitions/standings-tracker-data', () => ({ getSitemapTrackerEditions }));

const dialect = new PgDialect();
const edition = {
  competition_id: 1015,
  year: 2027,
  current: true,
  start_date: '2026-09-20',
  end_date: '2027-03-30',
  type: 'Cup',
  round_number: null,
  fixture_count: 20,
  lm: '2026-11-18T17:00:00Z',
};

afterEach(() => {
  vi.useRealTimers();
  execute.mockReset();
  getSitemapTrackerEditions.mockReset();
});

describe('competition sitemap season windows', () => {
  function mockEdition(beforeStart = false) {
    getSitemapTrackerEditions.mockResolvedValue([]);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(beforeStart ? '2026-09-19T12:00:00Z' : '2026-12-06T12:00:00Z'));
    const fixtureRounds = [
      { ...edition, round: 'Quarter-finals' },
      { ...edition, round: 'Semi-finals' },
      { ...edition, round: 'Final' },
    ];
    execute
      .mockResolvedValueOnce({ rows: [{ competition_id: edition.competition_id, lm: edition.lm }] })
      .mockResolvedValueOnce({ rows: [{ lm: edition.lm }] })
      .mockResolvedValueOnce({ rows: fixtureRounds })
      .mockResolvedValueOnce({
        rows: beforeStart ? [] : [{ competition_id: edition.competition_id, year: edition.year }],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
  }

  it('lists AFCON U23 qualifiers that start before their provider edition year', async () => {
    mockEdition();
    const rows = await getChunkEntries({ kind: 'static', id: 'static' });
    const editionQuery = dialect.sqlToQuery(execute.mock.calls[2][0]).sql;
    expect(editionQuery).toContain('s.start_date::text AS start_date');
    expect(editionQuery).toContain('s.end_date::text AS end_date');

    const ar = encodeURI(`${BASE_URL}/ar/كرة-القدم/إفريقيا/كأس-أمم-إفريقيا-تحت-23`);
    const languages = {
      ar,
      en: `${BASE_URL}/en/football/africa/afcon-u23`,
      fr: `${BASE_URL}/fr/football/afrique/can-u23`,
      'x-default': ar,
    };
    const roundSegment = { ar: encodeURI('الجولة'), fr: 'journee', en: 'round' };
    for (const locale of ['ar', 'en', 'fr'] as const) {
      const hub = rows.find((row) => row.url === languages[locale]);
      expect(hub?.alternates?.languages).toEqual(languages);
      expect(hub?.lastModified).toEqual(new Date(edition.lm));
      expect(
        rows.filter((row) => row.url.startsWith(`${languages[locale]}/`)).map(({ url }) => url),
      ).toEqual(
        ['1st', '2nd', '3rd'].map(
          (round) => `${languages[locale]}/${roundSegment[locale]}/${round}-qualifying-round`,
        ),
      );
    }
  });

  it('lists the published Botola tracker seasons with reciprocal language targets', async () => {
    mockEdition();
    getSitemapTrackerEditions.mockResolvedValue([{ competitionId: 200, year: 2025 }]);
    const rows = await getChunkEntries({ kind: 'static', id: 'static' });
    const arabic = encodeURI(
      `${BASE_URL}/ar/كرة-القدم/المغرب/البطولة-الاحترافية/تطور-ترتيب-البطولة?season=2025`,
    );
    const languages = {
      ar: arabic,
      en: `${BASE_URL}/en/football/morocco/botola-pro/tracker?season=2025`,
      fr: `${BASE_URL}/fr/football/maroc/botola-pro/evolution-du-classement?season=2025`,
      'x-default': arabic,
    };
    for (const locale of ['ar', 'en', 'fr'] as const) {
      expect(rows.find((row) => row.url === languages[locale])?.alternates?.languages).toEqual(
        languages,
      );
    }
    expect(rows.some(({ url }) => url.includes('/tracker?season=2026'))).toBe(false);
    expect(rows.some(({ url }) => url.includes('/competition/morocco/botola-pro'))).toBe(false);
  });

  it('lists only verified league trackers using their localized canonical season URLs', async () => {
    mockEdition();
    getSitemapTrackerEditions.mockResolvedValue([
      { competitionId: 39, year: 2024 },
      { competitionId: 2, year: 2026 },
    ]);
    const entries = await getChunkEntries({ kind: 'static', id: 'static' });
    const ar = encodeURI(
      `${BASE_URL}/ar/كرة-القدم/إنجلترا/الدوري-الإنجليزي-الممتاز/تطور-ترتيب-البطولة?season=2024`,
    );
    const languages = {
      ar,
      fr: `${BASE_URL}/fr/football/angleterre/premier-league/evolution-du-classement?season=2024`,
      en: `${BASE_URL}/en/football/england/premier-league/tracker?season=2024`,
      'x-default': ar,
    };
    expect(getSitemapTrackerEditions).toHaveBeenCalledTimes(1);
    expect(getSitemapTrackerEditions).toHaveBeenCalledWith(expect.arrayContaining([39, 140, 200]));
    expect(getSitemapTrackerEditions.mock.calls[0][0]).not.toContain(2);
    for (const url of [languages.ar, languages.fr, languages.en]) {
      expect(entries.find((entry) => entry.url === url)?.alternates?.languages).toEqual(languages);
    }
    expect(entries.filter(({ url }) => url.includes('?season='))).toHaveLength(3);
  });

  it('links directly to the localized Algerian round in all three languages', async () => {
    getSitemapTrackerEditions.mockResolvedValue([]);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));
    const league = {
      ...edition,
      competition_id: 186,
      year: 2026,
      type: 'League',
      round: 'Regular Season - 9',
      round_number: 9,
      fixture_count: 8,
    };
    execute
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [league] })
      .mockResolvedValueOnce({ rows: [{ competition_id: 186, year: 2026 }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const entries = await getChunkEntries({ kind: 'static', id: 'static' });
    const ar = encodeURI(`${BASE_URL}/ar/كرة-القدم/الجزائر/الدوري-الجزائري/الجولة/9`);
    const languages = {
      ar,
      fr: `${BASE_URL}/fr/football/algerie/ligue-1-algerie/journee/9`,
      en: `${BASE_URL}/en/football/algeria/algeria-ligue-1/round/9`,
      'x-default': ar,
    };
    for (const url of [languages.ar, languages.fr, languages.en]) {
      expect(entries.find((entry) => entry.url === url)?.alternates?.languages).toEqual(languages);
    }
    expect(entries.some(({ url }) => url.endsWith('/ligue-1-algerie/round/9'))).toBe(false);
  });

  it('omits the competition and its rounds before qualifying starts', async () => {
    mockEdition(true);
    const rows = await getChunkEntries({ kind: 'static', id: 'static' });
    expect(rows.some(({ url }) => url.includes('/en/football/africa/afcon-u23'))).toBe(false);
  });

  it('lists Calendar and Champions League views only for covered public editions', async () => {
    getSitemapTrackerEditions.mockResolvedValue([]);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));
    const ucl = {
      ...edition,
      competition_id: 2,
      year: 2026,
      start_date: '2026-07-08',
      end_date: '2027-06-05',
      calendar_fixture_count: 20,
      round: 'League Stage - 5',
    };
    execute
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          ucl,
          { ...ucl, year: 2025, current: false, calendar_fixture_count: 0 },
          { ...ucl, year: 2024, current: false },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { competition_id: 2, year: 2026 },
          { competition_id: 2, year: 2025 },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ competition_id: 2, season_year: 2026 }] })
      .mockResolvedValueOnce({ rows: [{ competition_id: 2, season_year: 2026 }] });

    const rows = await getChunkEntries({ kind: 'static', id: 'static' });
    const hubs = {
      ar: `${BASE_URL}/ar/كرة-القدم/أوروبا/دوري-أبطال-أوروبا`,
      en: `${BASE_URL}/en/football/europe/uefa-champions-league`,
      fr: `${BASE_URL}/fr/football/europe/ligue-des-champions`,
    };
    for (const section of [
      { ar: '/2026/البرنامج', en: '/2026/calendar', fr: '/2026/calendrier' },
      { ar: '/المباريات', en: '/fixtures', fr: '/matchs' },
      { ar: '/الإحصائيات', en: '/stats', fr: '/statistiques' },
      { ar: '/2025/المباريات', en: '/2025/fixtures', fr: '/2025/matchs' },
    ]) {
      const ar = encodeURI(hubs.ar + section.ar);
      const languages = { ar, en: hubs.en + section.en, fr: hubs.fr + section.fr, 'x-default': ar };
      for (const url of new Set(Object.values(languages))) {
        expect(rows.find((row) => row.url === url)?.alternates?.languages).toEqual(languages);
      }
    }
    for (const excluded of ['/2025/calendar', '/2025/stats', '/2024/calendar', '/standings']) {
      expect(rows.some(({ url }) => url === hubs.en + excluded)).toBe(false);
    }
    const coverageQuery = dialect.sqlToQuery(execute.mock.calls[5][0]).sql;
    expect(coverageQuery).toContain('seasons.competition_id');
    expect(coverageQuery).toContain('FROM fixture_events e');
  });

  it('publishes one localized cluster for each named edition and the dedicated Botola Calendar', async () => {
    getSitemapTrackerEditions.mockResolvedValue([]);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));
    const editions = [
      { competition_id: 1, year: 2026 },
      { competition_id: 6, year: 2025 },
      { competition_id: 922, year: 2024 },
      { competition_id: 922, year: 2025 },
      { competition_id: 200, year: 2026 },
    ];
    execute
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: editions.map((season) => ({
          ...edition,
          ...season,
          start_date: `${season.year}-09-01`,
          end_date: `${season.year + 1}-07-31`,
          calendar_fixture_count: 1,
          round: 'Regular Season - 1',
          round_number: 1,
          type: season.competition_id === 200 ? 'League' : 'Cup',
        })),
      })
      .mockResolvedValueOnce({ rows: editions })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const rows = await getChunkEntries({ kind: 'static', id: 'static' });
    expect(new Set(rows.map(({ url }) => url)).size).toBe(rows.length);
    for (const path of [
      '/en/football/world/world-cup/2026',
      '/en/football/africa/afcon/2025',
      '/en/football/africa/wafcon/2024',
      '/en/football/africa/wafcon/2026',
      '/en/football/morocco/botola-pro/2026/calendar',
    ]) {
      const row = rows.find(({ url }) => url === BASE_URL + path);
      const alternates = row?.alternates?.languages;
      expect(alternates).toEqual({
        ar: expect.stringContaining('/ar/'),
        fr: expect.stringContaining('/fr/'),
        en: BASE_URL + path,
        'x-default': alternates?.ar,
      });
      for (const alternate of Object.values(alternates!)) {
        expect(rows.filter(({ url }) => url === alternate)).toHaveLength(1);
      }
    }
  });
});
