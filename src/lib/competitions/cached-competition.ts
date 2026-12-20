import { cache } from 'react';
import { cacheLife } from 'next/cache';
import { db } from '@/lib/db/client';
import { getStandings } from '@/lib/db/queries';
import { getCompetitionById } from '@/lib/db/queries/league';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { cacheCompetitionData } from './cache-life';
import { getCompetitionFormat } from './formats';

async function loadCompetition(competitionId: number) {
  'use cache';
  // Name / type / logo of a competition: edited by hand, never live. `hours` still revalidates
  // hourly in the background, so an edit shows up without a blocking read for the visitor.
  cacheLife('hours');
  return getCompetitionById(db, competitionId);
}

/**
 * The competition row, shared by `generateMetadata` and the page body. Wrapped in React `cache`
 * so the metadata phase and the render (and any sibling component) share one lookup per request
 * instead of the metadata phase running its own uncached Neon query before the page can stream.
 */
export const getCachedCompetition = cache(loadCompetition);

/** Share the standings read between the cup page and its overview metadata. */
export async function getCachedCompetitionStandings(
  competitionId: number,
  seasonYear: number,
  finishedSeason: boolean,
) {
  'use cache';
  cacheCompetitionData(finishedSeason);
  return getStandings(db, competitionId, seasonYear);
}

export async function hasChampionsLeaguePhaseStandings(
  competitionId: number,
  seasonYear: number | null,
  currentSeasonYear: number | null,
): Promise<boolean> {
  if (
    competitionId !== LEAGUE_IDS.CHAMPIONS_LEAGUE ||
    seasonYear == null ||
    !getCompetitionFormat(competitionId, seasonYear)?.leaguePhase
  ) {
    return false;
  }
  const finishedSeason = currentSeasonYear != null && seasonYear < currentSeasonYear;
  return (
    (await getCachedCompetitionStandings(competitionId, seasonYear, finishedSeason)).length > 0
  );
}
