import { competitionHeading } from '@/lib/competitions/display-name';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import type { Locale } from '@/lib/i18n/config';

export type ChampionsLeagueSection = 'fixtures' | 'stats';

export function isChampionsLeagueSection(
  competitionId: number,
  section: string,
): section is ChampionsLeagueSection {
  return (
    competitionId === LEAGUE_IDS.CHAMPIONS_LEAGUE && (section === 'fixtures' || section === 'stats')
  );
}

export function championsLeagueSectionCopy({
  competition,
  seasonLabel,
  locale,
  section,
  hasLeaguePhase,
}: {
  competition: string;
  seasonLabel: string;
  locale: Locale;
  section: ChampionsLeagueSection;
  hasLeaguePhase: boolean;
}) {
  const name =
    locale === 'fr'
      ? competition.replace(/^Ligue des champions\b/i, 'Ligue des champions')
      : competition;
  const edition = competitionHeading(name, seasonLabel);
  if (section === 'fixtures') {
    return {
      en: {
        title: `${edition}: fixtures and results`,
        heading: 'Matches by round',
        description: hasLeaguePhase
          ? `See ${edition} fixtures, kick-off times and scores for the league phase and knockout rounds.`
          : `See ${edition} fixtures and results by round, with match dates, kick-off times and scores.`,
      },
      fr: {
        title: `${edition} : calendrier et résultats`,
        heading: 'Matchs par tour',
        description: hasLeaguePhase
          ? `Retrouvez le calendrier, les horaires et les scores de la ${edition}, de la phase de ligue aux tours à élimination directe.`
          : `Consultez les dates, les horaires et les résultats des matchs de la ${edition}, tour par tour.`,
      },
      ar: {
        title: `مباريات ونتائج ${edition}`,
        heading: 'المباريات حسب الجولة',
        description: hasLeaguePhase
          ? `تابع جدول مباريات ${edition} ومواعيد انطلاقها ونتائجها في مرحلة الدوري والأدوار الإقصائية.`
          : `تصفّح جدول مباريات ${edition} حسب الجولة، مع مواعيد انطلاق المباريات ونتائجها.`,
      },
    }[locale];
  }

  return {
    en: {
      title: `${edition}: player stats`,
      description: `Explore ${edition} player rankings for goals, assists and goalkeeper clean sheets where recorded.`,
    },
    fr: {
      title: `${edition} : statistiques des joueurs`,
      description: `Consultez les classements des buteurs, des passeurs et, selon les données disponibles, des gardiens sans but encaissé en ${edition}.`,
    },
    ar: {
      title: `إحصائيات لاعبي ${edition}`,
      description: `اطّلع على ترتيب الهدافين وصانعي الأهداف في ${edition}، وإحصائيات الشباك النظيفة للحراس عند توفرها.`,
    },
  }[locale];
}
