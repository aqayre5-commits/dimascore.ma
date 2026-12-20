import { createTranslator } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import { BASE_URL } from '@/lib/constants/site';
import type { Locale } from '@/lib/i18n/config';
import ar from '@/lib/i18n/messages/ar.json';
import en from '@/lib/i18n/messages/en.json';
import fr from '@/lib/i18n/messages/fr.json';
import {
  countryDirectoryMetadata,
  directoryIndexMetadata,
} from '@/lib/seo/country-directory-metadata';
import { buildDirectoryPageGraph, countryDirectoryEntity } from '@/lib/seo/directory-jsonld';
import {
  countriesDirectoryPath,
  countryDirectoryHref,
  countryDirectoryPath,
  countryDirectoryRenderPath,
  countryDirectorySelection,
  countryDirectoryView,
  countryRankingsPath,
  normalizeCountryDirectoryCode,
  isCountryDirectoryPath,
  lionsAbroadPath,
  parseCountryDirectoryPath,
  rewriteCountryDirectoryPath,
} from '@/lib/seo/country-directory-url';

vi.mock('next-intl/server', () => ({
  getTranslations: async ({ locale }: { locale: Locale }) =>
    createTranslator({ locale, messages: { ar, en, fr }[locale], namespace: 'countryDirectory' }),
}));

describe('country directory paths', () => {
  it('uses locale prefixes and one canonical path for Morocco', () => {
    expect(countriesDirectoryPath('fr')).toBe('/fr/countries');
    expect(countryRankingsPath('ar')).toBe('/ar/countries#fifa-rankings');
    for (const locale of ['ar', 'en', 'fr'] as const) {
      const legacy = `/${locale}/edition/maroc`;
      const canonical = `/${locale}/country/morocco`;
      expect(countryDirectoryPath(locale, 'ma')).toBe(canonical);
      expect(countryDirectoryRenderPath(locale, 'MA')).toBe(legacy);
      expect(rewriteCountryDirectoryPath(legacy, locale)).toBe(canonical);
      expect(rewriteCountryDirectoryPath(`/${locale}/country/ma`, locale)).toBe(canonical);
      expect(parseCountryDirectoryPath(canonical)?.code).toBe('MA');
      expect(lionsAbroadPath(locale)).toBe(`${canonical}/lions-abroad`);
    }
  });

  it.each([
    ['dz', 'algeria'],
    ['tn', 'tunisia'],
    ['fr', 'france'],
    ['gb-eng', 'england'],
    ['es', 'spain'],
    ['de', 'germany'],
    ['it', 'italy'],
    ['eg', 'egypt'],
    ['sa', 'saudi-arabia'],
    ['ae', 'uae'],
    ['tr', 'turkey'],
  ])('resolves %s country-code links directly to %s in all supported languages', (code, slug) => {
    for (const locale of ['ar', 'en', 'fr'] as const) {
      const canonical = `/${locale}/country/${slug}`;
      const renderer = `/${locale}/country/${code}`;
      expect(countryDirectoryPath(locale, code)).toBe(canonical);
      expect(rewriteCountryDirectoryPath(renderer, locale)).toBe(canonical);
      expect(rewriteCountryDirectoryPath(`/${locale}/country/${code.toUpperCase()}`, locale)).toBe(
        canonical,
      );
      expect(parseCountryDirectoryPath(canonical)).toEqual({ locale, code: code.toUpperCase() });
      expect(countryDirectoryRenderPath(locale, code)).toBe(renderer);
    }
  });

  it('normalizes the provider codes for nations including the home associations', () => {
    expect(normalizeCountryDirectoryCode('gb-sct')).toBe('GB-SCT');
    expect(countryDirectoryPath('fr', 'GB-SCT')).toBe('/fr/country/gb-sct');
    expect(normalizeCountryDirectoryCode('GB-CAN')).toBeNull();
    expect(normalizeCountryDirectoryCode('FR/DE')).toBeNull();
    expect(() => countryDirectoryPath('en', '../fr')).toThrow(RangeError);
  });

  it.each([
    ['الإمارات/UAE', 'ae', 'uae'],
    ['ألمانيا/GER', 'de', 'germany'],
    ['الجزائر/ALG', 'dz', 'algeria'],
    ['مصر/EGY', 'eg', 'egypt'],
    ['إسبانيا/ESP', 'es', 'spain'],
    ['فرنسا/FRA', 'fr', 'france'],
    ['إنجلترا/ENG', 'gb-eng', 'england'],
    ['إيطاليا/ITA', 'it', 'italy'],
    ['المغرب/MAR', 'ma', 'morocco'],
    ['السعودية/KSA', 'sa', 'saudi-arabia'],
    ['تونس/TUN', 'tn', 'tunisia'],
    ['تركيا/TUR', 'tr', 'turkey'],
  ])('resolves the published Arabic country alias %s', (suffix, country, slug) => {
    const legacy = encodeURI(`/ar/كرة-القدم/دولة/${suffix}`);
    expect(parseCountryDirectoryPath(legacy)).toEqual({
      locale: 'ar',
      code: country.toUpperCase(),
    });
    expect(rewriteCountryDirectoryPath(legacy, 'ar')).toBe(`/ar/country/${slug}`);
    expect(rewriteCountryDirectoryPath(legacy, 'fr')).toBe(`/fr/country/${slug}`);
  });

  it('rejects an unknown legacy federation code', () => {
    expect(parseCountryDirectoryPath('/ar/كرة-القدم/دولة/مصر/XYZ')).toEqual({
      locale: 'ar',
      code: null,
    });
  });

  it('recognizes each directory pathname for intent-only chrome links', () => {
    expect(
      [
        '/en/countries',
        '/fr/countries/',
        '/fr/edition/maroc',
        '/ar/country/fr/',
        '/ar/country/france',
        '/en/country/gb-eng',
        '/en/country/england',
        '/fr/country/algeria',
        '/ar/country/tunisia',
      ].every(isCountryDirectoryPath),
    ).toBe(true);
    expect(
      [
        '/en',
        '/en/competition/france/ligue-1',
        '/en/edition/autre',
        '/en/country/fr/teams',
        '/fr/countries/rankings/',
        '/ar/countries/national-teams',
      ].some(isCountryDirectoryPath),
    ).toBe(false);
  });

  it('builds the same shareable Matches controls on every country path', () => {
    const selection = countryDirectorySelection({ tab: 'results', squad: '2', day: '2026-11-29' });
    expect(countryDirectoryView({ tab: 'results' })).toBe('matches');
    expect(countryDirectoryHref(countryDirectoryPath('ar', 'FR'), 'matches', selection)).toBe(
      '/ar/country/france?view=matches&tab=results&squad=2&day=2026-11-29',
    );
  });

  it('opens old TV guide bookmarks in the Matches view', () => {
    const query = { view: 'tv', tab: 'results' };
    const view = countryDirectoryView(query);
    expect(countryDirectoryView({ view: 'tv' })).toBe('matches');
    expect(view).toBe('matches');
    expect(countryDirectoryView({ view: 'competitions' })).toBe('competitions');
    expect(
      countryDirectoryHref(
        countryDirectoryPath('fr', 'MA'),
        view,
        countryDirectorySelection(query),
      ),
    ).toBe('/fr/country/morocco?view=matches&tab=results');
  });
});

describe('country directory titles', () => {
  it.each(['ar', 'fr', 'en'] as const)('brands the %s directory title once', async (locale) => {
    const metadata = await directoryIndexMetadata(locale);
    expect(metadata.title).toMatch(/^[^|]+ \| DimaScore$/);
    expect(metadata.alternates?.canonical).toBe(`${BASE_URL}/${locale}/countries`);
  });

  it.each([
    [
      'en',
      'SA',
      'Saudi-Arabia',
      'saudi-arabia',
      'Saudi Arabia football — national teams and competitions',
    ],
    [
      'en',
      'AE',
      'United-Arab-Emirates',
      'uae',
      'United Arab Emirates football — national teams and competitions',
    ],
    [
      'fr',
      'AE',
      'Émirats arabes unis',
      'uae',
      'Émirats arabes unis — football, sélections et compétitions',
    ],
    ['ar', 'AE', 'الإمارات', 'uae', 'كرة القدم في الإمارات — المنتخبات والمسابقات'],
  ] as const)(
    'uses the localized %s title and the existing canonical for %s',
    async (locale, code, name, slug, title) => {
      const metadata = await countryDirectoryMetadata(locale, {
        code,
        name,
        flagUrl: null,
        timeZone: 'UTC',
      });
      const canonical = `${BASE_URL}/${locale}/country/${slug}`;
      expect(metadata.title).toBe(`${title} | DimaScore`);
      expect(metadata.alternates?.canonical).toBe(canonical);
      expect(metadata.openGraph).toMatchObject({ title, url: canonical });
    },
  );
});

describe('country directory graph', () => {
  it('links localized country paths using the same country identity in every language', () => {
    const heading = 'دليل البلدان';
    const country = { code: 'MA', name: 'المغرب' };
    const arabic = countryDirectoryEntity(country, 'ar');
    const french = countryDirectoryEntity({ ...country, name: 'Maroc' }, 'fr');
    expect(arabic['@id']).toBe(french['@id']);
    expect(arabic.url).toBe(`${BASE_URL}/ar/country/morocco`);
    expect(french.url).toBe(`${BASE_URL}/fr/country/morocco`);
    const url = `${BASE_URL}/ar/countries`;
    const { '@graph': graph } = buildDirectoryPageGraph({
      locale: 'ar',
      path: '/ar/countries',
      name: heading,
      breadcrumbs: [{ label: 'الرئيسية', href: '/ar' }, { label: heading }],
      destinations: [arabic],
    });
    expect(graph[0]).toMatchObject({
      '@type': 'CollectionPage',
      '@id': `${url}#webpage`,
      inLanguage: 'ar-MA',
      breadcrumb: { '@id': `${url}#breadcrumb` },
      mainEntity: { '@id': `${url}#destinations` },
    });
    expect(graph[1]).toMatchObject({
      '@type': 'ItemList',
      numberOfItems: 1,
      itemListElement: [{ position: 1, item: arabic }],
    });
  });

  it('omits list entities when the directory has no published rows', () => {
    const { '@graph': graph } = buildDirectoryPageGraph({
      locale: 'en',
      path: '/en/tournaments',
      name: 'Football tournaments',
      breadcrumbs: [{ label: 'Football tournaments' }],
      destinations: [],
    });
    expect(graph.map((node) => node['@type'])).toEqual(['CollectionPage', 'BreadcrumbList']);
    expect(graph[0]).not.toHaveProperty('mainEntity');
  });
});
