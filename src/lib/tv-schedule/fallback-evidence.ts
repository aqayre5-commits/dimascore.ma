interface FallbackEvidence {
  fixtureId: number;
  eventId: number;
  competitionId: number;
  seasonYear: number;
  homeTeamId: number;
  awayTeamId: number;
  kickoffUtc: string;
  countries: readonly string[];
  channelName: string;
  sourceReference: string;
}

// These are corroborated live streams. Keep the channel display name and platform
// tied to the broadcaster's evidence, even if the provider classifies them as TV.
const thmanyah = {
  competitionId: 307,
  seasonYear: 2026,
  countries: ['DZ', 'BH'],
  channelName: 'Thmanyah',
  sourceReference: 'https://ask.thmanyah.com/النطاق-الجغرافي-لحقوق-البث',
};

export const fallbackEvidence: readonly FallbackEvidence[] = [
  {
    fixtureId: 1646871,
    eventId: 2691471,
    competitionId: 200,
    seasonYear: 2026,
    homeTeamId: 3453,
    awayTeamId: 977,
    kickoffUtc: '2026-11-07T18:00:00.000Z',
    countries: ['MA'],
    channelName: 'Arryadia',
    sourceReference: 'https://www.youtube.com/watch?v=VcbdwMNHyT4',
  },
  // SPL matchweek 14: https://images.spl.com.sa/image/private/fl_attachment/prd/m54jmnwpd2embhoz8bvb.pdf#page=2
  {
    ...thmanyah,
    fixtureId: 1603095,
    eventId: 2695026,
    homeTeamId: 2940,
    awayTeamId: 2934,
    kickoffUtc: '2026-12-03T14:40:00.000Z',
  },
  {
    ...thmanyah,
    fixtureId: 1603096,
    eventId: 2695027,
    homeTeamId: 2936,
    awayTeamId: 2951,
    kickoffUtc: '2026-12-03T14:45:00.000Z',
  },
  {
    ...thmanyah,
    fixtureId: 1603097,
    eventId: 2695029,
    homeTeamId: 10513,
    awayTeamId: 10509,
    kickoffUtc: '2026-12-04T12:40:00.000Z',
  },
];
