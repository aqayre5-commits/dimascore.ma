import type { Locale } from '@/lib/i18n/config';

export interface VerifiedMatchVenue {
  name: string;
  address: {
    streetAddress: string;
    addressLocality: string;
    postalCode: string;
    addressCountry: string;
  };
}

// Keys are the provider's fixture venue IDs. Add entries only after verifying the
// venue identity and its visitor address with the club or venue operator.
const VERIFIED_VENUES = new Map<number, VerifiedMatchVenue>([
  // https://hospitality.chelseafc.com/faq/contact-us
  [
    519,
    {
      name: 'Stamford Bridge',
      address: {
        streetAddress: 'Fulham Road',
        addressLocality: 'London',
        postalCode: 'SW6 1HS',
        addressCountry: 'GB',
      },
    },
  ],
  // https://www.brentfordfc.com/en/travel-to-the-stadium
  [
    10503,
    {
      name: 'Gtech Community Stadium',
      address: {
        streetAddress: 'Lionel Road South',
        addressLocality: 'Brentford',
        postalCode: 'TW8 0RU',
        addressCountry: 'GB',
      },
    },
  ],
]);

export function getVerifiedMatchVenue(
  venue: { id: number; name: string | null } | null,
): VerifiedMatchVenue | undefined {
  if (!venue) return;
  const verified = VERIFIED_VENUES.get(venue.id);
  if (verified && venue.name?.trim().toLowerCase() === verified.name.toLowerCase()) return verified;
}
export function getVerifiedFixtureVenue(
  fixtureId: number,
  locale: Locale,
): VerifiedMatchVenue | undefined {
  // The CAF and FRMF match notices confirm the stadium for this completed fixture.
  // https://frmf.ma/articles/accreditations-presse-match-de-lequipe-nationale-aface-au-gabon
  // https://www.sonarges.ma/ar/infrastructures/complexe-moulay-abdellah/
  if (fixtureId !== 1545826) return undefined;

  const names = {
    ar: 'ملعب الأمير مولاي عبد الله',
    fr: 'Stade Prince Moulay Abdellah',
    en: 'Prince Moulay Abdellah Stadium',
  };
  return {
    name: names[locale],
    address: {
      streetAddress: locale === 'ar' ? 'المسيرة، حي يعقوب المنصور' : 'El Massira C.Y.M.',
      addressLocality: locale === 'ar' ? 'الرباط' : 'Rabat',
      postalCode: '10000',
      addressCountry: 'MA',
    },
  };
}
