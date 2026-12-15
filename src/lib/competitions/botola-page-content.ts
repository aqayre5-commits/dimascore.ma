import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import type { Locale } from '@/lib/i18n/config';
import type { CompetitionTab } from '@/lib/seo/competition-tab-redirects';

const content = {
  ar: {
    identity: 'البطولة الاحترافية هي القسم الأول من الدوري المغربي لكرة القدم.',
    programme: 'برنامج الموسم',
    roundPage: 'صفحة الجولة',
    promotionPlayoffs: 'مباريات السد',
    roundDatesPending: 'المواعيد قيد التأكيد',
    fixtures: (season: string) => `مباريات ونتائج البطولة الاحترافية ${season}`,
    fixturesHeading: 'المباريات حسب التاريخ',
    matchweekHeading: 'مباريات الجولة ونتائجها',
    matchweekDescription: null,
    standings: (season: string) => `ترتيب البطولة الاحترافية ${season}`,
    stats: (season: string) => `هدافو البطولة الاحترافية وإحصائيات اللاعبين ${season}`,
    statsTitle: (season: string) => `هدافو البطولة الاحترافية ${season} وإحصائيات اللاعبين`,
    statsDescription: (season: string) =>
      `تابع ترتيب هدافي البطولة الاحترافية ${season} واللاعبين الأكثر صناعةً للأهداف، مع إحصائياتهم وروابط ملفاتهم.`,
    standingsDescription: (season: string) =>
      `تابع ترتيب البطولة الاحترافية ${season} مع نقاط الفرق والمباريات الملعوبة والانتصارات والتعادلات والهزائم وفارق الأهداف.`,
    teams: 'فرق البطولة الاحترافية',
  },
  en: {
    identity: 'Botola Pro is the top division of Moroccan football.',
    programme: 'Season calendar',
    roundPage: 'Matchday page',
    promotionPlayoffs: 'Promotion and relegation play-offs',
    roundDatesPending: 'Dates to be confirmed',
    fixtures: (season: string) => `Botola Pro fixtures and results ${season}`,
    fixturesHeading: 'Matches by date',
    matchweekHeading: 'Fixtures and results',
    matchweekDescription: (season: string, round: number) =>
      `See the fixtures and results for Botola Pro Matchweek ${round} in ${season}, with links to each match.`,
    standings: (season: string) => `Botola Pro standings ${season}`,
    stats: (season: string) => `Botola Pro ${season} top scorers and player statistics`,
    statsTitle: (season: string) => `Botola Pro ${season} top scorers and player stats`,
    statsDescription: (season: string) =>
      `See the Botola Pro ${season} top scorers and assist leaders, with player statistics and links to their profiles.`,
    standingsDescription: (season: string) =>
      `See the Botola Pro ${season} standings, including points, matches played, wins, draws, losses and goal difference.`,
    teams: 'Botola Pro teams',
  },
  fr: {
    identity: 'La Botola Pro est la première division du championnat marocain de football.',
    programme: 'Calendrier de la saison',
    roundPage: 'Page de la journée',
    promotionPlayoffs: 'Barrages d’accession et de maintien',
    roundDatesPending: 'Dates à confirmer',
    fixtures: (season: string) => `Matchs et résultats de la Botola Pro ${season}`,
    fixturesHeading: 'Matchs par date',
    matchweekHeading: 'Matchs et résultats',
    matchweekDescription: (season: string, round: number) =>
      `Retrouvez les matchs et les résultats de la ${round === 1 ? '1re' : `${round}e`} journée de Botola Pro ${season}, avec un lien vers chaque fiche de match.`,
    standings: (season: string) => `Classement de la Botola Pro ${season}`,
    stats: (season: string) => `Buteurs et statistiques de la Botola Pro ${season}`,
    statsTitle: (season: string) => `Botola Pro ${season} : buteurs et statistiques`,
    statsDescription: (season: string) =>
      `Retrouvez les meilleurs buteurs et passeurs de la Botola Pro ${season}, ainsi que les statistiques et les profils des joueurs.`,
    standingsDescription: null,
    teams: 'Équipes de la Botola Pro',
  },
} as const;

export function botolaPageContent(locale: Locale) {
  return content[locale];
}

export function botolaSectionContent(locale: Locale, section: CompetitionTab, season: string) {
  const labels = botolaPageContent(locale);

  return {
    heading: labels[section](season),
    title: section === 'stats' ? labels.statsTitle(season) : null,
    description:
      section === 'stats'
        ? labels.statsDescription(season)
        : section === 'standings'
          ? labels.standingsDescription?.(season)
          : undefined,
  };
}

export function botolaRoundStageLabel(
  competitionId: number,
  seasonYear: number,
  roundNumber: number,
  locale: Locale,
) {
  // The 2025/26 promotion and retention playoffs are stored under round 37.
  if (competitionId !== LEAGUE_IDS.BOTOLA_PRO_1 || seasonYear !== 2025 || roundNumber !== 37) {
    return undefined;
  }
  return botolaPageContent(locale).promotionPlayoffs;
}
