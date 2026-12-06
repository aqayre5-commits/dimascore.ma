import { describe, expect, it } from 'vitest';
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
    expect(countryDirectoryPath('en', 'FR')).toBe('/en/country/fr');
  });

  it.each([
    ['dz', 'algeria'],
    ['tn', 'tunisia'],
  ])('resolves %s country-code links directly to %s in all supported languages', (code, slug) => {
    for (const locale of ['ar', 'en', 'fr'] as const) {
      const canonical = `/${locale}/country/${slug}`;
      const renderer = `/${locale}/country/${code}`;
      expect(countryDirectoryPath(locale, code)).toBe(canonical);
      expect(rewriteCountryDirectoryPath(renderer, locale)).toBe(canonical);
      expect(parseCountryDirectoryPath(canonical)).toEqual({ locale, code: code.toUpperCase() });
      expect(countryDirectoryRenderPath(locale, code)).toBe(renderer);
    }
  });

  it('normalizes the provider codes for nations including the home associations', () => {
    expect(normalizeCountryDirectoryCode('gb-sct')).toBe('GB-SCT');
    expect(countryDirectoryPath('fr', 'GB-ENG')).toBe('/fr/country/gb-eng');
    expect(normalizeCountryDirectoryCode('GB-CAN')).toBeNull();
    expect(normalizeCountryDirectoryCode('FR/DE')).toBeNull();
    expect(() => countryDirectoryPath('en', '../fr')).toThrow(RangeError);
  });

  it.each([
    ['الإمارات/UAE', 'ae', 'ae'],
    ['ألمانيا/GER', 'de', 'de'],
    ['الجزائر/ALG', 'dz', 'algeria'],
    ['مصر/EGY', 'eg', 'eg'],
    ['إسبانيا/ESP', 'es', 'es'],
    ['فرنسا/FRA', 'fr', 'fr'],
    ['إنجلترا/ENG', 'gb-eng', 'gb-eng'],
    ['إيطاليا/ITA', 'it', 'it'],
    ['المغرب/MAR', 'ma', 'morocco'],
    ['السعودية/KSA', 'sa', 'sa'],
    ['تونس/TUN', 'tn', 'tunisia'],
    ['تركيا/TUR', 'tr', 'tr'],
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
        '/en/country/gb-eng',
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
      '/ar/country/fr?view=matches&tab=results&squad=2&day=2026-11-29',
    );
  });
});
