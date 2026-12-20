import { and, gt, inArray, ne, sql } from 'drizzle-orm';
import type { FixtureWithTeams } from '@/lib/db/queries';
import { fixtures } from '@/lib/db/schema';
import { LIVE_CODES_ARRAY, SCORED_STATUSES_ARRAY } from '@/lib/match-status';

const CALENDAR_STATUSES: readonly string[] = ['NS', ...LIVE_CODES_ARRAY, ...SCORED_STATUSES_ARRAY];

/** A dated, identified matchup that can be shown on the calendar. */
export const calendarFixtureCondition = and(
  sql`isfinite(${fixtures.kickoffAt})`,
  gt(fixtures.homeTeamId, 0),
  gt(fixtures.awayTeamId, 0),
  ne(fixtures.homeTeamId, fixtures.awayTeamId),
  inArray(fixtures.statusCode, CALENDAR_STATUSES),
)!;

export function hasCalendarFixtures(fixtures: readonly FixtureWithTeams[]): boolean {
  return fixtures.some(
    (fixture) =>
      fixture.homeTeam != null &&
      fixture.awayTeam != null &&
      fixture.homeTeam.id > 0 &&
      fixture.awayTeam.id > 0 &&
      fixture.homeTeam.id !== fixture.awayTeam.id &&
      Number.isFinite(fixture.kickoffAt.getTime()) &&
      CALENDAR_STATUSES.includes(fixture.statusCode),
  );
}
