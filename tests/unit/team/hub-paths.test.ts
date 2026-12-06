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
    expect(hubPath('en', 'national', 'morocco-31', 'matches')).toBe(
      '/en/national-team/morocco-31/matches',
    );
    expect(hubPath('fr', 'national', 'maroc-31', 'stats')).toBe(
      '/fr/national-team/maroc-31/player-stats',
    );
    expect(hubPath('fr', 'club', 'arsenal-42')).toBe('/fr/teams/arsenal-42');
    expect(hubPath('ar', 'club', 'arsenal-42', 'squad')).toBe('/ar/teams/arsenal-42/squad');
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
      alias: false,
    });
    expect(parseTeamRequest('/ar/national-team/morocco-31/المباريات')).toMatchObject({
      locale: 'ar',
      kind: 'national',
      slug: 'morocco-31',
      tab: 'matches',
      alias: true,
    });
    expect(parseTeamRequest(hubPath('ar', 'national', 'morocco-31', 'squad'))).toMatchObject({
      locale: 'ar',
      kind: 'national',
      slug: 'morocco-31',
      tab: 'squad',
      alias: false,
    });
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
