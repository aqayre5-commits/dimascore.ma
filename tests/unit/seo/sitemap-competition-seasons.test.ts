import { PgDialect } from 'drizzle-orm/pg-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_URL } from '@/lib/constants/site';
import { getChunkEntries } from '@/lib/seo/sitemap/data';

const { execute, getStandingsTrackerSeasons } = vi.hoisted(() => ({
  execute: vi.fn(),
  getStandingsTrackerSeasons: vi.fn<() => Promise<number[]>>(),
}));
vi.mock('@/lib/db/client', () => ({ db: { execute } }));
vi.mock('@/lib/directory/country', () => ({ getDirectoryCountries: async () => [] }));
vi.mock('@/lib/competitions/standings-tracker-data', () => ({ getStandingsTrackerSeasons }));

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
  getStandingsTrackerSeasons.mockReset();
});

describe('competition sitemap season windows', () => {
  function mockEdition(beforeStart = false) {
    getStandingsTrackerSeasons.mockResolvedValue([]);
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
    getStandingsTrackerSeasons.mockResolvedValue([2025]);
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

  it('links directly to the localized Algerian round in all three languages', async () => {
    getStandingsTrackerSeasons.mockResolvedValue([]);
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
});
