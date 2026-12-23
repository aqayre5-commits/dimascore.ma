import { findEntryByCompetitionId } from '@/lib/constants/competitions-mega-menu';
import type { Locale } from '@/lib/i18n/config';
import { competitionEditionPath } from './competition-canonical';

export const CHAMPIONS_LEAGUE_ID = 2;

const entry = findEntryByCompetitionId(CHAMPIONS_LEAGUE_ID);
if (!entry) throw new Error('Missing Champions League competition route');

export const championsLeagueEntry = entry;

export function championsLeagueLinkPath(
  locale: Locale,
  year: number | null,
  currentYear: number | null,
  section: 'calendar' | 'fixtures' | 'stats',
): string {
  return competitionEditionPath(
    championsLeagueEntry,
    locale,
    year,
    section === 'calendar' ? null : currentYear,
    `/${section}`,
  );
}
