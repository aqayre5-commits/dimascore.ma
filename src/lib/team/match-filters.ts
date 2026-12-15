export type TeamMatchSearchParams = Record<string, string | string[] | undefined>;

export interface TeamMatchFilters {
  competition?: number;
  season?: number;
}

interface TeamMatchEdition {
  competitionId: number | null;
  seasonYear: number;
}

function positiveInteger(value: string | string[] | undefined): number | undefined {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return undefined;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : undefined;
}

function queryValue(params: TeamMatchSearchParams | URLSearchParams | undefined, key: string) {
  if (!(params instanceof URLSearchParams)) return params?.[key];
  const values = params.getAll(key);
  return values.length <= 1 ? values[0] : values;
}

/** Accept only a competition and edition represented in the club's fixture window. */
export function resolveTeamMatchFilters(
  matches: readonly TeamMatchEdition[],
  params: TeamMatchSearchParams | URLSearchParams | undefined,
): TeamMatchFilters {
  const competition = positiveInteger(queryValue(params, 'competition'));
  const rawSeason = queryValue(params, 'season');
  const season = positiveInteger(rawSeason);
  if (competition === undefined || (rawSeason !== undefined && season === undefined)) return {};

  const available = matches.some(
    (match) =>
      match.competitionId === competition && (season === undefined || match.seasonYear === season),
  );
  return available ? { competition, season } : {};
}

export function filterTeamMatches<T extends TeamMatchEdition>(
  fixtures: T[],
  filters: TeamMatchFilters,
): T[] {
  if (filters.competition === undefined) return fixtures;
  return fixtures.filter(
    (match) =>
      match.competitionId === filters.competition &&
      (filters.season === undefined || match.seasonYear === filters.season),
  );
}

export function teamMatchFilterHref(matchesPath: string, filters: TeamMatchFilters): string {
  if (filters.competition === undefined) return matchesPath;
  const query = new URLSearchParams({ competition: String(filters.competition) });
  if (filters.season !== undefined) query.set('season', String(filters.season));
  return `${matchesPath}?${query}`;
}
