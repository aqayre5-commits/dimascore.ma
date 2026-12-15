import type { Locale } from '@/lib/i18n/config';

export interface VerifiedMatchVenue {
  key: string;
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
      key: 'stamford-bridge-london',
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
      key: 'gtech-community-stadium-brentford',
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

// The CAF match reports and schedule identify the football stadium, separate from the nearby annexe.
// https://www.cafonline.com/afcon2025/news/diaz-and-el-kaabi-fire-morocco-to-winning-start-of-2025-totalenergies-caf-africa-cup-of-nations/
// https://www.cafonline.com/afcon2025/news/totalenergies-caf-afcon-pamoja-2027-md-1-2-qualifiers-fixtures-kick-off-times-and-venues/
const PRINCE_MOULAY_ABDELLAH_FIXTURES = new Set([1347239, 1545826]); // Comoros, Gabon
const PRINCE_MOULAY_ABDELLAH_NAMES = {
  ar: 'ملعب الأمير مولاي عبد الله',
  fr: 'Stade Prince Moulay Abdellah',
  en: 'Prince Moulay Abdellah Stadium',
} satisfies Record<Locale, string>;

export function resolveVerifiedMatchVenue(
  fixture: { id: number; statusCode: string; venue: Parameters<typeof getVerifiedMatchVenue>[0] },
  locale: Locale,
): VerifiedMatchVenue | undefined {
  if (fixture.venue) return getVerifiedMatchVenue(fixture.venue);
  // Apply fixture evidence only when the provider supplied no venue for this completed match.
  if (fixture.statusCode !== 'FT' || !PRINCE_MOULAY_ABDELLAH_FIXTURES.has(fixture.id)) return;

  // https://www.sonarges.ma/infrastructures/complexe-moulay-abdellah/
  // https://www.sonarges.ma/ar/infrastructures/complexe-moulay-abdellah/
  return {
    key: 'prince-moulay-abdellah-rabat',
    name: PRINCE_MOULAY_ABDELLAH_NAMES[locale],
    address: {
      streetAddress: locale === 'ar' ? 'المسيرة، حي يعقوب المنصور' : 'El Massira C.Y.M.',
      addressLocality: locale === 'ar' ? 'الرباط' : 'Rabat',
      postalCode: '10000',
      addressCountry: 'MA',
    },
  };
}
