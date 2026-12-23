import { PREMIER_LEAGUE_ID } from '@/lib/competitions/premier-league-featured';
import { findEntryByCompetitionId } from '@/lib/constants/competitions-mega-menu';
import type { Locale } from '@/lib/i18n/config';
import { competitionEditionPath } from './competition-canonical';

const entry = findEntryByCompetitionId(PREMIER_LEAGUE_ID);
if (!entry) throw new Error('Missing Premier League competition route');

export const premierLeagueCalendarEntry = entry;

export function premierLeagueCalendarPath(locale: Locale, year: number): string {
  // A calendar keeps its season in the URL when a new edition begins.
  return competitionEditionPath(premierLeagueCalendarEntry, locale, year, null, '/calendar');
}
