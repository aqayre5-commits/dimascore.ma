import { describe, expect, it } from 'vitest';
import {
  buildCompetitionRail,
  matchesRailSearch,
} from '@/components/match/centre/competition-rail-data';
import { getCupContent } from '@/lib/constants/cup-content';
import type { Locale } from '@/lib/i18n/config';
import ar from '@/lib/i18n/messages/ar.json';
import en from '@/lib/i18n/messages/en.json';
import fr from '@/lib/i18n/messages/fr.json';

const labels = { ar: ar.megaMenu, en: en.megaMenu, fr: fr.megaMenu };

function coveredCompetition(id: number) {
  return {
    id,
    name: {},
    slug: `provider-${id}`,
    logo: null,
    status: null,
    hasFixture: false,
  };
}

const covered = [
  ...[200, 201, 39, 140, 186, 61, 44, 822, 12, 2, 45, 143, 922, 31].map(coveredCompetition),
  { ...coveredCompetition(32), hasFixture: true },
  coveredCompetition(999999), // No registered public competition page.
];

const catalogue = (locale: Locale = 'en') => buildCompetitionRail(locale, covered, labels);

describe('shared competition rail data', () => {
  it('ranks the approved English Leagues and Cups first', () => {
    const [leagues, cups] = catalogue().groups;
    expect(leagues.id).toBe('leagues');
    expect(leagues.entries.slice(0, 4).map(({ label }) => label)).toEqual([
      'Botola Pro',
      'Premier League',
      'La Liga',
      'Algerian Ligue 1',
    ]);
    expect(cups.id).toBe('cups');
    expect(cups.entries.slice(0, 4).map(({ label }) => label)).toEqual([
      'Moroccan Throne Cup',
      'CAF Champions League',
      'UEFA Champions League',
      'FA Cup',
    ]);
  });

  it('fills unavailable shortlist slots with covered destinations', () => {
    const { groups } = buildCompetitionRail(
      'en',
      covered.filter(({ id }) => id !== 186 && id !== 2),
      labels,
    );
    expect(groups[0].entries.slice(0, 4).map(({ id }) => id)).toEqual([200, 39, 140, 61]);
    expect(groups[1].entries.slice(0, 4).map(({ id }) => id)).toEqual([822, 12, 45, 143]);
    const ids = groups.flatMap(({ entries }) => entries.map(({ id }) => id));
    expect(ids).not.toContain(999999);
    expect(ids).not.toContain(31);
    expect(ids).toContain(32);
  });

  it('keeps all 48 approved rail destinations in order without waiting for logo coverage', () => {
    const { openGroups, countriesHref } = buildCompetitionRail('en', [], labels);
    expect(openGroups.map(({ id, entries }) => [id, entries.map((entry) => entry.id)])).toEqual([
      [
        'popular',
        [
          200, 39, 140, 307, 12, 2, 822, 20, 186, 233, 202, 61, 78, 135, 201, 203, 301, 45, 143, 3,
          848,
        ],
      ],
      ['tournaments', [6, 1, 922, 8, 15, 4, 538, 973, 1015, 490, 587, 9, 5, 480, 524, 950, 920]],
      ['qualifiers', [29, 36, 953, 960]],
      ['womensClubs', [44, 142, 82, 139, 525, 1191]],
    ]);
    expect(countriesHref).toBe('/en/countries');
  });

  it.each(['en', 'ar', 'fr'] as const)(
    'keeps identity, edition and aliases stable in %s',
    (locale) => {
      const { openGroups, groups, countriesHref } = catalogue(locale);
      const all = groups.flatMap(({ entries }) => entries);
      expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
      const wafcon = all.find(({ id }) => id === 922);
      expect(new URL(wafcon!.href, 'https://dimascore.invalid').pathname).toBe(
        new URL(getCupContent(922)!.urls[locale]).pathname,
      );
      for (const query of ['Throne Cup', 'coupe du trone', 'كأْس الْعَرْش']) {
        expect(
          all
            .filter(({ searchTerms }) => matchesRailSearch(query, searchTerms))
            .map(({ id }) => id),
        ).toEqual([822]);
      }
      expect(
        all.filter(({ searchTerms }) => matchesRailSearch('EPL', searchTerms)).map(({ id }) => id),
      ).toEqual([39]);
      const approved = openGroups.flatMap(({ entries }) => entries);
      expect(new Set(approved.map(({ href }) => href)).size).toBe(48);
      expect(countriesHref).toBe(`/${locale}/countries`);
      const search = (query: string) =>
        approved.filter(({ searchTerms }) => matchesRailSearch(query, searchTerms));
      expect(search('Botola').map(({ id }) => id)).toEqual([200, 201]);
      expect(search('Botola Morocco').map(({ id }) => id)).toEqual([200, 201]);
      expect(search('UWCL').map(({ id }) => id)).toEqual([525]);
      expect(search('Algerie').map(({ id }) => id)).toEqual([186]);
      expect(search('WAFCON').map(({ id }) => id)).toEqual([922]);
      expect(search('CAF Confederation Cup')).toMatchObject([
        {
          id: 20,
          logo: '/competitions/rail/20-light.png',
          darkLogo: '/competitions/rail/20-dark.png',
        },
      ]);
      if (locale === 'en')
        expect(search('WAFCON')[0].href).toBe('/en/competition/africa/wafcon/2024');
    },
  );
});
