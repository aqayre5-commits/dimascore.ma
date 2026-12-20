import type { Locale } from '@/lib/i18n/config';

export const CUP_TAB_HASHES: Record<
  Locale,
  { overview: string; fixtures: string; stages: string; stats: string; teams: string }
> = {
  fr: {
    overview: 'apercu',
    fixtures: 'matchs',
    stages: 'phases',
    stats: 'statistiques',
    teams: 'equipes',
  },
  en: {
    overview: 'overview',
    fixtures: 'fixtures',
    stages: 'stages',
    stats: 'stats',
    teams: 'teams',
  },
  ar: {
    overview: 'نظرة-عامة',
    fixtures: 'المباريات',
    stages: 'الأدوار',
    stats: 'الإحصائيات',
    teams: 'الفرق',
  },
};
