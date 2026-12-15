import 'server-only';

export type ProviderChannel = {
  countryCode: string;
  channelName: string;
};

export type BzzoiroBroadcast = ProviderChannel & {
  eventId: number;
  homeName: string;
  awayName: string;
  kickoffUtc: string;
};

const BZZOIRO_BROADCASTS_URL = 'https://sports.bzzoiro.com/api/v2/broadcasts/';
const SOCCERSAPI_BROADCASTS_URL = 'https://api.soccersapi.com/v2.2/broadcast/';
const BZZOIRO_PAGE_SIZE = 200;
const BZZOIRO_MAX_PAGES = 25;
const REQUEST_TIMEOUT_MS = 10_000;
const DAY_MS = 86_400_000;

type Provider = 'Bzzoiro' | 'SoccersAPI';

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function id(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

function name(value: unknown): string | undefined {
  return typeof value === 'string' ? value.trim() || undefined : undefined;
}

function channel(countryValue: unknown, nameValue: unknown): ProviderChannel | undefined {
  const country = name(countryValue);
  const channelName = name(nameValue);
  if (!country || !/^[A-Za-z]{2}$/.test(country) || !channelName) return;

  return { countryCode: country.toUpperCase(), channelName };
}

function incomplete(provider: Provider): Error {
  return new Error(`${provider} returned an incomplete broadcast feed`);
}

async function fetchProviderJson(
  provider: Provider,
  url: URL,
  authorization: string,
  signal: AbortSignal,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        Authorization: authorization,
        'User-Agent': 'DimaScore TV Schedule (dimascore.ma)',
      },
      redirect: 'manual',
      signal,
      cache: 'no-store',
    });
  } catch (error) {
    if (signal.aborted) throw new Error(`${provider} broadcast request timed out`);
    const credential = authorization.slice(authorization.indexOf(' ') + 1);
    const detail =
      error instanceof Error
        ? error.message.replaceAll(credential, '[redacted]').slice(0, 240)
        : 'Unknown network error';
    throw new Error(`${provider} broadcast request failed: ${detail}`);
  }
  if (response.status !== 200) {
    throw new Error(`${provider} broadcast request returned HTTP ${response.status}`);
  }
  try {
    return await response.json();
  } catch {
    throw new Error(`${provider} broadcast response was not valid JSON`);
  }
}

function parseBzzoiroRow(
  row: Record<string, unknown>,
  leagueId: number,
  dayStart: number,
): BzzoiroBroadcast | undefined {
  if (row.league_id !== leagueId) return;

  const eventId = id(row.event_id);
  const homeName = name(row.home_team);
  const awayName = name(row.away_team);
  const broadcastChannel = channel(row.country_code, row.channel_name);
  const date = name(row.event_date);
  if (
    !eventId ||
    !homeName ||
    !awayName ||
    !broadcastChannel ||
    !date ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(date)
  )
    return;

  const kickoff = Date.parse(date);
  if (!(dayStart <= kickoff && kickoff < dayStart + DAY_MS)) return;

  return {
    ...broadcastChannel,
    eventId,
    homeName,
    awayName,
    kickoffUtc: new Date(kickoff).toISOString(),
  };
}

export async function fetchBzzoiroBroadcasts(
  leagueId: number,
  day: string,
  countryCode?: string,
): Promise<BzzoiroBroadcast[]> {
  const token = process.env.BZZOIRO_API_KEY?.trim();
  if (!token) return [];

  const dayStart = Date.parse(`${day}T00:00:00Z`);
  if (
    !id(leagueId) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(dayStart) ||
    new Date(dayStart).toISOString().slice(0, 10) !== day ||
    (countryCode !== undefined && !/^[A-Z]{2}$/.test(countryCode))
  ) {
    throw new Error('Invalid Bzzoiro league, date or territory');
  }

  const url = new URL(BZZOIRO_BROADCASTS_URL);
  url.searchParams.set('league_id', String(leagueId));
  url.searchParams.set('date_from', day);
  // Fetch through the following date and check exact UTC kickoff bounds locally.
  url.searchParams.set('date_to', new Date(dayStart + DAY_MS).toISOString().slice(0, 10));
  url.searchParams.set('limit', String(BZZOIRO_PAGE_SIZE));
  if (countryCode) url.searchParams.set('country_code', countryCode);

  const broadcasts: BzzoiroBroadcast[] = [];
  const byListingId = new Map<number, BzzoiroBroadcast>();
  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  let offset = 0;
  let expectedCount: number | undefined;
  for (let page = 0; page < BZZOIRO_MAX_PAGES; page++) {
    url.searchParams.set('offset', String(offset));
    const payload = record(await fetchProviderJson('Bzzoiro', url, `Token ${token}`, signal));
    const count = payload?.count;
    const results: unknown = payload?.results;
    if (
      typeof count !== 'number' ||
      !Number.isSafeInteger(count) ||
      count < 0 ||
      count > BZZOIRO_PAGE_SIZE * BZZOIRO_MAX_PAGES ||
      (expectedCount !== undefined && count !== expectedCount) ||
      !Array.isArray(results) ||
      results.length > BZZOIRO_PAGE_SIZE ||
      offset + results.length > count ||
      (results.length === 0 && offset < count)
    ) {
      throw incomplete('Bzzoiro');
    }
    expectedCount = count;

    for (const item of results) {
      const row = record(item);
      if (!row) continue;
      const broadcast = parseBzzoiroRow(row, leagueId, dayStart);
      if (!broadcast || (countryCode && broadcast.countryCode !== countryCode)) continue;
      const listingId = id(row.id);
      if (listingId) {
        const previous = byListingId.get(listingId);
        if (previous) {
          // Kickoff ordering can repeat a listing across adjacent pages.
          if (JSON.stringify(previous) !== JSON.stringify(broadcast)) throw incomplete('Bzzoiro');
          continue;
        }
        byListingId.set(listingId, broadcast);
      }
      broadcasts.push(broadcast);
    }
    offset += results.length;
    if (offset === count) return broadcasts;
  }

  throw incomplete('Bzzoiro');
}

export async function fetchSoccersApiChannels(eventId: number): Promise<ProviderChannel[]> {
  const token = process.env.SOCCERSAPI_API_KEY?.trim();
  if (!token) return [];
  if (!id(eventId)) throw new Error('Invalid SoccersAPI event ID');

  const url = new URL(SOCCERSAPI_BROADCASTS_URL);
  url.searchParams.set('t', 'match_tvs');
  url.searchParams.set('id', String(eventId));

  const payload = record(
    await fetchProviderJson(
      'SoccersAPI',
      url,
      `Bearer ${token}`,
      AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    ),
  );
  const results: unknown = payload?.data;
  const count = record(payload?.meta)?.count;
  if (
    !Array.isArray(results) ||
    payload?.ok === false ||
    (count !== undefined && (typeof count !== 'number' || count !== results.length))
  ) {
    throw incomplete('SoccersAPI');
  }

  return results.flatMap((item: unknown) => {
    const row = record(item);
    if (!row) return [];

    const broadcast = channel(record(row.country)?.cc, row.name);
    return broadcast ? [broadcast] : [];
  });
}
