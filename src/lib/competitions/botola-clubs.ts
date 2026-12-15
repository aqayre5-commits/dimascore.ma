import { cacheLife } from 'next/cache';
import { db } from '@/lib/db/client';
import { getCompetitionTeams } from '@/lib/db/queries/league';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { resolveCompetitionSeason } from './league-season-query';

/** Clubs with fixtures or standings in the current published Botola Pro edition. */
export async function getCurrentBotolaClubIds(): Promise<number[]> {
  'use cache';
  cacheLife('season');
  const competitionId = LEAGUE_IDS.BOTOLA_PRO_1;
  const { currentSeasonYear } = await resolveCompetitionSeason(competitionId);
  if (currentSeasonYear == null) return [];
  return (await getCompetitionTeams(db, competitionId, currentSeasonYear)).map(({ id }) => id);
}
