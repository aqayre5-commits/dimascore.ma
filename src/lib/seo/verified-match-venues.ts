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
