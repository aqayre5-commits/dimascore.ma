import { and, asc, eq } from 'drizzle-orm';
import { cacheLife } from 'next/cache';
import { resolveCompetitionLogo } from '@/lib/constants/competition-logos';
import { db } from '@/lib/db/client';
import { getHomeWindowFixtures } from '@/lib/db/queries/home-page';
import { hydrateFixtures } from '@/lib/db/queries-hydrate';
import { competitions, fixtures } from '@/lib/db/schema';
import { isHomeDateKey } from '@/lib/home/date-routes';
import { isHomeDisplayableFixture } from '@/lib/home/displayable';
import { shiftDayKey, type HomeCompetition, type HomeFixture } from '@/lib/home/model';
import { toSiteDateKey } from '@/lib/utils/date';
import type { VerifiedBroadcast } from './broadcasts';
import { loadScheduleBroadcasts } from './provider-listings';

interface ScheduleOptions {
  date: string;
  timeZone: string;
  competition?: number;
  season?: number;
  matchweek?: number;
  bzzoiroOnly?: boolean;
}

interface ScheduleFixtures {
  fixtures: HomeFixture[];
  competitions: HomeCompetition[];
}

interface TvSchedule extends ScheduleFixtures {
  weekDates?: string[];
  broadcasts: readonly VerifiedBroadcast[];
}

const MAX_WEEK_FIXTURES = 512;
const HOUR_MS = 3_600_000;
const emptySchedule: TvSchedule = { fixtures: [], competitions: [], broadcasts: [] };

function dayStart(date: string, timeZone: string): Date {
  const utcMidnight = Date.parse(`${date}T00:00:00Z`);
  // Find the calendar transition around UTC midnight independently for each date.
  // A local day can be shorter or longer than 24 hours.
  let before = utcMidnight - 36 * HOUR_MS;
  let after = utcMidnight + 36 * HOUR_MS;
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    if (toSiteDateKey(new Date(middle), timeZone) < date) before = middle;
    else after = middle;
  }
  return new Date(after);
}

/** Half-open UTC bounds for the selected calendar day in the display timezone. */
export function getScheduleDayBounds(date: string, timeZone: string): { from: Date; to: Date } {
  return { from: dayStart(date, timeZone), to: dayStart(shiftDayKey(date, 1), timeZone) };
}

async function getCachedDayFixtures(from: string, to: string): Promise<ScheduleFixtures> {
  'use cache';
  cacheLife('minutes');
  return getHomeWindowFixtures(db, new Date(from), new Date(to));
}

async function getCachedMatchweekFixtures(
  competitionId: number,
  seasonYear: number,
  matchweek: number,
): Promise<ScheduleFixtures> {
  'use cache';
  cacheLife('minutes');
  const [rows, [competition]] = await Promise.all([
    db
      .select()
      .from(fixtures)
      .where(
        and(
          eq(fixtures.competitionId, competitionId),
          eq(fixtures.seasonYear, seasonYear),
          eq(fixtures.roundNumber, matchweek),
        ),
      )
      .orderBy(asc(fixtures.kickoffAt), asc(fixtures.id))
      .limit(MAX_WEEK_FIXTURES + 1),
    db
      .select({
        id: competitions.id,
        slug: competitions.slug,
        name: competitions.name,
        type: competitions.type,
        countryCode: competitions.countryCode,
        logoUrl: competitions.logoUrl,
        displayPriority: competitions.displayPriority,
      })
      .from(competitions)
      .where(eq(competitions.id, competitionId)),
  ]);
  if (!competition || rows.length > MAX_WEEK_FIXTURES) return { fixtures: [], competitions: [] };

  const hydrated = await hydrateFixtures(db, rows);
  const scheduled = hydrated.flatMap((fixture, i) =>
    isHomeDisplayableFixture(fixture)
      ? [
          {
            ...fixture,
            competitionId,
            seasonYear,
            minute: rows[i].minute,
            updatedAt: rows[i].updatedAt,
          },
        ]
      : [],
  );

  return {
    fixtures: scheduled,
    competitions: [
      {
        ...competition,
        name: competition.name as Record<string, string>,
        logoUrl: resolveCompetitionLogo(competition.id, competition.logoUrl),
        displayPriority: competition.displayPriority ?? 100,
      },
    ],
  };
}

function isPositiveInteger(
  value: number | undefined,
  max = Number.MAX_SAFE_INTEGER,
): value is number {
  return value !== undefined && Number.isSafeInteger(value) && value > 0 && value <= max;
}

export async function loadTvSchedule({
  date,
  timeZone,
  competition,
  season,
  matchweek,
  bzzoiroOnly,
}: ScheduleOptions): Promise<TvSchedule> {
  if (
    !isHomeDateKey(date) ||
    !isHomeDateKey(shiftDayKey(date, 1)) ||
    (competition !== undefined && !isPositiveInteger(competition))
  ) {
    return emptySchedule;
  }

  try {
    timeZone = new Intl.DateTimeFormat('en', { timeZone }).resolvedOptions().timeZone;
  } catch {
    return emptySchedule;
  }

  if (season !== undefined || matchweek !== undefined) {
    if (
      !isPositiveInteger(competition) ||
      !isPositiveInteger(season, 9999) ||
      !isPositiveInteger(matchweek, 2_147_483_647)
    ) {
      return emptySchedule;
    }

    const schedule = await getCachedMatchweekFixtures(competition, season, matchweek);
    const weekDates = [
      ...new Set(schedule.fixtures.map((f) => toSiteDateKey(f.kickoffAt, timeZone))),
    ].sort();
    return {
      ...schedule,
      weekDates,
      broadcasts: await loadScheduleBroadcasts(schedule.fixtures, { bzzoiroOnly }),
    };
  }

  const { from, to } = getScheduleDayBounds(date, timeZone);
  const schedule = await getCachedDayFixtures(from.toISOString(), to.toISOString());
  const selected =
    competition === undefined
      ? schedule.fixtures
      : schedule.fixtures.filter((fixture) => fixture.competitionId === competition);
  return {
    ...schedule,
    fixtures: selected,
    broadcasts: await loadScheduleBroadcasts(selected, { bzzoiroOnly }),
  };
}
