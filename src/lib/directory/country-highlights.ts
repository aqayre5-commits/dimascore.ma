import { isScoredResult, LIVE_CODES_ARRAY, presentMatchStatus } from '@/lib/match-status';
import type { CountryDirectoryFixture } from './country';

const liveCodes = new Set<string>(LIVE_CODES_ARRAY);

type HighlightCandidate = Pick<
  CountryDirectoryFixture,
  'kickoffAt' | 'statusCode' | 'homeScore' | 'awayScore'
>;

export function countryResult(fixture: HighlightCandidate): boolean {
  return isScoredResult(
    presentMatchStatus(fixture.statusCode, {
      home: fixture.homeScore,
      away: fixture.awayScore,
    }),
  );
}

export function countryHighlights(fixtures: CountryDirectoryFixture[], now: number) {
  // The server sends a shortlist for the overview. Preserve coverage for recent results
  // when a live fixture finishes and avoid promoting a stale scheduled kickoff.
  const byKickoff = [...fixtures].sort(
    (left, right) => Number(left.kickoffAt) - Number(right.kickoffAt) || left.id - right.id,
  );
  const results = byKickoff.filter(countryResult).reverse();
  const live = byKickoff.find(
    (fixture) => liveCodes.has(fixture.statusCode) && !fixture.awaitingUpdate,
  );
  const upcoming = byKickoff.find(
    (fixture) => fixture.statusCode === 'NS' && Number(fixture.kickoffAt) >= now,
  );
  const featured = live ?? upcoming ?? results[0] ?? null;

  return {
    featured,
    kind: live ? 'liveMatch' : upcoming ? 'nextMatch' : 'latestMatch',
    recent: results.slice(0, 3),
  } as const;
}

export function countryHighlightCandidates<T extends HighlightCandidate>(
  fixtures: T[],
  now: number,
) {
  const byKickoff = [...fixtures].sort((a, b) => Number(a.kickoffAt) - Number(b.kickoffAt));
  return [
    ...byKickoff.filter((fixture) => liveCodes.has(fixture.statusCode)),
    ...byKickoff
      .filter((fixture) => fixture.statusCode === 'NS' && Number(fixture.kickoffAt) >= now)
      .slice(0, 2),
    ...byKickoff.filter(countryResult).slice(-3),
  ];
}
