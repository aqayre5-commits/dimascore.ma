import { describe, expect, it } from 'vitest';
import {
  hubPath,
  legacyHashTab,
  parseHubPath,
  parseTeamRequest,
  registeredCountrySquadIds,
  tabOfSegment,
  requestedTeamSlug,
  teamHref,
  teamHubKind,
  teamHubRenderPath,
  teamDocumentPathWithoutTrailingSlash,
  TAB_SEGMENTS,
} from '@/lib/team/hub-paths';
import { parseEntityPath } from '@/lib/seo/entity-http';
import { clubCountrySlug } from '@/lib/team/club-countries';
import clubCountryCodes from '@/lib/team/club-country-codes.json';
import nationalSquadRoutes from '@/lib/team/national-squad-routes.json';

describe('team hub paths', () => {
  it('builds shared Latin club and national-team paths', () => {
    expect(hubPath('en', 'club', 'arsenal-42', 'squad')).toBe('/en/team/england/arsenal-42/squad');
    expect(hubPath('fr', 'national', 'france-2', 'stats')).toBe('/fr/team/france/men/player-stats');
    expect(hubPath('fr', 'club', 'arsenal-42')).toBe('/fr/team/england/arsenal-42');
    expect(hubPath('ar', 'club', 'arsenal-42', 'squad')).toBe('/ar/team/england/arsenal-42/squad');
  });

  it.each([
    ['morocco', 'men', 'morocco-31', '31'],
    ['morocco', 'women', 'morocco-w-14461', '14461'],
    ['morocco', 'men-u23', 'morocco-u23-10179', '10179'],
    ['algeria', 'men', 'algeria-1532', '1532'],
    ['algeria', 'women', 'algeria-w-18257', '18257'],
    ['algeria', 'men-u23', 'algeria-u23-10186', '10186'],
    ['algeria', 'men-u20', 'algeria-u20-11017', '11017'],
    ['algeria', 'men-u18', 'algeria-u18-19068', '19068'],
    ['algeria', 'men-u17', 'algeria-u17-21295', '21295'],
    ['tunisia', 'men', 'tunisia-28', '28'],
    ['tunisia', 'women', 'tunisia-women-14463', '14463'],
    ['tunisia', 'men-u23', 'tunisia-u23-20562', '20562'],
    ['tunisia', 'men-u20', 'tunisia-u20-11049', '11049'],
    ['tunisia', 'men-u18', 'tunisia-u18-27791', '27791'],
    ['tunisia', 'men-u17', 'tunisia-u17-22930', '22930'],
  ])('uses the stable team ID for %s/%s paths', (country, squad, slug, id) => {
    for (const locale of ['ar', 'fr', 'en'] as const)
      for (const tab of ['overview', 'matches', 'squad', 'stats'] as const) {
        const tabPath = tab === 'overview' ? '' : `/${TAB_SEGMENTS.en[tab]}`;
        const path = `/${locale}/team/${country}/${squad}${tabPath}`;
        expect(hubPath(locale, 'national', slug, tab)).toBe(path);
        expect(hubPath(locale, 'national', id, tab)).toBe(path);
        expect(parseTeamRequest(path)).toMatchObject({
          locale,
          kind: 'national',
          slug: id,
          tab,
          alias: false,
          pathname: path,
        });
        expect(teamHubRenderPath(locale, 'national', slug, tab)).toBe(
          `/${locale}/national-team/${slug}${tabPath}`,
        );
      }
  });

  it('recognizes older Algeria and Tunisia team aliases and excludes unpublished squads', () => {
    expect(parseTeamRequest('/fr/selection/algeria-u17-21295/statistiques-joueurs')).toMatchObject({
      slug: 'algeria-u17-21295',
      tab: 'stats',
      alias: true,
    });
    expect(parseTeamRequest('/ar/national-team/14463/المباريات')).toMatchObject({
      slug: '14463',
      tab: 'matches',
      alias: true,
    });
    expect(parseTeamRequest('/ar/equipe/tunisia-w-14463')).toMatchObject({
      slug: 'tunisia-w-14463',
      tab: 'overview',
      alias: true,
    });
    expect(hubPath('ar', 'national', 'tunisia-w-14463', 'matches')).toBe(
      '/ar/team/tunisia/women/matches',
    );
    expect(parseTeamRequest('/en/team/algeria/women-u20')?.kind).toBe('club');
    expect(parseTeamRequest('/fr/team/tunisia/constructor')?.kind).toBe('club');
  });

  it('round-trips every published national profile using its unique stable ID in all locales', () => {
    const ids = new Set<number>();
    for (const [country, squads] of Object.entries(nationalSquadRoutes)) {
      expect(country).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      for (const [squad, id] of Object.entries(squads)) {
        expect(squad).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        expect(ids.has(id)).toBe(false);
        ids.add(id);
        for (const locale of ['en', 'fr', 'ar'] as const) {
          const url = `/${locale}/team/${country}/${squad}/matches`;
          expect(hubPath(locale, 'national', String(id), 'matches')).toBe(url);
          expect(parseTeamRequest(url)).toMatchObject({
            locale,
            kind: 'national',
            slug: String(id),
            tab: 'matches',
            alias: false,
          });
        }
      }
    }
  });

  it('uses the Tunisia U18 national route even when the provider marks it as a club', () => {
    const team = { id: 27791, slug: 'tunisia-u18-27791', isNational: false };
    expect(teamHubKind(team)).toBe('national');
    expect(teamHref('fr', team)).toBe('/fr/team/tunisia/men-u18');
    expect(hubPath('ar', 'club', team.slug, 'matches')).toBe('/ar/team/tunisia/men-u18/matches');
    expect(parseTeamRequest('/ar/teams/tunisia-u18-27791/matches')).toMatchObject({
      slug: team.slug,
      tab: 'matches',
      alias: true,
    });
    expect(teamHubKind({ id: 2, isNational: false })).toBe('national');
    expect(teamHubKind({ id: 42, isNational: false })).toBe('club');
  });

  it('keeps the requested Wydad URL tied to the correct club ID', () => {
    expect(hubPath('ar', 'club', 'wydad-ac-968')).toBe('/ar/team/morocco/wydad-ac');
    expect(hubPath('fr', 'club', 'wydad-ac')).toBe('/fr/team/morocco/wydad-ac');
    expect(hubPath('fr', 'club', 'another-wydad-1900000795')).toBe(
      '/fr/team/another-wydad-1900000795',
    );
    expect(requestedTeamSlug('wydad-ac')).toBe('968');
    expect(teamHubRenderPath('ar', 'club', 'wydad-ac-968', 'squad')).toBe(
      '/ar/club/wydad-ac-968/squad',
    );
  });

  it('distinguishes country-based club pages from old flat pages with tabs', () => {
    const wydad = {
      kind: 'club',
      slug: 'wydad-ac',
      clubCountry: 'morocco',
      tab: 'squad',
    };
    expect(parseTeamRequest('/ar/team/morocco/wydad-ac/squad')).toMatchObject({
      ...wydad,
      alias: false,
    });
    expect(parseTeamRequest('/ar/teams/morocco/wydad-ac/squad')).toMatchObject({
      ...wydad,
      alias: true,
    });
    expect(parseTeamRequest('/fr/teams/wydad-ac/effectif')).toMatchObject({
      kind: 'club',
      slug: 'wydad-ac',
      tab: 'squad',
      alias: true,
    });
    expect(parseTeamRequest('/en/teams/arsenal-42/transfers')).toMatchObject({
      kind: 'club',
      slug: 'arsenal-42',
      tab: 'transfers',
    });
    expect(parseTeamRequest('/en/teams/england/arsenal-42/nope')?.tab).toBeNull();
  });

  it('uses the recorded country for clubs added after the published inventory', () => {
    const path = hubPath('ar', 'club', 'new-club-1900000000', 'squad', 'GB-WLS');
    expect(path).toBe('/ar/team/wales/new-club-1900000000/squad');
    expect(parseHubPath(path)).toEqual({
      locale: 'ar',
      kind: 'club',
      slug: 'new-club-1900000000',
      clubCountry: 'wales',
      tab: 'squad',
    });
    expect(hubPath('fr', 'club', 'arsenal-42', 'matches', 'MA')).toBe(
      '/fr/team/england/arsenal-42/matches',
    );
  });

  it('has one valid country assignment per club and no overlap with representative teams', () => {
    const knownIds = new Set<number>();
    const nationalIds = new Set(Object.values(nationalSquadRoutes).flatMap(Object.values));
    for (const [code, clubs] of Object.entries(clubCountryCodes.countries)) {
      expect(clubCountrySlug(code)).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
      for (const id of clubs) {
        expect(knownIds.has(id)).toBe(false);
        expect(nationalIds.has(id)).toBe(false);
        knownIds.add(id);
      }
    }
  });

  it.each([
    ['basque-country-23263', 'spain/basque-country', 23263],
    ['macau-1544', 'macau/men-1544', 1544],
    ['mexico-u17-w-25229', 'mexico/women-u17-25229', 25229],
    ['morocco-u17-w-20529', 'morocco/women-u17', 20529],
  ])('preserves the identity of %s when changing its URL family', (slug, route, id) => {
    const team = { id, slug, isNational: false };
    expect(teamHubKind(team)).toBe('national');
    for (const locale of ['ar', 'fr', 'en'] as const) {
      const canonical = `/${locale}/team/${route}`;
      expect(teamHref(locale, team)).toBe(canonical);
      expect(hubPath(locale, 'club', slug, 'matches')).toBe(`${canonical}/matches`);
      expect(parseTeamRequest(`${canonical}/matches`)).toMatchObject({
        kind: 'national',
        slug: String(id),
        tab: 'matches',
      });
    }
  });

  it('lists registered country squads and keeps the Basque regional side distinct', () => {
    expect(registeredCountrySquadIds('morocco')).toContain(20529);
    expect(registeredCountrySquadIds('spain')).not.toContain(23263);
    expect(parseHubPath('/en/team/macau/men')?.slug).toBe('4767');
    expect(parseHubPath('/en/team/mexico/women-u17')?.slug).toBe('12513');
  });
  it('parses every path it builds, in every locale', () => {
    for (const locale of ['en', 'fr', 'ar'] as const)
      for (const kind of ['club', 'national'] as const)
        for (const tab of ['overview', ...Object.keys(TAB_SEGMENTS.en)] as const) {
          const p = hubPath(locale, kind, 'test-team-1900000000', tab as never);
          expect(parseHubPath(p)).toEqual({ locale, kind, slug: 'test-team-1900000000', tab });
          expect(parseHubPath(encodeURI(decodeURIComponent(p)))).toEqual({
            locale,
            kind,
            slug: 'test-team-1900000000',
            tab,
          });
        }
  });

  it('understands old path-tokens when building alternate links', () => {
    expect(parseHubPath('/en/selection/test-team-1900000000')?.kind).toBe('national');
    expect(tabOfSegment('en', 'effectif')).toBeNull();
    expect(parseHubPath('/en/club/test-team-1900000000/effectif')?.tab).toBe('squad');
  });

  it('recognizes old URLs and aliases without accepting unknown suffixes', () => {
    expect(parseTeamRequest('/en/equipe/old-name-42')).toMatchObject({
      locale: 'en',
      kind: 'legacy',
      slug: 'old-name-42',
      tab: 'overview',
      alias: true,
    });
    expect(parseTeamRequest('/fr/national-team/morocco-31/matches')).toMatchObject({
      locale: 'fr',
      kind: 'national',
      slug: 'morocco-31',
      tab: 'matches',
      alias: true,
    });
    expect(parseTeamRequest('/ar/national-team/morocco-31/المباريات')).toMatchObject({
      locale: 'ar',
      kind: 'national',
      slug: 'morocco-31',
      tab: 'matches',
      alias: true,
    });
    expect(parseTeamRequest('/fr/selection/morocco-w-14461/effectif')).toMatchObject({
      locale: 'fr',
      kind: 'national',
      slug: 'morocco-w-14461',
      tab: 'squad',
      alias: true,
    });
    expect(parseTeamRequest('/ar/equipe/morocco-u23-10179')).toMatchObject({
      locale: 'ar',
      kind: 'legacy',
      slug: 'morocco-u23-10179',
      tab: 'overview',
      alias: true,
    });
    expect(parseTeamRequest('/ar/team/morocco/men/التشكيلة')).toMatchObject({
      locale: 'ar',
      kind: 'national',
      slug: '31',
      tab: 'squad',
      alias: true,
    });
    expect(parseTeamRequest('/en/team/morocco/men-u99')?.kind).toBe('club');
    expect(parseTeamRequest('/en/team/morocco/men/matches/extra')?.tab).toBeNull();
    expect(parseTeamRequest('/en/team/france/men')).toMatchObject({
      kind: 'national',
      slug: '2',
      tab: 'overview',
      alias: false,
    });
    expect(parseTeamRequest('/en/team/unknown-country/men')).toMatchObject({
      kind: 'club',
      clubCountry: 'unknown-country',
    });
    expect(parseTeamRequest('/en/club/arsenal-42/nope')?.tab).toBeNull();
    expect(parseTeamRequest('/en/club/arsenal-42/squad/nope')?.tab).toBeNull();
    expect(parseTeamRequest('/en/equipe/old-directory/arsenal-42')?.tab).toBeNull();
    expect(parseTeamRequest('/en/club/%2Farsenal-42')?.tab).toBeNull();
    expect(parseTeamRequest('/en/club/%E0%A4%A')?.tab).toBeNull();
    expect(parseTeamRequest('/en/joueur/some-player-42')).toBeNull();
  });

  it('strips a trailing slash from profile documents while leaving directories alone', () => {
    expect(teamDocumentPathWithoutTrailingSlash('/fr/teams/england/arsenal-42/effectif/')).toBe(
      '/fr/teams/england/arsenal-42/effectif',
    );
    expect(teamDocumentPathWithoutTrailingSlash('/fr/team/england/arsenal-42/squad')).toBeNull();
    expect(teamDocumentPathWithoutTrailingSlash('/en/teams/')).toBeNull();
  });

  it('maps the earlier #hash links of every locale', () => {
    expect(legacyHashTab('#squad')).toBe('squad');
    expect(legacyHashTab('#effectif')).toBe('squad');
    expect(legacyHashTab(`#${encodeURIComponent('التشكيلة')}`)).toBe('squad');
    expect(legacyHashTab('#classement')).toBe('table');
    expect(legacyHashTab('#nope')).toBeNull();
  });

  it('gives the middleware existence check the team of a tab URL', () => {
    expect(parseEntityPath('/en/club/arsenal-42/squad')).toEqual({
      locale: 'en',
      kind: 'team',
      slug: 'arsenal-42',
    });
    expect(
      parseEntityPath('/ar/national-team/morocco-31/' + encodeURIComponent('المباريات')),
    ).toEqual({
      locale: 'ar',
      kind: 'team',
      slug: 'morocco-31',
    });
    expect(parseEntityPath('/en/equipe/arsenal-42')).toEqual({
      locale: 'en',
      kind: 'team',
      slug: 'arsenal-42',
    });
  });
});
