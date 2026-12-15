interface CountryBroadcast {
  fixtureId: number;
  countryCode: string;
  kickoff: string;
  channel: string;
  platform: 'tv' | 'stream';
  source: string;
  verifiedOn: string;
}

// Editorially checked against the broadcaster. These listings are for Morocco
// viewers, including the beIN MENA channel, regardless of interface language.
const moroccoBroadcasts: readonly CountryBroadcast[] = [
  {
    fixtureId: 1651752,
    countryCode: 'MA',
    kickoff: '2026-12-06T20:00:00Z',
    channel: 'Arryadia',
    platform: 'stream',
    source: 'https://www.youtube.com/watch?v=Rx0Hw-pRpwU',
    verifiedOn: '2026-12-07',
  },
  {
    fixtureId: 1651751,
    countryCode: 'MA',
    kickoff: '2026-12-06T18:00:00Z',
    channel: 'Arryadia',
    platform: 'stream',
    source: 'https://www.youtube.com/watch?v=9QBCpBHuFLU',
    verifiedOn: '2026-12-07',
  },
  {
    fixtureId: 1651749,
    countryCode: 'MA',
    kickoff: '2026-12-05T16:00:00Z',
    channel: 'Arryadia',
    platform: 'stream',
    source: 'https://www.youtube.com/@ArryadiaTv/streams',
    verifiedOn: '2026-12-07',
  },
  {
    fixtureId: 1647632,
    countryCode: 'MA',
    kickoff: '2026-12-05T20:10:00Z',
    channel: 'Arryadia',
    platform: 'stream',
    source: 'https://www.youtube.com/watch?v=8lXZeQIRb84',
    verifiedOn: '2026-12-07',
  },
  {
    fixtureId: 1570481,
    countryCode: 'ES',
    kickoff: '2026-12-07T20:00:00Z',
    channel: 'beIN SPORTS 4',
    platform: 'tv',
    source: 'https://www.beinsports.com/en-mena/tv-guide',
    verifiedOn: '2026-12-07',
  },
];

const listings = new Map(moroccoBroadcasts.map((listing) => [listing.fixtureId, listing]));
const withdrawnStatuses = new Set(['TBD', 'PST', 'CANC', 'ABD', 'AWD', 'WO']);

export function countryBroadcastFixtureIds(countryCode: string): number[] {
  return moroccoBroadcasts
    .filter((listing) => listing.countryCode === countryCode)
    .map((listing) => listing.fixtureId);
}

export function countryBroadcastFor({
  id,
  kickoffAt,
  statusCode,
}: {
  id: number;
  kickoffAt: Date;
  statusCode: string;
}): CountryBroadcast | undefined {
  const listing = listings.get(id);
  if (
    listing &&
    kickoffAt.getTime() === Date.parse(listing.kickoff) &&
    !withdrawnStatuses.has(statusCode.toUpperCase())
  ) {
    return listing;
  }
}
