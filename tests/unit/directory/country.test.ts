import { describe, expect, it, vi } from 'vitest';
import {
  countryRanking,
  countrySquadIds,
  directoryTimeZone,
  normalizeDirectoryCountryCode,
} from '@/lib/directory/country';

vi.mock('@/lib/db/client', () => ({ db: {} }));

describe('country directory data scope', () => {
  it('accepts mixed-case country codes and the four provider home nation codes', () => {
    expect(normalizeDirectoryCountryCode('Fr')).toBe('FR');
    expect(normalizeDirectoryCountryCode('XK')).toBe('XK');
    for (const code of ['gb-eng', 'GB-SCT', 'gb-WLS', 'gb-NIR']) {
      expect(normalizeDirectoryCountryCode(code)).toBe(code.toUpperCase());
    }
    expect(normalizeDirectoryCountryCode('world')).toBeNull();
    expect(normalizeDirectoryCountryCode('fifa')).toBeNull();
    expect(normalizeDirectoryCountryCode('fr/GB')).toBeNull();
  });

  it('selects only the requested national squad on either side and keeps each home nation distinct', () => {
    const england = { id: 1, countryCode: 'GB-ENG', isNational: true };
    const scotland = { id: 2, countryCode: 'GB-SCT', isNational: true };
    const domesticClub = { id: 1900000003, countryCode: 'GB-ENG', isNational: false };
    expect(countrySquadIds('GB-ENG', england, scotland)).toEqual([1]);
    expect(countrySquadIds('GB-SCT', england, scotland)).toEqual([2]);
    expect(countrySquadIds('GB-ENG', scotland, domesticClub)).toEqual([]);
    expect(countrySquadIds('GB', england, domesticClub)).toEqual([]);
  });

  it('includes the published Tunisia U18 team in Tunisia national fixtures only', () => {
    const tunisiaU18 = { id: 27791, countryCode: 'TN', isNational: false };
    const domesticClub = { id: 42, countryCode: 'TN', isNational: false };
    expect(countrySquadIds('TN', tunisiaU18, domesticClub)).toEqual([27791]);
    expect(countrySquadIds('DZ', tunisiaU18)).toEqual([]);
  });

  it('uses the Morocco civil-time rules and explicitly uses UTC for other countries', () => {
    expect(directoryTimeZone('MA')).toBe('Africa/Casablanca');
    expect(directoryTimeZone('FR')).toBe('UTC');
    expect(directoryTimeZone('GB-ENG')).toBe('UTC');
  });

  it('applies official rank data to a mapped country only within the snapshot dates', () => {
    expect(countryRanking('FR', Date.parse('2026-08-01T12:00:00Z'))).toMatchObject({
      publishedAt: '2026-07-20',
    });
    expect(countryRanking('GB', Date.parse('2026-08-01T12:00:00Z'))).toBeNull();
    expect(countryRanking('FR', Date.parse('2026-10-07T12:00:00Z'))).toBeNull();
  });
});
