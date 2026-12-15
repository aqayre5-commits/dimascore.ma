import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import type { Locale } from '@/lib/i18n/config';
import { leagueSectionDescription } from './hub-metadata';
import type { CompetitionTab } from './competition-tab-redirects';

const names: Partial<Record<number, Record<Locale, string>>> = {
  [LEAGUE_IDS.BOTOLA_2]: {
    ar: 'البطولة الاحترافية القسم الثاني',
    fr: 'Botola 2',
    en: 'Botola Pro 2',
  },
  [LEAGUE_IDS.ALGERIA_LIGUE_1]: {
    ar: 'الدوري الجزائري',
    fr: 'Ligue 1 algérienne',
    en: 'Algerian Ligue 1',
  },
  [LEAGUE_IDS.TUNISIA_LIGUE_1]: {
    ar: 'الرابطة التونسية المحترفة الأولى',
    fr: 'Ligue 1 tunisienne',
    en: 'Tunisian Ligue 1',
  },
};

export function regionalLeagueContent(
  competitionId: number,
  locale: Locale,
  seasonLabel: string,
  tab?: CompetitionTab,
  hasScorers = false,
) {
  const name = names[competitionId]?.[locale];
  if (!name) return null;
  const edition = seasonLabel ? `${name} ${seasonLabel}` : name;
  const standings = {
    ar: `ترتيب ${edition}`,
    fr:
      competitionId === LEAGUE_IDS.ALGERIA_LIGUE_1
        ? `Classement Ligue 1 Algérie ${seasonLabel}`.trim()
        : `Classement ${edition}`,
    en: `${edition} standings`,
  }[locale];
  const fixtures = {
    ar: `جدول مباريات ${edition}`,
    fr: `Calendrier et résultats · ${edition}`,
    en: `${edition} fixtures and results`,
  }[locale];
  const stats = {
    ar: hasScorers ? `هدافو ${edition}` : `إحصائيات ${edition}`,
    fr: hasScorers ? `Meilleurs buteurs · ${edition}` : `Statistiques · ${edition}`,
    en: hasScorers ? `${edition} top scorers` : `${edition} stats`,
  }[locale];
  if (tab) {
    const title = { fixtures, standings, stats }[tab];
    const localizedHeading = {
      ar:
        competitionId === LEAGUE_IDS.BOTOLA_2
          ? `ترتيب البطولة الاحترافية – القسم الثاني ${seasonLabel}`.trim()
          : title,
      fr: competitionId === LEAGUE_IDS.ALGERIA_LIGUE_1 ? `Classement de la ${edition}` : title,
      en: `${name} standings ${seasonLabel}`.trim(),
    }[locale];
    const heading = tab === 'standings' ? localizedHeading : title;
    const description =
      tab === 'stats' && hasScorers
        ? {
            ar: `ترتيب هدافي ${edition} حسب عدد الأهداف المسجلة لكل لاعب، مع أسماء الأندية وروابط ملفات اللاعبين.`,
            fr: `${edition} : classement des buteurs, buts inscrits, clubs et fiches des joueurs.`,
            en: `Top scorers in the ${edition} season, with goals, club names and player profiles.`,
          }[locale]
        : leagueSectionDescription({ competition: name, seasonLabel, locale, section: tab });
    return {
      title: tab === 'standings' && locale === 'en' ? heading : title,
      heading,
      description,
    };
  }

  const title = {
    ar: `${edition} · المباريات والنتائج والترتيب`,
    fr: `${edition} · Matchs, résultats et classement`,
    en: `${edition} fixtures, results and table`,
  }[locale];
  const description = {
    ar: `تابع ${edition}، مع مواعيد المباريات ونتائج الجولات وجدول ترتيب الأندية وروابط الفرق.`,
    fr: `Suivez ${edition} avec le calendrier par journée, les résultats des matchs, le classement et les fiches des clubs.`,
    en: `Follow ${edition} with matchweek fixtures, results, the league table and links to each club.`,
  }[locale];
  return { title, heading: edition, description };
}
