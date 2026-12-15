export const MATCHWEEK_QUERY_PARAM = 'matchweek';

export type MatchweekQuery = { matchweek?: string | string[] };

export function parseMatchweekQueryValue(value: MatchweekQuery['matchweek']): number | undefined {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return undefined;
  const matchweek = Number(value);
  return Number.isSafeInteger(matchweek) ? matchweek : undefined;
}
