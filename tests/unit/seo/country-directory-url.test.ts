import { describe, expect, it } from 'vitest';
import {
  countriesDirectoryPath,
  countryDirectoryHref,
  countryDirectoryPath,
  countryDirectorySelection,
  countryDirectoryView,
  countryRankingsPath,
  normalizeCountryDirectoryCode,
  isCountryDirectoryPath,
  parseCountryDirectoryPath,
  rewriteCountryDirectoryPath,
} from '@/lib/seo/country-directory-url';

describe('country directory paths', () => {
  it('uses locale prefixes and one canonical path for Morocco', () => {
    expect(countriesDirectoryPath('fr')).toBe('/fr/countries');
    expect(countryRankingsPath('ar')).toBe('/ar/countries#fifa-rankings');
    expect(countryDirectoryPath('ar', 'ma')).toBe(encodeURI('/ar/كرة-القدم/دولة/المغرب/MAR'));
    expect(countryDirectoryPath('en', 'FR')).toBe('/en/country/fr');
  });

  it('normalizes the provider codes for nations including the home associations', () => {
    expect(normalizeCountryDirectoryCode('gb-sct')).toBe('GB-SCT');
    expect(countryDirectoryPath('fr', 'GB-ENG')).toBe('/fr/country/gb-eng');
    expect(normalizeCountryDirectoryCode('GB-CAN')).toBeNull();
    expect(normalizeCountryDirectoryCode('FR/DE')).toBeNull();
    expect(() => countryDirectoryPath('en', '../fr')).toThrow(RangeError);
  });

  it('uses the named country and federation code for published Arabic hubs', () => {
    const egypt = encodeURI('/ar/كرة-القدم/دولة/مصر/EGY');
    expect(countryDirectoryPath('ar', 'EG')).toBe(egypt);
    expect(parseCountryDirectoryPath(egypt)).toEqual({ locale: 'ar', code: 'EG' });
    expect(parseCountryDirectoryPath('/ar/country/eg')).toEqual({ locale: 'ar', code: 'EG' });
    expect(rewriteCountryDirectoryPath(egypt, 'fr')).toBe('/fr/country/eg');
    expect(countryDirectoryPath('ar', 'GB-ENG')).toBe(encodeURI('/ar/كرة-القدم/دولة/إنجلترا/ENG'));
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
      encodeURI('/ar/كرة-القدم/دولة/فرنسا/FRA?view=matches&tab=results&squad=2&day=2026-11-29'),
    );
  });
});
