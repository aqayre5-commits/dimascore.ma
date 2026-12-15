import type { Locale } from '@/lib/i18n/config';

export interface CompetitionTabHashes {
  overview: string;
  standings: string;
  fixtures: string;
  stats: string;
  teams: string;
}

export const LEAGUE_TAB_HASHES: Record<Locale, CompetitionTabHashes> = {
  fr: {
    overview: 'apercu',
    standings: 'classement',
    fixtures: 'matchs',
    stats: 'statistiques',
    teams: 'equipes',
  },
  en: {
    overview: 'overview',
    standings: 'standings',
    fixtures: 'fixtures',
    stats: 'stats',
    teams: 'teams',
  },
  ar: {
    overview: 'نظرة-عامة',
    standings: 'الترتيب',
    fixtures: 'المباريات',
    stats: 'الإحصائيات',
    teams: 'الفرق',
  },
};

export function leagueTrackerHref(trackerPath: string, year: number | null) {
  return `${trackerPath}${year == null ? '' : `?season=${year}`}`;
}
