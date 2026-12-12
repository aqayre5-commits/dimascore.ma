import { assert, describe, expect, it } from 'vitest';
import {
  botolaPilotTeamEntityId,
  buildFixtureItemList,
  buildGraph,
  buildSportsTeam,
  buildWebPage,
  buildSportsEventMatch,
  buildWebSite,
  sportsEventStatus,
} from '@/lib/seo/jsonld';
import { getVerifiedMatchVenue } from '@/lib/seo/verified-match-venues';

const base = 'https://dimascore.ma';
const SCHEDULED = 'https://schema.org/EventScheduled';
const venue = getVerifiedMatchVenue({ id: 519, name: 'Stamford Bridge' });

describe('sportsEventStatus', () => {
  it('uses only schema.org EventStatusType values', () => {
    // Played, awarded and walkover took place as scheduled. EventCompleted is not in the enum.
    for (const code of ['FT', 'AET', 'PEN', 'AWD', 'WO', 'NS', 'TBD', '1H', 'SUSP']) {
      expect(sportsEventStatus(code)).toBe(SCHEDULED);
    }
    expect(sportsEventStatus('PST')).toBe('https://schema.org/EventPostponed');
    expect(sportsEventStatus('CANC')).toBe('https://schema.org/EventCancelled');
    expect(sportsEventStatus('ABD')).toBe('https://schema.org/EventCancelled');
    expect(JSON.stringify(Object.values({ FT: sportsEventStatus('FT') }))).not.toContain(
      'EventCompleted',
    );
  });
});

describe('buildSportsEventMatch', () => {
  it('keeps the language url and the visible heading, and does not invent a score', () => {
    const url = `${base}/en/match/netherlands-germany-1528862`;
    const node = buildSportsEventMatch({
      url,
      name: 'Netherlands 1–1 Germany — UEFA Nations League',
      homeName: 'Netherlands',
      awayName: 'Germany',
      kickoffAt: new Date('2026-09-24T18:45:00.000Z'),
      statusCode: 'FT',
      venue,
    });
    assert(node);
    expect(node.url).toBe(url);
    expect(node['@id']).toBe(`${url}#event`);
    expect(node.name).toBe('Netherlands 1–1 Germany — UEFA Nations League');
    expect(node.eventStatus).toBe(SCHEDULED);
    expect(node).not.toHaveProperty('homeScore');
    expect(node).not.toHaveProperty('awayScore');
    expect(JSON.stringify(node)).not.toContain('EventCompleted');
  });

  it('keeps an upcoming match on its language url', () => {
    const url = `${base}/ar/match/netherlands-germany-1528862`;
    const node = buildSportsEventMatch({
      url,
      name: 'هولندا ضد ألمانيا — دوري الأمم الأوروبية',
      homeName: 'هولندا',
      awayName: 'ألمانيا',
      kickoffAt: new Date('2026-11-20T18:00:00.000Z'),
      statusCode: 'NS',
      venue,
    });
    assert(node);
    expect(node.url).toBe(url);
    expect(node.eventStatus).toBe(SCHEDULED);
    expect(node).not.toHaveProperty('homeScore');
    expect(node).not.toHaveProperty('awayScore');
  });

  it('marks a postponed match as EventPostponed', () => {
    const node = buildSportsEventMatch({
      url: `${base}/fr/match/example-1`,
      homeName: 'Raja',
      awayName: 'Wydad',
      kickoffAt: new Date('2026-11-01T18:00:00.000Z'),
      statusCode: 'PST',
      venue,
    });
    assert(node);
    expect(node.eventStatus).toBe('https://schema.org/EventPostponed');
    expect(node).not.toHaveProperty('homeScore');
  });
});

describe('buildSportsEventMatch: Event rich-result fields, only what the page shows', () => {
  const url = `${base}/ar/match/manchester-city-fulham-1379071`;
  const node = buildSportsEventMatch({
    url,
    locale: 'ar',
    name: 'مانشستر سيتي ضد فولهام — الدوري الإنجليزي الممتاز',
    description: 'فولهام يتقدم 1–0 على مانشستر سيتي بين الشوطين.',
    homeName: 'مانشستر سيتي',
    awayName: 'فولهام',
    homeLogo: 'https://media.api-sports.io/football/teams/50.png',
    awayLogo: 'https://media.api-sports.io/football/teams/36.png',
    homeUrl: `${base}/ar/equipe/manchester-city-50`,
    awayUrl: `${base}/ar/equipe/fulham-36`,
    kickoffAt: new Date('2026-11-21T15:00:00.000Z'),
    statusCode: 'HT',
    venue,
  });
  assert(node);

  it('has location with a PostalAddress, image, performer, home/away teams', () => {
    expect(node.location).toEqual({
      '@type': 'Place',
      name: 'Stamford Bridge',
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Fulham Road',
        addressLocality: 'London',
        postalCode: 'SW6 1HS',
        addressCountry: 'GB',
      },
    });
    expect(node.sport).toBe('Football');
    expect(node).not.toHaveProperty('superEvent');
    expect(node.eventAttendanceMode).toBe('https://schema.org/OfflineEventAttendanceMode');
    expect(node.image).toHaveLength(2);
    expect(node.homeTeam).toEqual({ '@id': `${url}#home-team` });
    expect(node.awayTeam).toEqual({ '@id': `${url}#away-team` });
    expect(node.performer).toEqual([
      { '@type': 'SportsTeam', '@id': `${url}#home-team`, name: 'مانشستر سيتي' },
      { '@type': 'SportsTeam', '@id': `${url}#away-team`, name: 'فولهام' },
    ]);
    const competitors = node.competitor as Array<Record<string, unknown>>;
    expect(competitors.map((c) => c.name)).toEqual(['مانشستر سيتي', 'فولهام']);
    expect(competitors[1].url).toBe(`${base}/ar/equipe/fulham-36`);
    expect(node.description).toContain('فولهام');
  });

  it('uses the 1200x630 share image as the event image when given', () => {
    const og = `${url}/opengraph-image-2z6s0d`;
    const n = buildSportsEventMatch({
      url,
      locale: 'ar',
      image: og,
      homeName: 'مانشستر سيتي',
      awayName: 'فولهام',
      homeLogo: 'https://media.api-sports.io/football/teams/50.png',
      kickoffAt: new Date('2026-11-21T15:00:00.000Z'),
      statusCode: 'FT',
      venue,
    });
    assert(n);
    expect(n.image).toEqual([og]);
    // The crest stays on the team node.
    const competitors = n.competitor as Array<Record<string, unknown>>;
    expect(competitors[0].logo).toBe('https://media.api-sports.io/football/teams/50.png');
  });

  it('adds nothing we do not have, and no score', () => {
    for (const k of ['organizer', 'offers', 'endDate', 'homeScore', 'awayScore']) {
      expect(node).not.toHaveProperty(k);
    }
  });

  it('defaults the name to the page-language connector, never "vs" on /ar', () => {
    const n = buildSportsEventMatch({
      url,
      locale: 'ar',
      homeName: 'المغرب',
      awayName: 'إسبانيا',
      kickoffAt: new Date('2022-12-06T15:00:00.000Z'),
      statusCode: 'PEN',
      venue,
    });
    assert(n);
    expect(n.name).toBe('المغرب ضد إسبانيا');
  });
});

describe('verified match venue gate', () => {
  it.each([
    null,
    { id: 593, name: 'Tottenham Hotspur Stadium' },
    { id: 10503, name: 'Stamford Bridge' },
    { id: 519, name: null },
  ])('omits the Event node for a missing or unverified venue (%j)', (fixtureVenue) => {
    const node = buildSportsEventMatch({
      url: `${base}/en/match/example-1`,
      homeName: 'Home',
      awayName: 'Away',
      kickoffAt: new Date('2026-12-05T18:00:00.000Z'),
      statusCode: 'NS',
      venue: getVerifiedMatchVenue(fixtureVenue),
    });
    expect(node).toBeNull();
    expect(buildGraph(node)['@graph']).toEqual([]);
  });

  it('recognizes a reviewed stadium by fixture venue ID and name', () => {
    expect(getVerifiedMatchVenue({ id: 10503, name: ' Gtech Community Stadium ' })).toMatchObject({
      name: 'Gtech Community Stadium',
      address: { streetAddress: 'Lionel Road South', postalCode: 'TW8 0RU' },
    });
  });
});

describe('buildWebSite', () => {
  it('does not advertise a search url that 404s', () => {
    const node = buildWebSite(base);
    expect(node.url).toBe(`${base}/ar`);
    expect(node).not.toHaveProperty('potentialAction');
    expect(JSON.stringify(buildGraph(node))).not.toContain('recherche');
    expect(JSON.stringify(node)).not.toContain('SearchAction');
  });
});

describe('Botola semantic triples pilot', () => {
  it('uses one entity ID across languages and in eligible match markup', () => {
    const entityId = botolaPilotTeamEntityId(base, 968);
    expect(entityId).toBe(`${base}/#team-968`);
    expect(botolaPilotTeamEntityId(base, 3449)).toBe(`${base}/#team-3449`);
    expect(botolaPilotTeamEntityId(base, 49)).toBeUndefined();
    for (const locale of ['ar', 'fr', 'en']) {
      const url = `${base}/${locale}/team/morocco/wydad-ac`;
      const club = buildSportsTeam({ url, name: 'Wydad AC', entityId });
      expect(club).toMatchObject({
        '@id': entityId,
        url,
        mainEntityOfPage: { '@id': `${url}#webpage` },
      });
    }
    const event = buildSportsEventMatch({
      url: `${base}/en/match/example-1`,
      homeName: 'Wydad AC',
      awayName: 'Other club',
      homeTeamEntityId: entityId,
      kickoffAt: new Date('2026-12-06T16:00:00Z'),
      statusCode: 'FT',
      venue,
    });
    expect(event?.homeTeam).toEqual({ '@id': entityId });
    expect(event?.awayTeam).toEqual({ '@id': `${base}/en/match/example-1#away-team` });
    expect(event?.competitor).toMatchObject([{ '@id': entityId }, { name: 'Other club' }]);
    expect(event?.performer).toMatchObject([{ '@id': entityId }, { name: 'Other club' }]);
  });

  it('links the collection page to its ordered list of match URLs', () => {
    const url = `${base}/en/football/morocco/botola-pro/2026/round/9`;
    const urls = ['1651749', '1651750'].map((id) => `${base}/en/match/example-${id}`);
    const list = buildFixtureItemList(url, 'Matchweek 9', urls);
    expect(list).toMatchObject({
      '@type': 'ItemList',
      '@id': `${url}#fixtures`,
      numberOfItems: 2,
      itemListElement: urls.map((url, position) => ({
        '@type': 'ListItem',
        position: position + 1,
        url,
      })),
    });
    expect(
      buildWebPage({
        url,
        name: 'Matchweek 9',
        locale: 'en',
        baseUrl: base,
        mainEntityId: list?.['@id'],
      }).mainEntity,
    ).toEqual({ '@id': `${url}#fixtures` });
    expect(buildFixtureItemList(url, 'Matchweek 9', [])).toBeNull();
  });
});
