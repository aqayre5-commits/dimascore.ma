/** Dedicated league views and historical in-page tab aliases. */
export const COMPETITION_TAB_WORDS = ['fixtures', 'standings', 'stats'] as const;

/** A real season segment is a four-digit year; anything else under `[season]` is not a page. */
export function isSeasonSegment(segment: string): boolean {
  return /^\d{4}$/.test(segment);
}

export type CompetitionTab = (typeof COMPETITION_TAB_WORDS)[number];

export function parseLeagueSection(suffix: string) {
  const match = /^\/(?:([1-9]\d{3})\/)?(fixtures|standings|stats)$/.exec(suffix);
  return match
    ? { year: match[1] ? Number(match[1]) : null, tab: match[2] as CompetitionTab }
    : null;
}
