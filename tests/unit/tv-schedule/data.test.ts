import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TeamSnapshot } from '@/lib/db/queries-hydrate';
import { getHomeWindowFixtures } from '@/lib/db/queries/home-page';
import type { HomeFixture } from '@/lib/home/model';
import { getVerifiedBroadcasts } from '@/lib/tv-schedule/broadcasts';
import { buildScheduleBroadcastGraph } from '@/lib/tv-schedule/broadcast-schema';
import { getScheduleDayBounds, loadTvSchedule } from '@/lib/tv-schedule/data';
import { fetchBzzoiroBroadcasts } from '@/lib/tv-schedule/provider-feeds';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }));
vi.mock('@/lib/db/client', () => ({ db: {} }));
vi.mock('@/lib/db/queries/home-page', () => ({ getHomeWindowFixtures: vi.fn() }));

describe('TV schedule calendar boundaries', () => {
  it.each([
    ['2026-03-08', '2026-03-08T05:00:00.000Z', '2026-03-09T04:00:00.000Z'],
    ['2026-11-01', '2026-11-01T04:00:00.000Z', '2026-11-02T05:00:00.000Z'],
  ])('loads the complete local day across the New York clock change on %s', (date, start, end) => {
    const { from, to } = getScheduleDayBounds(date, 'America/New_York');
    expect([from.toISOString(), to.toISOString()]).toEqual([start, end]);
  });
});

describe('TV providers on the standalone schedule', () => {
  function team(id: number, name: string): TeamSnapshot {
    return {
      id,
      name: { en: name },
      shortName: {},
      slug: '',
      code: null,
      countryCode: 'SA',
      logoUrl: null,
      isNational: false,
    };
  }

  const shababEttifaq: HomeFixture = {
    id: 1603095,
    competitionId: 307,
    seasonYear: 2026,
    homeTeamId: 2940,
    awayTeamId: 2934,
    homeTeam: team(2940, 'Al Shabab'),
    awayTeam: team(2934, 'Al Ettifaq'),
    kickoffAt: new Date('2026-12-03T14:40:00Z'),
    statusCode: 'FT',
    round: 'Regular Season - 14',
    roundNumber: 14,
    minute: null,
    homeScore: 1,
    awayScore: 0,
    homeScoreHt: 0,
    awayScoreHt: 0,
    homeScorePen: null,
    awayScorePen: null,
    venueId: null,
    venue: null,
  };
  const options = { date: '2026-12-03', timeZone: 'Africa/Casablanca' };
  const bzz = {
    id: 124386,
    league_id: 17,
    event_id: 654213,
    home_team: 'Al-Shabab',
    away_team: 'Al-Ettifaq',
    event_date: shababEttifaq.kickoffAt.toISOString(),
    scheduled_start_time: '2026-12-03T14:30:00Z',
    country_code: 'DZ',
    channel_name: 'Thmanyah 2',
  };
  const soc = {
    data: [
      { name: 'Thmanyah', country: { cc: 'dz' }, type: '1' },
      { name: 'Thmanyah', country: { cc: 'bh' }, type: '1' },
      { name: 'Thmanyah', country: { cc: 'td' }, type: '1' },
    ],
    meta: { count: 3 },
  };

  function mockRegionalFeed() {
    return vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ count: 0, results: [] }));
  }

  beforeEach(() => {
    vi.stubEnv('BZZOIRO_API_KEY', 'bzz-test-key');
    vi.stubEnv('SOCCERSAPI_API_KEY', 'soc-test-key');
    vi.stubEnv('SOCCERSAPI_TV_DISPLAY_RIGHTS_REFERENCE', 'Test display approval');
    vi.mocked(getHomeWindowFixtures).mockResolvedValue({
      fixtures: [shababEttifaq],
      competitions: [],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('prefers Bzzoiro by territory and uses SoccersAPI only for a corroborated gap', async () => {
    const fetchMock = mockRegionalFeed()
      .mockResolvedValueOnce(Response.json({ count: 1, results: [bzz] }))
      .mockResolvedValueOnce(Response.json(soc));
    vi.stubGlobal('fetch', fetchMock);

    const schedule = await loadTvSchedule(options);
    expect(schedule.fixtures).toEqual([shababEttifaq]);
    expect(
      schedule.broadcasts.map(({ countryCode, channelName, platform }) => [
        countryCode,
        channelName,
        platform,
      ]),
    ).toEqual([
      ['DZ', 'Thmanyah 2', 'tv'],
      ['BH', 'Thmanyah', 'streaming'],
    ]);
    expect(schedule.broadcasts.every((row) => !('rightsReference' in row))).toBe(true);
    expect(schedule.broadcasts[0]).not.toHaveProperty('attribution');
    expect(schedule.broadcasts[1]).toHaveProperty('attribution', 'SoccersAPI');
    const [morocco, primary, secondary] = fetchMock.mock.calls;
    expect(new URL(morocco[0] as URL).searchParams.get('country_code')).toBe('MA');
    expect(new URL(primary[0] as URL).searchParams.get('league_id')).toBe('17');
    expect(new URL(secondary[0] as URL).searchParams.get('id')).toBe('2695026');
    expect(new Headers(primary[1]?.headers).get('Authorization')).toBe('Token bzz-test-key');
    expect(new Headers(secondary[1]?.headers).get('Authorization')).toBe('Bearer soc-test-key');
    expect(new URL(secondary[0] as URL).searchParams.has('api_key')).toBe(false);
  });

  it('uses Bzzoiro exclusively when the TV Schedule enables Bzzoiro-only mode', async () => {
    const fetchMock = mockRegionalFeed().mockResolvedValueOnce(
      Response.json({ count: 1, results: [bzz] }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const schedule = await loadTvSchedule({ ...options, bzzoiroOnly: true });
    expect(schedule.broadcasts).toHaveLength(1);
    expect(schedule.broadcasts[0]).toMatchObject({
      sourceProvider: 'Bzzoiro',
      countryCode: 'DZ',
      channelName: 'Thmanyah 2',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const fixture = {
      ...shababEttifaq,
      homeTeam: { ...team(2940, 'Al Shabab'), slug: 'al-shabab-2940' },
      awayTeam: { ...team(2934, 'Al Ettifaq'), slug: 'al-ettifaq-2934' },
    };
    const [listing] = schedule.broadcasts;
    const graphInputs = [
      listing,
      { ...listing, countryCode: 'MA' },
      { ...listing, sourceProvider: 'SoccersAPI', channelName: 'Other channel' },
      listing,
    ];
    const baseUrl = 'https://dimascore.ma';
    for (const locale of ['ar', 'fr', 'en'] as const) {
      const graph = buildScheduleBroadcastGraph(baseUrl, locale, [fixture], () => graphInputs, {
        code: 'DZ',
        name: 'Algeria',
      });
      const [broadcast, service] = graph['@graph'];
      expect(graph['@graph']).toHaveLength(2);
      expect(broadcast).toMatchObject({
        '@type': 'BroadcastEvent',
        '@id': baseUrl + '/#broadcast-1603095-dz-tv-thmanyah-2',
        broadcastOfEvent: {
          '@id': baseUrl + '/' + locale + '/match/al-shabab-vs-al-ettifaq-1603095#event',
        },
        publishedOn: { '@id': service['@id'] },
      });
      expect(broadcast).not.toHaveProperty('startDate');
      expect(broadcast).not.toHaveProperty('isLiveBroadcast');
      expect(service).toMatchObject({
        '@type': 'BroadcastService',
        name: 'Thmanyah 2',
        areaServed: { '@type': 'Country', identifier: 'DZ' },
      });
    }
    const noListings = buildScheduleBroadcastGraph(baseUrl, 'en', [fixture], () => [], {
      code: 'DZ',
      name: 'Algeria',
    });
    expect(noListings['@graph']).toEqual([]);
  });

  it('retains fixtures and approved gaps if Bzzoiro is unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockResolvedValueOnce(Response.json(soc)),
    );

    const schedule = await loadTvSchedule(options);
    expect(schedule.fixtures).toEqual([shababEttifaq]);
    expect(schedule.broadcasts.map(({ countryCode }) => countryCode)).toEqual(['DZ', 'BH']);
  });

  it('matches Bzzoiro LASK from the Morocco feed when the regional feed is unavailable', async () => {
    vi.stubEnv('SOCCERSAPI_API_KEY', '');
    const fixture: HomeFixture = {
      ...shababEttifaq,
      id: 1635676,
      competitionId: 2,
      homeTeamId: 1026,
      awayTeamId: 611,
      homeTeam: team(1026, 'LASK Linz'),
      awayTeam: team(611, 'Fenerbahçe'),
      kickoffAt: new Date('2026-12-09T20:00:00Z'),
      statusCode: 'NS',
    };
    vi.mocked(getHomeWindowFixtures).mockResolvedValue({ fixtures: [fixture], competitions: [] });
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          Response.json({
            count: 1,
            results: [
              {
                id: 326314,
                event_id: 601134,
                league_id: 7,
                home_team: 'LASK',
                away_team: 'Fenerbahçe',
                event_date: fixture.kickoffAt.toISOString(),
                country_code: 'MA',
                channel_name: 'beIN SPORTS 7',
              },
            ],
          }),
        )
        .mockResolvedValueOnce(new Response(null, { status: 503 })),
    );

    const { broadcasts } = await loadTvSchedule({ ...options, date: '2026-12-09' });
    expect(broadcasts).toMatchObject([
      { fixtureId: fixture.id, countryCode: 'MA', channelName: 'beIN SPORTS 7' },
    ]);
  });

  it('keeps the SoccersAPI fallback disabled without display rights', async () => {
    vi.stubEnv('SOCCERSAPI_TV_DISPLAY_RIGHTS_REFERENCE', '');
    const fetchMock = mockRegionalFeed().mockResolvedValueOnce(
      Response.json({ count: 1, results: [bzz] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { broadcasts } = await loadTvSchedule(options);
    expect(broadcasts.map((row) => row.countryCode)).toEqual(['DZ']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('drops primary and fallback rows after a kickoff change', async () => {
    vi.mocked(getHomeWindowFixtures).mockResolvedValue({
      fixtures: [{ ...shababEttifaq, kickoffAt: new Date('2026-12-03T16:40:00Z') }],
      competitions: [],
    });
    const fetchMock = mockRegionalFeed().mockResolvedValueOnce(
      Response.json({ count: 1, results: [bzz] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    expect((await loadTvSchedule(options)).broadcasts).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('drops a primary listing when two upstream fixtures match the same game', async () => {
    vi.stubEnv('SOCCERSAPI_API_KEY', '');
    vi.stubGlobal(
      'fetch',
      mockRegionalFeed().mockResolvedValueOnce(
        Response.json({ count: 2, results: [bzz, { ...bzz, id: 987, event_id: 654999 }] }),
      ),
    );
    expect((await loadTvSchedule(options)).broadcasts).toEqual([]);
  });

  it('reads all Bzzoiro pages and drops rows outside the exact league and UTC day', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (url) => {
      const offset = new URL(url as URL).searchParams.get('offset');
      return offset === '0'
        ? Response.json({
            count: 3,
            results: [bzz, { ...bzz, id: 123, event_date: '2026-12-04T00:00:00Z' }],
          })
        : Response.json({ count: 3, results: [{ ...bzz, id: 124, league_id: 7 }] });
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchBzzoiroBroadcasts(17, '2026-12-03')).resolves.toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('deduplicates an identical listing repeated across Bzzoiro pages', async () => {
    const other = { ...bzz, id: 124387, country_code: 'BH' };
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json({ count: 3, results: [bzz, other] }))
        .mockResolvedValueOnce(Response.json({ count: 3, results: [other] })),
    );

    const rows = await fetchBzzoiroBroadcasts(17, '2026-12-03');
    expect(rows.map((row) => row.countryCode)).toEqual(['DZ', 'BH']);
  });

  it('drops primary listings when one upstream event ID matches two games', async () => {
    vi.stubEnv('SOCCERSAPI_API_KEY', '');
    const taawonAbha: HomeFixture = {
      ...shababEttifaq,
      id: 1603096,
      homeTeamId: 2936,
      awayTeamId: 2951,
      homeTeam: team(2936, 'Al Taawon'),
      awayTeam: team(2951, 'Abha'),
      kickoffAt: new Date('2026-12-03T14:45:00Z'),
    };
    vi.mocked(getHomeWindowFixtures).mockResolvedValue({
      fixtures: [shababEttifaq, taawonAbha],
      competitions: [],
    });
    vi.stubGlobal(
      'fetch',
      mockRegionalFeed().mockResolvedValueOnce(
        Response.json({
          count: 2,
          results: [
            bzz,
            {
              ...bzz,
              id: 987,
              home_team: 'Al-Taawon',
              away_team: 'Abha',
              event_date: taawonAbha.kickoffAt.toISOString(),
            },
          ],
        }),
      ),
    );
    expect((await loadTvSchedule(options)).broadcasts).toEqual([]);
  });
});

describe('public broadcast listings', () => {
  const now = new Date('2026-12-08T12:00:00Z');
  const fixture = {
    id: 1,
    competitionId: 2,
    seasonYear: 2026,
    homeTeamId: 3,
    awayTeamId: 4,
    kickoffAt: new Date('2026-12-08T20:00:00Z'),
    statusCode: 'NS',
  };
  const listing = {
    fixtureId: fixture.id,
    competitionId: fixture.competitionId,
    seasonYear: fixture.seasonYear,
    homeTeamId: fixture.homeTeamId,
    awayTeamId: fixture.awayTeamId,
    kickoffUtc: fixture.kickoffAt.toISOString(),
    countryCode: 'MA',
    channelName: 'Test channel',
    commentaryLanguage: null,
    platform: 'tv' as const,
    checkedAt: '2026-12-08T10:00:00Z',
    validUntil: '2026-12-09T00:00:00Z',
    programmeType: 'live' as const,
    verification: 'verified' as const,
    sourceProvider: 'Test source',
    sourceReference: 'Test programme',
    redistributionApproved: true,
    rightsReference: 'Test approval',
  };

  it('publishes eligible channels without leaking verification evidence', () => {
    const broadcasts = getVerifiedBroadcasts(
      [fixture],
      [listing, { ...listing, channelName: 'Another channel' }],
      now,
    );
    expect(broadcasts).toHaveLength(2);
    expect(broadcasts[0]).toMatchObject({
      fixtureId: 1,
      countryCode: 'MA',
      commentaryLanguage: null,
    });
    expect(broadcasts[0]).not.toHaveProperty('sourceReference');
    expect(broadcasts[0]).not.toHaveProperty('rightsReference');
  });

  it.each([
    { redistributionApproved: false },
    { rightsReference: '' },
    { verification: 'conflicted' as const },
    { programmeType: 'replay' as const },
    { validUntil: now.toISOString() },
    { homeTeamId: fixture.awayTeamId, awayTeamId: fixture.homeTeamId },
  ])('omits ineligible listings when %j', (overrides) => {
    expect(getVerifiedBroadcasts([fixture], [{ ...listing, ...overrides }], now)).toEqual([]);
  });

  it('omits listings after a postponement or kickoff change', () => {
    const postponed = { ...fixture, statusCode: 'PST' };
    const rescheduled = { ...fixture, kickoffAt: new Date('2026-12-08T22:00:00Z') };
    expect(getVerifiedBroadcasts([postponed], [listing], now)).toEqual([]);
    expect(getVerifiedBroadcasts([rescheduled], [listing], now)).toEqual([]);
  });

  it('starts with no provisioned broadcast records', () => {
    expect(getVerifiedBroadcasts([fixture])).toEqual([]);
  });

  it.each([
    ['fr-ca', 'fr-CA'],
    ['fr_CA', null],
    ['', null],
  ])('normalizes confirmed language %j to %j', (commentaryLanguage, expected) => {
    const [broadcast] = getVerifiedBroadcasts([fixture], [{ ...listing, commentaryLanguage }], now);
    expect(broadcast.commentaryLanguage).toBe(expected);
  });

  it.each([
    ['https://example.com/schedule', 'https://example.com/schedule'],
    ['http://example.com', undefined],
    ['https://', undefined],
    ['https://user@example.com', undefined],
    ['https://:password@example.com', undefined],
  ])('only emits safe HTTPS channel links', (channelUrl, expected) => {
    const [broadcast] = getVerifiedBroadcasts([fixture], [{ ...listing, channelUrl }], now);
    expect(broadcast.channelUrl).toBe(expected);
  });
});
