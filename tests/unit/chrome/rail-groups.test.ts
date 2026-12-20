import { describe, expect, it } from 'vitest';
import {
  directoryEntries,
  groupRailEntries,
  INACTIVE_RAIL_COMPETITION_IDS,
  orderRailCompetitions,
  railCompetitionEntries,
  railGroupOf,
  RAIL_GROUP_ORDER,
} from '@/lib/constants/competition-directory';
import { getCupContent, getCupContentForSeason } from '@/lib/constants/cup-content';
import { listCompetitionFormats } from '@/lib/competitions/formats';

const entries = (locale: 'en' | 'fr' | 'ar' = 'en') =>
  directoryEntries(locale).map((e) => ({ id: e.competitionId, label: e.labelKey }));

describe('rail competition catalogue', () => {
  it('ranks the leading competitions together regardless of their format', () => {
    const list = entries().filter(({ label }) => label !== 'worldCup2026');

    expect(
      orderRailCompetitions(list, 'en')
        .slice(0, 6)
        .map(({ id }) => id),
    ).toEqual([6, 200, 39, 140, 2, 12]);
  });

  it('orders the complete Popular list across categories with a stable fallback', () => {
    const ordered = orderRailCompetitions(
      [
        { id: 1001, label: 'A national cup' },
        { id: 39, label: 'Premier League' },
        { id: 1003, label: 'Another league' },
        { id: 1, label: 'World Cup' },
        { id: 1002, label: 'Another league' },
        { id: 200, label: 'Botola Pro' },
        { id: 2, label: 'Champions League' },
      ],
      'en',
    );
    expect(ordered.map(({ id }) => id)).toEqual([1, 200, 39, 2, 1001, 1002, 1003]);
  });

  it('includes inactive qualifiers only when their registered hub has stored fixtures', () => {
    const covered = new Set([30, 32, 10, 1164]);
    const uncoveredIds = new Set(
      railCompetitionEntries('en', new Set()).map((entry) => entry.competitionId),
    );
    const coveredEntries = railCompetitionEntries('en', covered);
    const added = coveredEntries.filter((entry) => !uncoveredIds.has(entry.competitionId));
    expect(INACTIVE_RAIL_COMPETITION_IDS).toEqual([32, 31, 34, 30, 33, 37]);
    expect(added.map((entry) => entry.competitionId)).toEqual([32, 30]);
    expect(added.find((entry) => entry.competitionId === 32)?.href).toBe(
      '/en/football/europe/wc-qualifiers-europe',
    );
    expect(coveredEntries.map((entry) => entry.competitionId)).not.toContain(31);
  });

  it.each(['en', 'fr', 'ar'] as const)(
    'has one canonical rail entry per competition with its current WAFCON edition in %s',
    (locale) => {
      const catalogue = railCompetitionEntries(locale, new Set(INACTIVE_RAIL_COMPETITION_IDS));
      const editorial = directoryEntries(locale);
      expect(new Set(catalogue.map((entry) => entry.competitionId)).size).toBe(catalogue.length);
      expect(new Set(catalogue.map((entry) => entry.href)).size).toBe(catalogue.length);
      const wafcon = catalogue.find((entry) => entry.competitionId === 922)!;
      expect(wafcon.labelKey).toBe('wafcon2026');
      expect(wafcon.editionYear).toBe(2025);
      expect(new URL(wafcon.href, 'https://dimascore.invalid').pathname).toBe(
        new URL(getCupContent(922)!.urls[locale]).pathname,
      );
      expect(editorial.find((entry) => entry.competitionId === 922)?.labelKey).toBe('wafcon2024');
    },
  );

  it.each([
    [1, 2026, 'world/world-cup/2026', 'monde/coupe-du-monde/2026', 'العالم/كأس-العالم/2026'],
    [6, 2025, 'africa/afcon/2025', 'afrique/can/2025', 'إفريقيا/كأس-أمم-إفريقيا/2025'],
    [
      922,
      2024,
      'africa/wafcon/2024',
      'afrique/can-feminine/2024',
      'إفريقيا/كأس-أمم-إفريقيا-للسيدات/2024',
    ],
    [
      922,
      2025,
      'africa/wafcon/2026',
      'afrique/can-feminine/2026',
      'إفريقيا/كأس-أمم-إفريقيا-للسيدات/2026',
    ],
  ] as const)('uses localized editorial URLs for cup %s season %s', (id, year, en, fr, ar) => {
    const content = getCupContentForSeason(id, year)!;
    const expected = {
      en: '/en/football/' + en,
      fr: '/fr/football/' + fr,
      ar: '/ar/كرة-القدم/' + ar,
    };
    for (const locale of ['ar', 'fr', 'en'] as const) {
      expect(decodeURI(new URL(content.urls[locale]).pathname)).toBe(expected[locale]);
    }
  });
});

describe('rail Browse groups (type from the format registry)', () => {
  it('puts every visible competition in exactly one group, so nothing disappears', () => {
    const all = entries();
    const groups = groupRailEntries(all, 'en');
    const placed = groups.flatMap((g) => g.entries.map((e) => e.id));
    expect(placed).toHaveLength(all.length);
    expect(new Set(placed)).toEqual(new Set(all.map((e) => e.id)));
  });

  it('orders the groups Leagues, Cups, Tournaments, Qualifiers and drops empty ones', () => {
    const groups = groupRailEntries(entries(), 'en');
    expect(groups.map((g) => g.id)).toEqual(['leagues', 'cups', 'tournaments', 'qualifiers']);
    expect(groupRailEntries([{ id: 39, label: 'PL' }], 'en').map((g) => g.id)).toEqual(['leagues']);
    expect(RAIL_GROUP_ORDER[0]).toBe('leagues');
  });

  it('maps by the format kind: league, cups (domestic and continental club), tournaments, qualifiers', () => {
    expect(railGroupOf(200)).toBe('leagues'); // Botola Pro
    expect(railGroupOf(44)).toBe('leagues'); // women's league, still a league
    expect(railGroupOf(822)).toBe('cups'); // Coupe du Trône (domestic-cup)
    expect(railGroupOf(2)).toBe('cups'); // Champions League (league-phase-knockout)
    expect(railGroupOf(12)).toBe('cups'); // CAF Champions League
    expect(railGroupOf(1)).toBe('tournaments'); // World Cup (finals-tournament)
    expect(railGroupOf(6)).toBe('tournaments'); // AFCON
    expect(railGroupOf(5)).toBe('tournaments'); // Nations League (tiered-groups)
    expect(railGroupOf(29)).toBe('qualifiers'); // WC qualifiers Africa
  });

  it('does not guess: friendlies and ids with no format row go to Other', () => {
    expect(railGroupOf(10)).toBe('other');
    expect(railGroupOf(999999)).toBe('other');
  });

  it('every registered format kind has a group', () => {
    for (const f of listCompetitionFormats())
      expect(RAIL_GROUP_ORDER).toContain(railGroupOf(f.competitionId));
  });

  it('counts of the current registry: 17 leagues, 10 cups, 17 tournaments, 4 qualifiers', () => {
    const counts = Object.fromEntries(
      groupRailEntries(entries(), 'en').map((g) => [g.id, g.entries.length]),
    );
    expect(counts).toEqual({ leagues: 17, cups: 10, tournaments: 17, qualifiers: 4 });
  });

  it('lists the editorial (popular) order first, then the rest A to Z', () => {
    const leagues = groupRailEntries(
      [
        { id: 186, label: 'Algeria' },
        { id: 200, label: 'Botola Pro' },
        { id: 39, label: 'Premier League' },
        { id: 202, label: 'Tunisia' },
        { id: 203, label: 'Super Lig' },
      ],
      'en',
    )[0].entries.map((e) => e.id);
    expect(leagues).toEqual([200, 39, 186, 203, 202]);
  });
});
