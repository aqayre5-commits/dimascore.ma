import { and, asc, eq, gt, inArray, ne, sql } from 'drizzle-orm';
import { cacheLife } from 'next/cache';
import { db } from '@/lib/db/client';
import { fixtures } from '@/lib/db/schema';
import { LIVE_CODES_ARRAY, SCORED_STATUSES_ARRAY } from '@/lib/match-status';
import { CHAMPIONS_LEAGUE_ID } from './champions-league-link-urls';

function datedFixtures(year: number) {
  return and(
    eq(fixtures.competitionId, CHAMPIONS_LEAGUE_ID),
    eq(fixtures.seasonYear, year),
    sql`isfinite(${fixtures.kickoffAt})`,
    ne(fixtures.round, ''),
    gt(fixtures.homeTeamId, 0),
    gt(fixtures.awayTeamId, 0),
    ne(fixtures.homeTeamId, fixtures.awayTeamId),
    inArray(fixtures.statusCode, ['NS', ...LIVE_CODES_ARRAY, ...SCORED_STATUSES_ARRAY]),
  );
}

const calendarAvailability = new Map<number, { available: boolean; expires: number }>();

export async function hasChampionsLeagueCalendarData(year: number): Promise<boolean> {
  const saved = calendarAvailability.get(year);
  if (saved && saved.expires > Date.now()) return saved.available;
  const rows = await db.select({ id: fixtures.id }).from(fixtures).where(datedFixtures(year)).limit(1);
  const available = rows.length > 0;
  calendarAvailability.set(year, { available, expires: Date.now() + 60_000 });
  return available;
}

export async function getChampionsLeagueCalendarDates(year: number) {
  'use cache';
  cacheLife('minutes');
  return db
    .select({
      round: fixtures.round,
      roundNumber: fixtures.roundNumber,
      kickoffAt: fixtures.kickoffAt,
    })
    .from(fixtures)
    .where(datedFixtures(year))
    .orderBy(asc(fixtures.kickoffAt), asc(fixtures.id));
}
