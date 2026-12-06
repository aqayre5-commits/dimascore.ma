import { describe, expect, it } from 'vitest';
import {
  countryDirectoryHref,
  countryDirectoryPath,
  countryDirectorySelection,
  countryDirectoryView,
} from '@/lib/seo/country-directory-url';

describe('Morocco directory URLs', () => {
  it('opens the base directory and its explicit views without changing the canonical', () => {
    expect(countryDirectoryView({})).toBe('overview');
    expect(countryDirectoryView({ view: 'teams', tab: 'results' })).toBe('teams');
    expect(countryDirectoryHref(countryDirectoryPath('ar', 'MA'), 'overview')).toBe(
      encodeURI('/ar/كرة-القدم/دولة/المغرب/MAR'),
    );
    const french = countryDirectoryPath('fr', 'MA');
    expect(countryDirectoryHref(french, 'overview')).toBe('/fr/edition/maroc');
    expect(countryDirectoryHref(french, 'competitions')).toBe(
      '/fr/edition/maroc?view=competitions',
    );
  });

  it.each([
    ['fixtures', 'upcoming'],
    ['results', 'results'],
    ['live', 'live'],
  ])('handles the original %s match-tab deep link', (tab, status) => {
    expect(countryDirectoryView({ tab })).toBe('matches');
    expect(countryDirectorySelection({ tab })).toEqual({ status });
  });

  it('preserves day and covered squad selection in the locale URL', () => {
    const selected = countryDirectorySelection({ tab: 'results', squad: '31', day: '2026-11-23' });
    expect(selected).toEqual({ status: 'results', squad: 31, day: '2026-11-23' });
    expect(countryDirectoryHref(countryDirectoryPath('fr', 'MA'), 'matches', selected)).toBe(
      '/fr/edition/maroc?view=matches&tab=results&squad=31&day=2026-11-23',
    );
  });

  it('discards repeated parameters, impossible dates and unsupported IDs', () => {
    expect(countryDirectoryView({ tab: ['live', 'results'] })).toBe('overview');
    expect(countryDirectoryView({ tab: 'unknown' })).toBe('overview');
    expect(
      countryDirectorySelection({ tab: ['live', 'results'], day: '2026-02-29', squad: '-1' }),
    ).toEqual({ status: 'upcoming' });
    expect(countryDirectorySelection({ squad: '9007199254740992', day: ['2026-11-23'] })).toEqual({
      status: 'upcoming',
    });
  });
});
