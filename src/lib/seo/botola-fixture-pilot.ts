import data from './botola-fixture-url-data.json';

export const BOTOLA_AR_MATCH_PREFIX = encodeURI('/ar/مباراة/');

// Retain the Latin slugs published by the matchweek 9–10 pilot.
const fixtures: Partial<Record<number, readonly [string, string]>> = {
  1651749: ['hassania-agadir', 'widad-temara'],
  1651750: ['cr-khemis-zemamra', 'wydad-ac'],
  1651751: ['moghreb-tetouan', 'uts-rabat'],
  1651752: ['fus-rabat', 'ittihad-tanger'],
  1651753: ['kawkab-marrakech', 'moghreb-tetouan'],
  1651754: ['widad-temara', 'fus-rabat'],
  1651755: ['amal-tiznit', 'cr-khemis-zemamra'],
  1651756: ['difaa-el-jadida', 'hassania-agadir'],
  1651757: ['codm-meknes', 'raja-casablanca'],
  1651758: ['ittihad-tanger', 'renaissance-berkane'],
  1651759: ['wydad-ac', 'maghreb-fes'],
  1651760: ['uts-rabat', 'far-rabat'],
};

// The migration snapshot covers existing Botola Pro fixtures by ID. Team names are
// stored once, keeping the data small for match links rendered in the browser.
const fixtureTeams = data.fixtures as Partial<Record<number, readonly number[]>>;
const teamSlugs = data.teams as Partial<Record<number, readonly string[]>>;

export function botolaFixtureTeamSlugs(id: number): readonly [string, string] | undefined {
  if (fixtures[id]) return fixtures[id];
  const pair = fixtureTeams[id];
  if (!pair) return;
  const [homeId, awayId] = pair;
  const home = teamSlugs[homeId];
  const away = teamSlugs[awayId];
  if (!home || !away) return;
  return [home[0], away[0]];
}

/** Convert the published Arabic family to the existing ID parser's match family. */
export function botolaFixtureRenderPath(pathname: string): string {
  const prefix = pathname.slice(0, BOTOLA_AR_MATCH_PREFIX.length);
  return prefix.toUpperCase() === BOTOLA_AR_MATCH_PREFIX.toUpperCase()
    ? '/ar/match/' + pathname.slice(BOTOLA_AR_MATCH_PREFIX.length)
    : pathname;
}
