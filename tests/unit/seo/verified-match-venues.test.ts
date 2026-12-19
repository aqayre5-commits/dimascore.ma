import { describe, expect, it } from 'vitest';
import { resolveVerifiedMatchVenue } from '@/lib/seo/verified-match-venues';

const rabat = { id: 1103, name: 'Stade Prince Moulay Abdallah' };
const tanger = { id: 1106, name: 'Stade Ibn Batouta' };
const tangerRenamed = { id: 1106, name: 'Grand Stade de Tanger' };

describe('verified Botola Pro fixture venues', () => {
  it.each([
    ['ar', 'ملعب الأمير مولاي عبد الله', 'الرباط'],
    ['fr', 'Stade Prince Moulay Abdellah', 'Rabat'],
    ['en', 'Prince Moulay Abdellah Stadium', 'Rabat'],
  ] as const)('uses one stadium identity and a localized address in %s', (locale, name, city) => {
    const fixture = { id: 1646858, statusCode: 'FT', venue: rabat };

    expect(resolveVerifiedMatchVenue(fixture, locale)).toMatchObject({
      key: 'prince-moulay-abdellah-rabat',
      name,
      address: { addressLocality: city, postalCode: '10000', addressCountry: 'MA' },
    });
  });

  it.each([
    [1640788, null],
    [1644213, tanger],
    [1646866, tangerRenamed],
    [1651748, tangerRenamed],
    [1651758, null],
  ] as const)('resolves the confirmed Tanger venue for fixture %i', (id, venue) => {
    expect(resolveVerifiedMatchVenue({ id, venue, statusCode: 'FT' }, 'fr')).toMatchObject({
      key: 'grand-stade-de-tanger',
      name: 'Grand Stade de Tanger',
      address: { streetAddress: 'Cité Sportive', addressLocality: 'Tanger', addressCountry: 'MA' },
    });
  });

  it('withholds venue markup when the provider differs from fixture evidence', () => {
    const resolve = (venue: typeof rabat) =>
      resolveVerifiedMatchVenue({ id: 1646858, statusCode: 'FT', venue }, 'en');

    expect(resolve({ id: 1103, name: 'Stade Olympique de Rabat' })).toBeUndefined();
    expect(resolve({ id: 1, name: rabat.name })).toBeUndefined();
  });

  it('withholds venue markup on ambiguous, unreviewed and unfinished fixtures', () => {
    expect(
      resolveVerifiedMatchVenue({ id: 1646874, statusCode: 'FT', venue: rabat }, 'en'),
    ).toBeUndefined();
    expect(
      resolveVerifiedMatchVenue({ id: 1646875, statusCode: 'FT', venue: null }, 'en'),
    ).toBeUndefined();
    expect(
      resolveVerifiedMatchVenue({ id: 1651758, statusCode: 'PST', venue: null }, 'en'),
    ).toBeUndefined();
  });
});
