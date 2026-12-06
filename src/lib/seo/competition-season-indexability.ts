import { sql } from 'drizzle-orm';
import { cacheLife } from 'next/cache';
import { db } from '@/lib/db/client';

import { RECENT_COMPETITION_EDITION_LIMIT } from '@/lib/competitions/league-season';

/**
 * Three most recent editions that have begun and have fixture data. The provider's
 * edition key orders the editions, including tournaments with gaps between years.
 */
export const indexableCompetitionEditions = sql`
  SELECT competition_id, year
  FROM (
    SELECT season.competition_id, season.year,
      row_number() OVER (PARTITION BY season.competition_id ORDER BY season.year DESC) AS edition_rank
    FROM seasons season
    WHERE EXISTS (
      SELECT 1 FROM fixtures edition_fixture
      WHERE edition_fixture.competition_id = season.competition_id
        AND edition_fixture.season_year = season.year
        AND (
          season.start_date <= (NOW() AT TIME ZONE 'Africa/Casablanca')::date
          OR (
            season.start_date IS NULL
            AND edition_fixture.kickoff_at <= NOW()
            AND edition_fixture.status_code NOT IN ('TBD', 'NS', 'PST', 'CANC')
          )
        )
    )
  ) editions
  WHERE edition_rank <= ${RECENT_COMPETITION_EDITION_LIMIT}
`;

export async function isCompetitionEditionIndexable(
  competitionId: number,
  seasonYear: number,
): Promise<boolean> {
  'use cache';
  cacheLife('season');
  const result = await db.execute(sql`
    SELECT 1 FROM (${indexableCompetitionEditions}) editions
    WHERE competition_id = ${competitionId} AND year = ${seasonYear}
  `);
  return result.rows.length > 0;
}
