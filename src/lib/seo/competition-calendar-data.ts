import { and, asc, eq } from 'drizzle-orm';
import { cacheLife } from 'next/cache';
import { db } from '@/lib/db/client';
import { getTeamsMap } from '@/lib/db/queries-hydrate';
import { fixtures } from '@/lib/db/schema';
import { calendarFixtureCondition } from './competition-calendar-policy';

const AVAILABILITY_TTL_MS = 60_000;
const availability = new Map<string, { at: number; exists: boolean }>();

function calendarEditionCondition(competitionId: number, year: number) {
  return and(
    eq(fixtures.competitionId, competitionId),
    eq(fixtures.seasonYear, year),
    calendarFixtureCondition,
  );
}

/** Lightweight check for the proxy, before it rewrites to the Calendar renderer. */
export async function hasCompetitionCalendarData(competitionId: number, year: number) {
  const key = `${competitionId}:${year}`;
  const cached = availability.get(key);
  if (cached && Date.now() - cached.at < AVAILABILITY_TTL_MS) return cached.exists;

  const rows = await db
    .select({ id: fixtures.id })
    .from(fixtures)
    .where(calendarEditionCondition(competitionId, year))
    .limit(1);
  const exists = rows.length > 0;
  availability.set(key, { at: Date.now(), exists });
  return exists;
}

export async function getCompetitionCalendarFixtures(competitionId: number, year: number) {
  'use cache';
  cacheLife('minutes');
  return db
    .select({
      id: fixtures.id,
      round: fixtures.round,
      roundNumber: fixtures.roundNumber,
      kickoffAt: fixtures.kickoffAt,
      homeTeamId: fixtures.homeTeamId,
      awayTeamId: fixtures.awayTeamId,
    })
    .from(fixtures)
    .where(calendarEditionCondition(competitionId, year))
    .orderBy(asc(fixtures.kickoffAt), asc(fixtures.id));
}

export type CalendarFixture = Awaited<ReturnType<typeof getCompetitionCalendarFixtures>>[number];

export async function getCalendarTeams(teamIds: number[]) {
  'use cache';
  cacheLife('hours');
  return getTeamsMap(db, teamIds);
}
