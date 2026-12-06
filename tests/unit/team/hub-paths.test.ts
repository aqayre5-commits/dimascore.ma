import { describe, expect, it } from 'vitest';
import {
  hubPath,
  legacyHashTab,
  parseHubPath,
  parseTeamRequest,
  tabOfSegment,
  requestedTeamSlug,
  teamHubRenderPath,
  TAB_SEGMENTS,
} from '@/lib/team/hub-paths';
import { parseEntityPath } from '@/lib/seo/entity-http';

describe('team hub paths', () => {
  it('builds shared Latin club and national-team paths', () => {
    expect(hubPath('en', 'club', 'arsenal-42', 'squad')).toBe('/en/teams/arsenal-42/squad');
    expect(hubPath('fr', 'national', 'france-2', 'stats')).toBe(
      '/fr/national-team/france-2/player-stats',
    );
    expect(hubPath('fr', 'club', 'arsenal-42')).toBe('/fr/teams/arsenal-42');
    expect(hubPath('ar', 'club', 'arsenal-42', 'squad')).toBe('/ar/teams/arsenal-42/squad');
  });

  it.each([
    ['men', 'morocco-31', '31'],
    ['women', 'morocco-w-14461', '14461'],
    ['men-u23', 'morocco-u23-10179', '10179'],
  ])('publishes the Morocco %s team and its tabs using its stable team ID', (squad, slug, id) => {
    for (const locale of ['ar', 'fr', 'en'] as const)
      for (const tab of ['overview', 'matches', 'squad', 'stats'] as const) {
        const tabPath = tab === 'overview' ? '' : `/${TAB_SEGMENTS.en[tab]}`;
        const path = `/${locale}/team/morocco/${squad}${tabPath}`;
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

  it('keeps the requested Wydad URL tied to the correct club ID', () => {
    expect(hubPath('ar', 'club', 'wydad-ac-968')).toBe('/ar/teams/wydad-ac');
    expect(hubPath('fr', 'club', 'another-wydad-795')).toBe('/fr/teams/another-wydad-795');
    expect(requestedTeamSlug('wydad-ac')).toBe('968');
    expect(teamHubRenderPath('ar', 'club', 'wydad-ac-968', 'squad')).toBe(
      '/ar/club/wydad-ac-968/squad',
    );
  });

  it('parses every path it builds, in every locale', () => {
    for (const locale of ['en', 'fr', 'ar'] as const)
      for (const kind of ['club', 'national'] as const)
        for (const tab of ['overview', ...Object.keys(TAB_SEGMENTS.en)] as const) {
          const p = hubPath(locale, kind, 'x-1', tab as never);
          expect(parseHubPath(p)).toEqual({ locale, kind, slug: 'x-1', tab });
          expect(parseHubPath(encodeURI(decodeURIComponent(p)))).toEqual({
            locale,
            kind,
            slug: 'x-1',
            tab,
          });
        }
  });

  it('understands old path-tokens when building alternate links', () => {
    expect(parseHubPath('/en/selection/x-1')?.kind).toBe('national');
    expect(tabOfSegment('en', 'effectif')).toBeNull();
    expect(parseHubPath('/en/club/x-1/effectif')?.tab).toBe('squad');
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
    expect(parseTeamRequest('/en/team/morocco/men-u20')?.tab).toBeNull();
    expect(parseTeamRequest('/en/team/morocco/men/matches/extra')?.tab).toBeNull();
    expect(parseTeamRequest('/en/team/france/men')).toBeNull();
    expect(parseTeamRequest('/en/club/arsenal-42/nope')?.tab).toBeNull();
    expect(parseTeamRequest('/en/club/arsenal-42/squad/nope')?.tab).toBeNull();
    expect(parseTeamRequest('/en/equipe/old-directory/arsenal-42')?.tab).toBeNull();
    expect(parseTeamRequest('/en/club/%2Farsenal-42')?.tab).toBeNull();
    expect(parseTeamRequest('/en/club/%E0%A4%A')?.tab).toBeNull();
    expect(parseTeamRequest('/en/joueur/some-player-42')).toBeNull();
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
