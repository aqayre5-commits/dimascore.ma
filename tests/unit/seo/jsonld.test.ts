import { assert, describe, expect, it } from 'vitest';
import {
  clubTeamEntityId,
  buildBotolaCoverage,
  buildBotolaLeague,
  buildFixtureItemList,
  buildPlayerRankingItemList,
  buildStandingsItemList,
  buildGraph,
  buildPerson,
  buildSportsTeam,
  buildWebPage,
  buildSportsEventMatch,
  buildWebSite,
  playerEntityId,
  sportsEventStatus,
} from '@/lib/seo/jsonld';
import { sameAsForSportsTeam } from '@/lib/seo/club-same-as';
import { getVerifiedMatchVenue, resolveVerifiedMatchVenue } from '@/lib/seo/verified-match-venues';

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
      '@id': `${base}/#venue-stamford-bridge-london`,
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
    { id: 593, name: 'White Hart Lane' },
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

  it('reuses one venue identity for both matches in every language', () => {
    for (const id of [1347239, 1545826]) {
      for (const locale of ['ar', 'fr', 'en'] as const) {
        const stadium = resolveVerifiedMatchVenue({ id, statusCode: 'FT', venue: null }, locale);
        assert(stadium);
        const event = buildSportsEventMatch({
          url: `${base}/${locale}/match/example-${id}`,
          homeName: 'Morocco',
          awayName: 'Opponent',
          kickoffAt: new Date('2025-12-21T19:00:00.000Z'),
          statusCode: 'FT',
          venue: stadium,
        });
        expect(event?.location).toEqual({
          '@type': 'Place',
          '@id': `${base}/#venue-prince-moulay-abdellah-rabat`,
          name: stadium.name,
          address: {
            '@type': 'PostalAddress',
            streetAddress: locale === 'ar' ? 'المسيرة، حي يعقوب المنصور' : 'El Massira C.Y.M.',
            addressLocality: locale === 'ar' ? 'الرباط' : 'Rabat',
            postalCode: '10000',
            addressCountry: 'MA',
          },
        });
      }
    }
  });

  it('keeps missing and conflicting fixture venues out of the verified fallback', () => {
    const fixture = { id: 1347239, venue: null, statusCode: 'FT' };
    expect(resolveVerifiedMatchVenue({ ...fixture, id: 1651750 }, 'en')).toBeUndefined();
    expect(resolveVerifiedMatchVenue({ ...fixture, statusCode: 'PST' }, 'en')).toBeUndefined();
    const otherVenue = { id: 1108, name: 'Stade Saniat Rmel' };
    expect(resolveVerifiedMatchVenue({ ...fixture, venue: otherVenue }, 'en')).toBeUndefined();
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

describe('player profile identities', () => {
  it('uses one Person identity with a distinct WebPage for each localized profile', () => {
    const entityId = playerEntityId(base, 9);
    expect(entityId).toBe(`${base}/#player-9`);
    expect(playerEntityId(base, 744)).not.toBe(entityId);

    for (const locale of ['ar', 'fr', 'en']) {
      const url = `${base}/${locale}/player/a-hakimi-9`;
      const name = locale === 'ar' ? 'أشرف حكيمي' : 'Achraf Hakimi';
      const page = buildWebPage({ url, baseUrl: base, locale, name, mainEntityId: entityId });
      const person = buildPerson({ url, name, entityId });

      expect(page).toMatchObject({
        '@id': `${url}#webpage`,
        url,
        mainEntity: { '@id': entityId },
      });
      expect(person).toMatchObject({
        '@type': 'Person',
        '@id': entityId,
        name,
        url,
        mainEntityOfPage: { '@id': `${url}#webpage` },
      });
    }
  });

  it('keeps the existing identity for a person without a shared entity ID', () => {
    const url = `${base}/fr/coach/example-7`;
    expect(buildPerson({ url, name: 'Example Coach', affiliation: 'Example Club' })).toMatchObject({
      '@id': `${url}#person`,
      affiliation: { '@type': 'SportsTeam', name: 'Example Club' },
    });
  });

  it('references the same club identity as the localized club page', () => {
    const id = clubTeamEntityId(base, { id: 85, isNational: false })!;
    const url = `${base}/ar/team/france/paris-saint-germain-85`;
    const name = 'باريس سان جيرمان';
    const club = buildSportsTeam({ url, name, entityId: id });
    const player = buildPerson({
      url: `${base}/ar/player/a-hakimi-9`,
      name: 'أشرف حكيمي',
      affiliation: { '@id': id, name, url },
    });

    expect(player.affiliation).toEqual({ '@type': 'SportsTeam', '@id': club['@id'], name, url });
    expect(clubTeamEntityId(base, { id: 31, isNational: false })).toBeUndefined();
    expect(clubTeamEntityId(base, { id: 14461, isNational: true })).toBeUndefined();
    expect(clubTeamEntityId(base, { id: -1 })).toBeUndefined();
  });

  it('lists athletes using the same Person identities as their profiles', () => {
    const url = `${base}/ar/team/france/paris-saint-germain-85`;
    const name = 'باريس سان جيرمان';
    const entityId = clubTeamEntityId(base, { id: 85, isNational: false })!;
    const player = {
      entityId: playerEntityId(base, 9),
      name: 'أشرف حكيمي',
      url: `${base}/ar/player/a-hakimi-9`,
    };
    const profile = buildPerson({ ...player, affiliation: { '@id': entityId, name, url } });
    const squad = buildSportsTeam({ url, name, entityId, athletes: [player] });

    expect(squad.athlete).toEqual([
      { '@type': 'Person', '@id': profile['@id'], name: player.name, url: player.url },
    ]);
    expect(profile.affiliation).toMatchObject({ '@id': squad['@id'] });
    expect(buildSportsTeam({ url, name, entityId, athletes: [] })).not.toHaveProperty('athlete');
  });
});

describe('club identities across DimaScore', () => {
  it('links reviewed profiles to the language-specific article and distinct club IDs', () => {
    const madrid = { id: 541, isNational: false };
    const madridWomen = { id: 15224, isNational: false };
    const madridLinks = sameAsForSportsTeam(madrid, 'fr');
    const womenLinks = sameAsForSportsTeam(madridWomen, 'fr');
    expect(madridLinks).toEqual([
      'https://www.wikidata.org/wiki/Q8682',
      'https://fr.wikipedia.org/wiki/Real_Madrid_Club_de_F%C3%BAtbol',
    ]);
    expect(womenLinks).toEqual([
      'https://www.wikidata.org/wiki/Q96791589',
      'https://fr.wikipedia.org/wiki/Real_Madrid_Club_de_F%C3%BAtbol_(f%C3%A9minines)',
    ]);
    expect(clubTeamEntityId(base, madrid)).toBe(`${base}/#team-541`);
    expect(clubTeamEntityId(base, madridWomen)).toBe(`${base}/#team-15224`);
    expect(sameAsForSportsTeam({ id: 9_999_999, isNational: false }, 'fr')).toBeUndefined();
    expect(sameAsForSportsTeam({ id: 31, isNational: true }, 'fr')).toEqual([
      'https://en.wikipedia.org/wiki/Morocco_national_football_team',
    ]);
  });
});

describe('Botola semantic triples pilot', () => {
  it('links exact matchweeks and their localized pages to a stable edition', () => {
    const cases = [
      { locale: 'en', root: '/en/football/morocco/botola-pro', round: 'round', lang: 'en' },
      { locale: 'fr', root: '/fr/football/maroc/botola-pro', round: 'journee', lang: 'fr-MA' },
      {
        locale: 'ar',
        root: '/ar/كرة-القدم/المغرب/البطولة-الاحترافية',
        round: 'الجولة',
        lang: 'ar-MA',
      },
    ] as const;
    const leagueId = `${base}/#competition-200`;
    for (const { locale, root, round: segment, lang } of cases) {
      const editionHref = `${root}/2025`;
      const href = `${editionHref}/${segment}/10`;
      const url = new URL(href, base).href;
      const args = { baseUrl: base, locale, leagueName: 'Botola', seasonYear: 2025 };
      const { season, round, collectionId } = buildBotolaCoverage({
        ...args,
        editionHref,
        round: { number: 10, name: 'Matchweek 10', href },
      });
      expect(season).toMatchObject({
        '@type': 'Collection',
        '@id': `${leagueId}-season-2025`,
        about: { '@id': leagueId },
        inLanguage: lang,
        url: new URL(editionHref, base).href,
      });
      const rolling = buildBotolaCoverage({ ...args, editionHref: root });
      expect(rolling.season['@id']).toBe(season['@id']);
      expect(rolling.round).toBeUndefined();
      expect(round).toMatchObject({
        '@type': 'Collection',
        '@id': `${leagueId}-season-2025-round-10`,
        url,
        isPartOf: { '@id': season['@id'] },
      });
      const page = buildWebPage({ url, baseUrl: base, name: 'Matchweek 10', locale, collectionId });
      expect(page.isPartOf).toEqual([{ '@id': `${base}/#website` }, { '@id': round?.['@id'] }]);
    }
  });

  it('links localized league overviews and member clubs to the same league and its country', () => {
    const leagueId = `${base}/#competition-200`;
    const cases = [
      { locale: 'en', url: '/en/football/morocco/botola-pro', country: 'Morocco' },
      { locale: 'fr', url: '/fr/football/maroc/botola-pro', country: 'Maroc' },
      { locale: 'ar', url: '/ar/كرة-القدم/المغرب/البطولة-الاحترافية', country: 'المغرب' },
    ] as const;
    for (const { locale, url: path, country } of cases) {
      const url = new URL(path, base).href;
      const league = buildBotolaLeague(base, locale, 'Botola Pro');
      expect(league).toMatchObject({
        '@type': 'SportsOrganization',
        '@id': leagueId,
        url,
        sport: 'Football',
        areaServed: { '@type': 'Country', name: country },
      });
      const page = buildWebPage({
        url,
        name: 'Botola Pro',
        baseUrl: base,
        locale,
        type: 'CollectionPage',
        about: { '@id': league['@id'] },
        mainEntityId: league['@id'],
      });
      expect(page.about).toEqual({ '@id': leagueId });
      expect(page.mainEntity).toEqual({ '@id': leagueId });
      const club = buildSportsTeam({
        url: `${base}/${locale}/team/morocco/wydad-ac`,
        name: 'Wydad AC',
        competitionName: 'Botola Pro',
        competitionEntityId: league['@id'],
      });
      expect(club.memberOf).toMatchObject({ '@id': leagueId, name: 'Botola Pro' });
    }
  });

  it('links a verified match event and its page to the league without requiring an event', () => {
    const url = `${base}/ar/match/wydad-ac-vs-maghreb-fes-1651759`;
    const league = buildBotolaLeague(base, 'ar', 'البطولة الاحترافية');
    const about = { '@id': league['@id'] };
    const mentions = [
      {
        '@type': 'SportsTeam',
        '@id': `${base}/#team-968`,
        name: 'Wydad AC',
        url: `${base}/ar/team/morocco/wydad-ac`,
      },
      {
        '@type': 'SportsTeam',
        '@id': `${base}/#team-3453`,
        name: 'Maghreb Fès',
        url: `${base}/ar/team/morocco/maghreb-fes`,
      },
    ];
    const page = buildWebPage({
      url,
      name: 'Wydad AC – Maghreb Fès',
      locale: 'ar',
      baseUrl: base,
      about,
      mentions,
    });
    const match = {
      url,
      homeName: 'Wydad AC',
      awayName: 'Maghreb Fès',
      kickoffAt: new Date('2026-12-13T16:00:00Z'),
      statusCode: 'FT',
      competitionEntityId: league['@id'],
    };
    const event = buildSportsEventMatch({ ...match, venue });
    expect(event).toMatchObject({ '@type': 'SportsEvent', about });
    expect(page.about).toEqual(about);
    expect(page.mentions).toEqual(mentions);
    expect(
      buildGraph(page, event, league)['@graph'].filter((node) => node['@id'] === league['@id']),
    ).toEqual([league]);

    const unverifiedEvent = buildSportsEventMatch(match);
    expect(unverifiedEvent).toBeNull();
    expect(buildGraph(page, unverifiedEvent, league)['@graph']).toEqual([page, league]);
  });

  it('uses one entity ID across languages and in eligible match markup', () => {
    const entityId = clubTeamEntityId(base, { id: 968, isNational: false });
    expect(entityId).toBe(`${base}/#team-968`);
    expect(clubTeamEntityId(base, { id: 3449, isNational: false })).toBe(`${base}/#team-3449`);
    expect(clubTeamEntityId(base, { id: 49, isNational: false })).toBe(`${base}/#team-49`);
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

it('describes the displayed standings order and reuses reviewed club IDs', () => {
  const url = `${base}/fr/football/maroc/botola-pro/classement`;
  const clubs = [
    {
      name: 'Wydad AC',
      url: `${base}/fr/team/morocco/wydad-ac`,
      entityId: clubTeamEntityId(base, { id: 968, isNational: false }),
    },
    {
      name: 'CR Khemis Zemamra',
      url: `${base}/fr/team/morocco/cr-khemis-zemamra-3449`,
      entityId: clubTeamEntityId(base, { id: 3449, isNational: false }),
    },
  ];
  const list = buildStandingsItemList(url, 'Classement de la Botola Pro', clubs);
  expect(list?.['@id']).toBe(`${url}#standings`);
  expect(list?.itemListElement).toEqual(
    clubs.map(({ name, url, entityId }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      item: { '@type': 'SportsTeam', name, url, '@id': entityId },
    })),
  );
  expect(buildStandingsItemList(url, 'Classement de la Botola Pro', [])).toBeNull();
});

it('links a scorer to the same person across profile languages', () => {
  const id = playerEntityId(base, 215998);
  expect(id).toBe(`${base}/#player-215998`);
  for (const locale of ['ar', 'fr', 'en']) {
    const url = `${base}/${locale}/player/i-riahi-215998`;
    const pageUrl = `${base}/${locale}/statistics`;
    const person = buildPerson({ url, name: 'Imad Riahi', entityId: id });
    const list = buildPlayerRankingItemList(pageUrl, 'Top scorers', [
      { url, name: 'Imad Riahi', entityId: id },
    ]);
    expect(person['@id']).toBe(id);
    expect(person.mainEntityOfPage).toEqual({ '@id': `${url}#webpage` });
    expect(list?.itemListElement).toEqual([
      {
        '@type': 'ListItem',
        position: 1,
        item: { '@type': 'Person', '@id': id, name: 'Imad Riahi', url },
      },
    ]);
    expect(buildPlayerRankingItemList(pageUrl, 'Top scorers', [])).toBeNull();
    const assists = buildPlayerRankingItemList(
      pageUrl,
      'Assists',
      [{ url, name: 'Imad Riahi', entityId: id }],
      'top-assists',
    );
    expect(assists).toMatchObject({
      '@id': `${pageUrl}#top-assists`,
      name: 'Assists',
      mainEntityOfPage: { '@id': `${pageUrl}#webpage` },
      numberOfItems: 1,
    });
  }
});
