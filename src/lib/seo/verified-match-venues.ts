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
  // https://www.arsenal.com/media/430214/download#page=12
  [
    494,
    {
      key: 'emirates-stadium-london',
      name: 'Emirates Stadium',
      address: {
        streetAddress: 'Hornsey Road',
        addressLocality: 'London',
        postalCode: 'N7 7AJ',
        addressCountry: 'GB',
      },
    },
  ],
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
  // https://backend.liverpoolfc.com/sites/default/files/2026-03/Access_Statement_-_LATEST__March_5a6934336def9e01eeef96e550620350.pdf#page=4
  [
    550,
    {
      key: 'anfield-liverpool',
      name: 'Anfield',
      address: {
        streetAddress: 'Anfield Road',
        addressLocality: 'Liverpool',
        postalCode: 'L4 0TH',
        addressCountry: 'GB',
      },
    },
  ],
  // https://www.mancity.com/etihad-stadium/visiting-the-etihad-stadium
  [
    555,
    {
      key: 'etihad-stadium-manchester',
      name: 'Etihad Stadium',
      address: {
        streetAddress: 'Ashton New Road',
        addressLocality: 'Manchester',
        postalCode: 'M11 3FF',
        addressCountry: 'GB',
      },
    },
  ],
  // https://www.tottenhamhotspur.com/information/ground-regulations/
  [
    593,
    {
      key: 'tottenham-hotspur-stadium-london',
      name: 'Tottenham Hotspur Stadium',
      address: {
        streetAddress: 'High Road, Tottenham',
        addressLocality: 'London',
        postalCode: 'N17 0AP',
        addressCountry: 'GB',
      },
    },
  ],
  // https://www.psg.fr/en/the-club/facilities/parc-des-princes/practical-information
  [
    671,
    {
      key: 'parc-des-princes-paris',
      name: 'Parc des Princes',
      address: {
        streetAddress: '24 Rue du Commandant Guilbaud',
        addressLocality: 'Paris',
        postalCode: '75016',
        addressCountry: 'FR',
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

const GRAND_STADE_DE_TANGER_NAMES = {
  ar: 'ملعب طنجة الكبير',
  fr: 'Grand Stade de Tanger',
  en: 'Grand Stade de Tanger',
} satisfies Record<Locale, string>;

function princeMoulayAbdellah(locale: Locale): VerifiedMatchVenue {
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

function grandStadeDeTanger(locale: Locale): VerifiedMatchVenue {
  // https://site2.sonarges.ma/notre-reseau/
  // https://www.telecontact.ma/annonceur/grand-stade-de-tanger/3257401/tanger.php
  return {
    key: 'grand-stade-de-tanger',
    name: GRAND_STADE_DE_TANGER_NAMES[locale],
    address: {
      streetAddress: locale === 'ar' ? 'المدينة الرياضية' : 'Cité Sportive',
      addressLocality: locale === 'ar' ? 'طنجة' : locale === 'fr' ? 'Tanger' : 'Tangier',
      postalCode: '90000',
      addressCountry: 'MA',
    },
  };
}

interface VerifiedBotolaFixtureVenue {
  providerVenueId: number;
  providerVenueNames: readonly string[];
  resolve: (locale: Locale) => VerifiedMatchVenue;
}

const RABAT_FIXTURE_VENUE: VerifiedBotolaFixtureVenue = {
  providerVenueId: 1103,
  providerVenueNames: ['stade prince moulay abdallah'],
  resolve: princeMoulayAbdellah,
};

// https://www.cafonline.com/fr/coupe-dafrique-des-nations-u-23/news/l-affiche-officielle-de-la-coupe-d-afrique-des-nations-u-23-totalenergies-maroc/
const TANGER_FIXTURE_VENUE: VerifiedBotolaFixtureVenue = {
  providerVenueId: 1106,
  providerVenueNames: ['stade ibn batouta', 'grand stade de tanger'],
  resolve: grandStadeDeTanger,
};

// Ittihad's played match records identify the actual venues for these individual fixtures.
// https://www.irtfoot.ma/fr/matches
const VERIFIED_BOTOLA_FIXTURES = new Map<number, VerifiedBotolaFixtureVenue>([
  // https://prod-media.frmf.ma/media/D%C3%A9signation-des-arbitres_PRO1-J17_29-30-Avr-26-69ef59f9471cb079375863.pdf#page=1
  // https://snrtnews.com/ar/article/151131
  [1541940, RABAT_FIXTURE_VENUE], // AS FAR v Raja Casablanca, 30 April 2026
  // https://www.irtfoot.ma/fr/news/NEWS000391
  [1646858, RABAT_FIXTURE_VENUE], // AS FAR v Ittihad Tanger, 28 October 2026
  [1640788, TANGER_FIXTURE_VENUE], // Ittihad Tanger v Moghreb Tétouan, 2 October 2026
  [1644213, TANGER_FIXTURE_VENUE], // Ittihad Tanger v Maghreb Fès, 14 October 2026
  [1646866, TANGER_FIXTURE_VENUE], // Ittihad Tanger v Renaissance Zemamra, 1 November 2026
  [1651748, TANGER_FIXTURE_VENUE], // Ittihad Tanger v Hassania Agadir, 30 November 2026
  [1651758, TANGER_FIXTURE_VENUE], // Ittihad Tanger v RS Berkane, 13 December 2026
]);

export function resolveVerifiedMatchVenue(
  fixture: { id: number; statusCode: string; venue: Parameters<typeof getVerifiedMatchVenue>[0] },
  locale: Locale,
): VerifiedMatchVenue | undefined {
  const reviewed = VERIFIED_BOTOLA_FIXTURES.get(fixture.id);
  if (reviewed) {
    if (fixture.statusCode !== 'FT') return;
    const { venue } = fixture;
    if (
      venue &&
      (venue.id !== reviewed.providerVenueId ||
        !reviewed.providerVenueNames.includes(venue.name?.trim().toLowerCase() ?? ''))
    ) {
      return;
    }
    return reviewed.resolve(locale);
  }

  if (fixture.venue) return getVerifiedMatchVenue(fixture.venue);
  // Apply fixture evidence only when the provider supplied no venue for this completed match.
  if (fixture.statusCode !== 'FT' || !PRINCE_MOULAY_ABDELLAH_FIXTURES.has(fixture.id)) return;
  return princeMoulayAbdellah(locale);
}
