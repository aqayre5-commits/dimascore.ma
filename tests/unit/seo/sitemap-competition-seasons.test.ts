import { PgDialect } from 'drizzle-orm/pg-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_URL } from '@/lib/constants/site';
import { getChunkEntries } from '@/lib/seo/sitemap/data';

const { execute } = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock('@/lib/db/client', () => ({ db: { execute } }));
vi.mock('@/lib/directory/country', () => ({ getDirectoryCountries: async () => [] }));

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
});

describe('competition sitemap season windows', () => {
  function mockEdition(beforeStart = false) {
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

    const path = '/competition/africa/afcon-u23';
    const languages = {
      ar: `${BASE_URL}/ar${path}`,
      en: `${BASE_URL}/en${path}`,
      fr: `${BASE_URL}/fr${path}`,
      'x-default': `${BASE_URL}/ar${path}`,
    };
    for (const locale of ['ar', 'en', 'fr'] as const) {
      const hub = rows.find((row) => row.url === languages[locale]);
      expect(hub?.alternates?.languages).toEqual(languages);
      expect(hub?.lastModified).toEqual(new Date(edition.lm));
      expect(
        rows.filter((row) => row.url.startsWith(`${languages[locale]}/`)).map(({ url }) => url),
      ).toEqual(
        ['1st', '2nd', '3rd'].map(
          (round) => `${languages[locale]}/round/${round}-qualifying-round`,
        ),
      );
    }
  });

  it('omits the competition and its rounds before qualifying starts', async () => {
    mockEdition(true);
    const rows = await getChunkEntries({ kind: 'static', id: 'static' });
    expect(rows.some(({ url }) => url.includes('/competition/africa/afcon-u23'))).toBe(false);
  });
});
