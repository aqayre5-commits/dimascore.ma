import 'server-only';
import { cacheLife } from 'next/cache';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import type { TeamSnapshot } from '@/lib/db/queries-hydrate';
import type { HomeFixture } from '@/lib/home/model';
import {
  getVerifiedBroadcasts,
  isBroadcastEligible,
  type BroadcastRecord,
  type VerifiedBroadcast,
} from './broadcasts';
import { fallbackEvidence } from './fallback-evidence';
import {
  fetchBzzoiroBroadcasts,
  fetchSoccersApiChannels,
  type BzzoiroBroadcast,
} from './provider-feeds';

const CHAMPIONS_LEAGUE = 2;
const SAUDI_PRO_LEAGUE = 307;
const bzzLeagueIds = new Map([
  [LEAGUE_IDS.BOTOLA_PRO_1, 53],
  [CHAMPIONS_LEAGUE, 7],
  [SAUDI_PRO_LEAGUE, 17],
]);

const menaMarkets = new Set(
  'AE BH DJ DZ EG IQ JO KW LB LY MA MR OM PS QA SA SD SY TN YE'.split(' '),
);
const BZZ_LICENSE = 'https://sports.bzzoiro.com/docs/api-license/#permitted-uses';
const BZZ_EXPIRY = 3 * 3_600;
const SOCCERS_EXPIRY = 12 * 3_600;
const RETRY = { stale: 30, revalidate: 120, expire: 600 };

type ListedFixture = HomeFixture & { homeTeamId: number; awayTeamId: number };

function isListedFixture(fixture: HomeFixture): fixture is ListedFixture {
  return (
    fixture.homeTeamId !== null &&
    fixture.awayTeamId !== null &&
    Number.isFinite(fixture.kickoffAt.getTime()) &&
    isBroadcastEligible(fixture)
  );
}

function normalizedName(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ø/g, 'o')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function teamKey(name: string): string {
  return normalizedName(name).replace(
    /^(?:(?:ac|cf|fc|fk|kv|losc|rc|sc|sk|ssc|vfb) )+|(?: (?:ac|cf|fc|fk|kv|sc|sk))+$/g,
    '',
  );
}

// Aliases observed in the two fixture catalogues. Never join by a partial name.
const teamAliases = [
  ['Kawkab Marrakech', 'Kawkab Athletic Club Marrakech', 'Kawkab Athlétique Club'],
  ['Wydad', 'Wydad AC', 'Wydad Casablanca'],
  ['Moghreb Tétouan', 'Moghreb Atlético Tetuán', 'Moghreb Tetouan'],
  ['Difaâ El Jadida', 'Difaâ Hassani El-Jadidi', 'Difaa EL Jadida'],
  ['Raja Casablanca', 'Raja Club Athletic'],
  ['FAR Rabat', 'AS FAR', 'AS FAR Rabat'],
  ['Sabah FA', 'Sabah FK', 'Sabah'],
  ['AEK Athens', 'AEK Athens FC'],
  ['PSG', 'Paris Saint Germain'],
  ['Bayern Munich', 'Bayern München'],
  ['Slavia Prague', 'Slavia Praha'],
  ['Inter', 'Inter Milan', 'Internazionale'],
  ['PSV', 'PSV Eindhoven'],
  ['LASK', 'LASK Linz'],
  ['Atlético Madrid', 'Atlético de Madrid'],
  ['Lille', 'LOSC Lille'],
] as const;

const keysByAlias = new Map(
  teamAliases.flatMap((names) => names.map((name) => [teamKey(name), teamKey(names[0])] as const)),
);

function matchesTeam(team: TeamSnapshot | null, name: string): boolean {
  if (!team) return false;
  const providerKey = teamKey(name);
  const expected = keysByAlias.get(providerKey) ?? providerKey;
  return (
    Boolean(expected) &&
    [...Object.values(team.name), ...Object.values(team.shortName)].some((value) => {
      const key = teamKey(value);
      return (keysByAlias.get(key) ?? key) === expected;
    })
  );
}

function bzzPlatform(
  fixture: ListedFixture,
  row: BzzoiroBroadcast,
): VerifiedBroadcast['platform'] | undefined {
  const name = normalizedName(row.channelName);
  const country = row.countryCode;
  if (fixture.competitionId === LEAGUE_IDS.BOTOLA_PRO_1) {
    if (country === 'MA' && /^(?:arryadia|arriyadia)(?: (?:tnt|hd))*$/.test(name)) return 'tv';
  } else if (fixture.competitionId === CHAMPIONS_LEAGUE) {
    if (
      menaMarkets.has(country) &&
      /^bein sports (?:[1-9]\d?|(?:en|fr) [1-9]\d?)(?: hd)?$/.test(name)
    ) {
      return 'tv';
    }
  } else if (fixture.competitionId === SAUDI_PRO_LEAGUE) {
    if (menaMarkets.has(country) && /^(?:thmanyah|ثمانية) [1-3]$/.test(name)) return 'tv';
    if (
      (menaMarkets.has(country) || country === 'SO' || country === 'KM') &&
      /^(?:thmanyah|ثمانية)(?: app)?$/.test(name)
    )
      return 'streaming';
  }
}

async function cachedBzzBroadcasts(leagueId: number, day: string, countryCode?: string) {
  'use cache';
  try {
    const rows = await fetchBzzoiroBroadcasts(leagueId, day, countryCode);
    cacheLife({ stale: 300, revalidate: 3_600, expire: BZZ_EXPIRY });
    return { rows, checkedAt: Date.now() };
  } catch (error) {
    cacheLife(RETRY);
    console.warn('[tv-schedule] Bzzoiro broadcasts unavailable', {
      leagueId,
      day,
      countryCode,
      reason: error instanceof Error ? error.message : 'Unknown provider error',
    });
    return null;
  }
}

async function cachedSoccersChannels(eventId: number) {
  'use cache';
  try {
    const rows = await fetchSoccersApiChannels(eventId);
    cacheLife({ stale: 300, revalidate: 6 * 3_600, expire: SOCCERS_EXPIRY });
    return { rows, checkedAt: Date.now() };
  } catch {
    cacheLife(RETRY);
    console.warn('[tv-schedule] SoccersAPI broadcasts unavailable', { eventId });
    return null;
  }
}

function listingFor(
  fixture: ListedFixture,
  row: Pick<
    BroadcastRecord,
    | 'countryCode'
    | 'channelName'
    | 'platform'
    | 'sourceProvider'
    | 'sourceReference'
    | 'rightsReference'
  >,
  checkedAt: number,
  expiry: number,
): BroadcastRecord {
  return {
    ...row,
    fixtureId: fixture.id,
    competitionId: fixture.competitionId,
    seasonYear: fixture.seasonYear,
    homeTeamId: fixture.homeTeamId,
    awayTeamId: fixture.awayTeamId,
    kickoffUtc: fixture.kickoffAt.toISOString(),
    checkedAt: new Date(checkedAt).toISOString(),
    validUntil: new Date(checkedAt + expiry * 1_000).toISOString(),
    programmeType: 'live',
    verification: 'verified',
    redistributionApproved: true,
    commentaryLanguage: null,
  };
}

async function primaryListings(fixtures: readonly ListedFixture[]): Promise<BroadcastRecord[]> {
  const groups = new Map<string, { leagueId: number; day: string; fixtures: ListedFixture[] }>();
  for (const fixture of fixtures) {
    const leagueId = bzzLeagueIds.get(fixture.competitionId);
    // The broadcaster and territory checks below are scoped to the audited season.
    if (!leagueId || fixture.seasonYear !== 2026) continue;
    const day = fixture.kickoffAt.toISOString().slice(0, 10);
    const key = `${leagueId}:${day}`;
    const group = groups.get(key);
    if (group) group.fixtures.push(fixture);
    else groups.set(key, { leagueId, day, fixtures: [fixture] });
  }

  const matches = await Promise.all(
    [...groups.values()].map(async (group) => {
      // Keep the default viewing country independent of a larger, paginated regional request.
      const [morocco, regional] = await Promise.all([
        cachedBzzBroadcasts(group.leagueId, group.day, 'MA'),
        group.fixtures[0].competitionId === LEAGUE_IDS.BOTOLA_PRO_1
          ? null
          : cachedBzzBroadcasts(group.leagueId, group.day),
      ]);
      const available = [
        ...(morocco?.rows.map((row) => ({ row, checkedAt: morocco.checkedAt })) ?? []),
        ...(regional?.rows.flatMap((row) =>
          morocco && row.countryCode === 'MA' ? [] : [{ row, checkedAt: regional.checkedAt }],
        ) ?? []),
      ];
      return available.flatMap(({ row, checkedAt }) => {
        const kickoff = Date.parse(row.kickoffUtc);
        const candidates = group.fixtures.filter(
          (fixture) =>
            fixture.kickoffAt.getTime() === kickoff &&
            matchesTeam(fixture.homeTeam, row.homeName) &&
            matchesTeam(fixture.awayTeam, row.awayName),
        );
        if (candidates.length !== 1) return [];
        return [{ fixture: candidates[0], row, checkedAt }];
      });
    }),
  );
  const matched = matches.flat();
  const eventsByFixture = new Map<number, Set<number>>();
  const fixturesByEvent = new Map<number, Set<number>>();
  for (const { fixture, row } of matched) {
    const events = eventsByFixture.get(fixture.id) ?? new Set<number>();
    events.add(row.eventId);
    eventsByFixture.set(fixture.id, events);
    const fixtureIds = fixturesByEvent.get(row.eventId) ?? new Set<number>();
    fixtureIds.add(fixture.id);
    fixturesByEvent.set(row.eventId, fixtureIds);
  }
  return matched.flatMap(({ fixture, row, checkedAt }) => {
    if (eventsByFixture.get(fixture.id)?.size !== 1 || fixturesByEvent.get(row.eventId)?.size !== 1)
      return [];
    const platform = bzzPlatform(fixture, row);
    if (!platform) return [];
    return [
      listingFor(
        fixture,
        {
          countryCode: row.countryCode,
          channelName: row.channelName,
          platform,
          sourceProvider: 'Bzzoiro',
          sourceReference: `https://sports.bzzoiro.com/api/v2/events/${row.eventId}/broadcasts/`,
          rightsReference: BZZ_LICENSE,
        },
        checkedAt,
        BZZ_EXPIRY,
      ),
    ];
  });
}

function territoryKey(row: Pick<VerifiedBroadcast, 'fixtureId' | 'countryCode'>): string {
  return `${row.fixtureId}:${row.countryCode}`;
}

export async function loadScheduleBroadcasts(
  fixtures: readonly HomeFixture[],
  { bzzoiroOnly = false }: { bzzoiroOnly?: boolean } = {},
): Promise<VerifiedBroadcast[]> {
  const eligible = fixtures.filter(isListedFixture);
  const records = process.env.BZZOIRO_API_KEY?.trim() ? await primaryListings(eligible) : [];
  const primary = getVerifiedBroadcasts(eligible, records);
  if (!bzzoiroOnly) primary.push(...getVerifiedBroadcasts(eligible));
  const rightsReference = process.env.SOCCERSAPI_TV_DISPLAY_RIGHTS_REFERENCE?.trim();
  const fallback: BroadcastRecord[] = [];
  if (!bzzoiroOnly && rightsReference && process.env.SOCCERSAPI_API_KEY?.trim()) {
    const covered = new Set(primary.map(territoryKey));
    const byId = new Map(eligible.map((fixture) => [fixture.id, fixture]));
    const entries = await Promise.all(
      fallbackEvidence.map(async (evidence) => {
        const fixture = byId.get(evidence.fixtureId);
        if (
          !fixture ||
          fixture.competitionId !== evidence.competitionId ||
          fixture.seasonYear !== evidence.seasonYear ||
          fixture.homeTeamId !== evidence.homeTeamId ||
          fixture.awayTeamId !== evidence.awayTeamId ||
          fixture.kickoffAt.getTime() !== Date.parse(evidence.kickoffUtc)
        )
          return [];

        const gaps = evidence.countries.filter(
          (countryCode) => !covered.has(territoryKey({ fixtureId: fixture.id, countryCode })),
        );
        if (!gaps.length) return [];
        const data = await cachedSoccersChannels(evidence.eventId);
        if (!data) return [];
        return gaps.flatMap((countryCode) => {
          const found = data.rows.some(
            (row) =>
              row.countryCode === countryCode &&
              normalizedName(row.channelName) === normalizedName(evidence.channelName),
          );
          if (!found) return [];
          return [
            listingFor(
              fixture,
              {
                countryCode,
                channelName: evidence.channelName,
                platform: 'streaming',
                sourceProvider: 'SoccersAPI',
                sourceReference: evidence.sourceReference,
                rightsReference,
              },
              data.checkedAt,
              SOCCERS_EXPIRY,
            ),
          ];
        });
      }),
    );
    fallback.push(...entries.flat());
  }

  const seen = new Set<string>();
  return [...primary, ...getVerifiedBroadcasts(eligible, fallback)].filter((row) => {
    const key = `${territoryKey(row)}:${normalizedName(row.channelName)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
