/**
 * SEO title and description templates for competition, team and player pages,
 * keyed on locale. Copy mirrors the SEO blueprint (Section 01, "Hubs") and report §E.
 *
 * Keyword-first with localized descriptors. Routes add their document title suffix.
 */

import { competitionHeading } from '@/lib/competitions/display-name';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import type { Locale } from '@/lib/i18n/config';
import type { HubTab } from '@/lib/team/hub-paths';
import type { CompetitionTab } from './competition-tab-redirects';

export interface Meta {
  title: string;
  description: string;
}

type Builder<T> = (v: T) => Meta;
type ByLocale<T> = Record<string, Builder<T>>;

function pick<T>(map: ByLocale<T>, locale: string): Builder<T> {
  return map[locale] ?? map.fr;
}

// ── League landing ──

interface LeagueVars {
  competition: string;
  /** Full season range, e.g. "2025–2026". */
  seasonLabel: string;
}

export function buildLeagueMeta({
  competition,
  seasonLabel,
  locale,
  archived = false,
  hasStandings,
}: LeagueVars & { locale: Locale; archived?: boolean; hasStandings: boolean }): Meta {
  const edition = competitionHeading(competition, seasonLabel);
  const frenchEdition = competition === 'Premier League' ? `la ${edition}` : edition;
  if (archived) {
    return {
      en: {
        title: `${edition} season results${hasStandings ? ' and standings' : ''}`,
        description: `Browse ${edition} match results by matchweek${hasStandings ? ' and see the season standings' : ''}.`,
      },
      fr: {
        title: `${edition} : résultats de la saison${hasStandings ? ' et classement' : ''}`,
        description: `Retrouvez les résultats de la saison ${edition} journée par journée${hasStandings ? ', ainsi que le classement' : ''}.`,
      },
      ar: {
        title: `${edition} : نتائج الموسم${hasStandings ? ' والترتيب' : ''}`,
        description: `تصفّح نتائج مباريات موسم ${edition} جولة بجولة${hasStandings ? ' واطّلع على ترتيب الفرق' : ''}.`,
      },
    }[locale];
  }
  return {
    en: {
      title: `${edition}: ${hasStandings ? 'scores, fixtures and standings' : 'scores and fixtures'}`,
      description: `Follow ${edition} match scores, upcoming fixtures and kick-off times${hasStandings ? ', and see the league standings' : ''}.`,
    },
    fr: {
      title: `${edition} : ${hasStandings ? 'résultats, calendrier et classement' : 'résultats et calendrier'}`,
      description: `Suivez les résultats de ${frenchEdition}, les horaires des prochains matchs${hasStandings ? ' et le classement du championnat' : ''}.`,
    },
    ar: {
      title: `${edition}: النتائج والمباريات${hasStandings ? ' والترتيب' : ''}`,
      description: `تابع نتائج مباريات ${edition} ومواعيد انطلاق المباريات المقبلة${hasStandings ? ' وترتيب الفرق' : ''}.`,
    },
  }[locale];
}

export function leagueSectionDescription(
  input: LeagueVars & { locale: Locale; section: CompetitionTab },
): string {
  const edition = competitionHeading(input.competition, input.seasonLabel);
  const descriptions = {
    en: {
      fixtures: `${edition} fixtures and results by matchweek, with match dates, kick-off times and scores.`,
      standings: `${edition} standings, with each club's position, points, matches played and goal difference.`,
      stats: `Player rankings and season statistics for ${edition}.`,
    },
    fr: {
      fixtures: `Calendrier et résultats de ${edition} par journée, avec les dates, les horaires et les scores des matchs.`,
      standings: `Classement ${edition} avec le rang, les points, les matchs joués et la différence de buts de chaque club.`,
      stats: `Classements des joueurs et statistiques de la saison ${edition}.`,
    },
    ar: {
      fixtures: `جدول مباريات ونتائج ${edition} جولة بجولة، مع تواريخ المباريات ومواعيد انطلاقها ونتائجها.`,
      standings: `ترتيب ${edition}، مع مركز كل نادٍ ونقاطه وعدد المباريات التي لعبها وفارق الأهداف.`,
      stats: `ترتيب اللاعبين وإحصائيات الموسم في ${edition}.`,
    },
  };
  return descriptions[input.locale][input.section];
}

export function leagueSectionTitle(
  input: LeagueVars & { locale: Locale; section: CompetitionTab },
): string {
  const edition = competitionHeading(input.competition, input.seasonLabel);
  return {
    en: {
      fixtures: `${edition} fixtures and results`,
      standings: `${edition} standings`,
      stats: `${edition} player statistics`,
    },
    fr: {
      fixtures: `${edition} : calendrier et résultats`,
      standings: `Classement ${edition}`,
      stats: `${edition} : statistiques des joueurs`,
    },
    ar: {
      fixtures: `مباريات ونتائج ${edition}`,
      standings: `ترتيب ${edition}`,
      stats: `إحصائيات لاعبي ${edition}`,
    },
  }[input.locale][input.section];
}

export function buildTrackerMeta({
  competition,
  seasonLabel,
  locale,
}: LeagueVars & { locale: Locale }): Meta {
  const edition = competitionHeading(competition, seasonLabel);
  return {
    en: {
      title: `${edition} standings tracker`,
      description: `Track ${edition} standings by matchweek and compare how teams moved over the season.`,
    },
    fr: {
      title: `Évolution du classement ${edition}`,
      description: `Suivez l’évolution du classement ${edition} par journée et comparez les positions des équipes au fil de la saison.`,
    },
    ar: {
      title: `تطور ترتيب ${edition}`,
      description: `تابع تطور ترتيب ${edition} جولة بجولة وقارن مراكز الفرق على مدار الموسم.`,
    },
  }[locale];
}

export function buildTournamentMeta(
  edition: string,
  locale: Locale,
  options: { competitionId: number; hasLeaguePhaseStandings: boolean },
): Meta {
  const frenchChampionsLeague =
    locale === 'fr' && options.competitionId === LEAGUE_IDS.CHAMPIONS_LEAGUE
      ? edition.replace(/^Ligue des champions\b/i, 'Ligue des champions')
      : null;
  if (options.hasLeaguePhaseStandings) {
    const frenchEdition = frenchChampionsLeague ?? edition;
    return {
      en: {
        title: `${edition}: fixtures, results and league-phase standings`,
        description: `See ${edition} fixtures and results by matchday, kick-off times and the league-phase standings.`,
      },
      fr: {
        title: `${frenchEdition} : calendrier, résultats et classement de la phase de ligue`,
        description: `Retrouvez le calendrier et les résultats de la ${frenchEdition} par journée, les horaires des matchs et le classement de la phase de ligue.`,
      },
      ar: {
        title: `${edition}: المباريات والنتائج وترتيب مرحلة الدوري`,
        description: `تابع جدول مباريات ${edition} ونتائجها جولة بجولة، ومواعيد انطلاقها وترتيب مرحلة الدوري.`,
      },
    }[locale];
  }
  if (frenchChampionsLeague) {
    return {
      title: `${frenchChampionsLeague} : calendrier et résultats`,
      description: `Calendrier des matchs de la ${frenchChampionsLeague}, avec les dates, les horaires et les résultats de chaque tour.`,
    };
  }
  return {
    title: {
      en: `${edition}: fixtures and results`,
      fr: `${edition} : calendrier et résultats`,
      ar: `مباريات ونتائج ${edition}`,
    }[locale],
    description: tournamentDescription(edition, locale),
  };
}

export function tournamentDescription(edition: string, locale: Locale): string {
  return {
    fr: `Calendrier des matchs de ${edition}, avec les dates, les horaires et les résultats de chaque tour.`,
    en: `${edition} fixtures and results by round, with match dates, kick-off times and scores.`,
    ar: `جدول مباريات ونتائج ${edition} حسب الجولة، مع تواريخ المباريات ومواعيد انطلاقها.`,
  }[locale];
}

// ── Team ──

interface TeamVars {
  team: string;
}

export function buildCoveredTeamMeta({
  team,
  locale,
  tab,
  coverage,
}: TeamVars & {
  locale: Locale;
  tab: HubTab;
  coverage: Record<'matches' | 'squad' | 'stats' | 'standings' | 'transfers', boolean>;
}): Meta {
  const copy = {
    en: {
      overview: 'team profile',
      matches: 'fixtures and results',
      squad: 'squad',
      stats: 'team stats',
      standings: 'standings',
      transfers: 'transfers',
      description: (sections: string) => `Follow ${team} on DimaScore for its ${sections}.`,
      empty: `Football team profile for ${team} on DimaScore.`,
    },
    fr: {
      overview: 'fiche de l’équipe',
      matches: 'calendrier et résultats',
      squad: 'effectif',
      stats: 'statistiques',
      standings: 'classement',
      transfers: 'transferts',
      description: (sections: string) =>
        `Retrouvez ${team} sur DimaScore. Au programme, ${sections}.`,
      empty: `Consultez la fiche de l’équipe ${team} sur DimaScore.`,
    },
    ar: {
      overview: 'ملف الفريق',
      matches: 'المباريات والنتائج',
      squad: 'قائمة اللاعبين',
      stats: 'إحصائيات الفريق',
      standings: 'الترتيب',
      transfers: 'الانتقالات',
      description: (sections: string) => `تابع ${team} على ديماسكور واطّلع على ${sections}.`,
      empty: `اطّلع على ملف فريق ${team} على ديماسكور.`,
    },
  }[locale];
  const sections = (['matches', 'squad', 'standings', 'stats', 'transfers'] as const).filter(
    (key) => coverage[key],
  );
  const list = (keys: typeof sections) => {
    const labels = keys.flatMap((key) => {
      if (key !== 'matches' || keys.length === 1) return [copy[key]];
      if (locale === 'en') return ['fixtures', 'results'];
      if (locale === 'fr') return ['calendrier', 'résultats'];
      return [copy[key]];
    });
    return new Intl.ListFormat(locale).format(labels);
  };
  const focus = tab === 'overview' ? sections.slice(0, 2) : sections.filter((key) => key === tab);
  const titleContent = focus.length ? list(focus) : copy[tab];
  const descriptionContent = tab === 'overview' ? sections : focus;
  return {
    title: `${team}${locale === 'fr' ? ' : ' : ': '}${titleContent}`,
    description: descriptionContent.length
      ? copy.description(list(descriptionContent))
      : copy.empty,
  };
}

export function buildBotolaTeamMeta({
  team,
  locale,
  squad,
  standings,
}: TeamVars & { locale: Locale; squad: boolean; standings: boolean }): Meta {
  const frenchClub = team === 'Wydad AC' ? team : `club ${team}`;
  return {
    fr: {
      title: `${team} : ${squad ? 'matchs, résultats et effectif' : 'matchs et résultats'}`,
      description:
        `Suivez le calendrier${squad ? ', les derniers résultats et l’effectif' : ' et les derniers résultats'} du ${frenchClub}.` +
        (standings ? ' Consultez aussi sa position au classement de la Botola Pro.' : ''),
    },
    en: {
      title: `${team}: ${squad ? 'fixtures, results and squad' : 'fixtures and results'}`,
      description:
        `See ${team}’s ${squad ? 'fixtures, recent results and squad' : 'fixtures and recent results'}` +
        (standings ? ', plus the club’s position in the Botola Pro standings.' : '.'),
    },
    ar: {
      title: `${team}: المباريات والنتائج${squad ? ' وقائمة اللاعبين' : ''}`,
      description:
        `تابع مواعيد مباريات ${team} وآخر نتائجه` +
        (squad ? '، واطّلع على قائمة اللاعبين' : '') +
        (standings ? ' وترتيبه في البطولة الاحترافية' : '') +
        '.',
    },
  }[locale];
}

// ── Player ──

interface PlayerVars {
  player: string;
  club?: string;
}

const PLAYER: ByLocale<PlayerVars> = {
  fr: ({ player, club }) => ({
    title: `${player} : profil`,
    description: `${player}${club ? ` (${club})` : ''} — profil, statistiques par saison, derniers matchs et parcours en club.`,
  }),
  en: ({ player, club }) => ({
    title: `${player}: profile`,
    description: `${player}${club ? ` (${club})` : ''} player profile, season stats, recent matches and club career.`,
  }),
  ar: ({ player, club }) => ({
    title: `${player}: الملف`,
    description: `ملف ${player}${club ? ` (${club})` : ''}، إحصائيات كل موسم، آخر المباريات ومسيرته مع الأندية.`,
  }),
};

export function buildPlayerMeta(input: PlayerVars & { locale: string }): Meta {
  return pick(PLAYER, input.locale)(input);
}

export function buildCoveredPlayerMeta({
  player,
  club,
  locale,
  hasSeasonStats,
}: PlayerVars & { locale: Locale; hasSeasonStats: boolean }): Meta {
  const identity = `${player}${club ? ` (${club})` : ''}`;
  const copy = {
    en: {
      profile: `${identity} football player profile on DimaScore.`,
      stats: 'See the available player stats by season and competition.',
      title: `${player}: stats and career`,
    },
    fr: {
      profile: `Retrouvez la fiche de ${identity} sur DimaScore.`,
      stats: 'Consultez les statistiques disponibles par saison et par compétition.',
      title: `${player} : statistiques et parcours`,
    },
    ar: {
      profile: `اطّلع على ملف ${identity} على ديماسكور.`,
      stats: 'تعرّف على الإحصائيات المتاحة حسب الموسم والبطولة.',
      title: `${player}: الإحصائيات والمسيرة`,
    },
  }[locale];
  return {
    title: hasSeasonStats ? copy.title : buildPlayerMeta({ player, locale }).title,
    description: hasSeasonStats ? `${copy.profile} ${copy.stats}` : copy.profile,
  };
}

export function buildBotolaPlayerMeta({
  player,
  club,
  locale,
  hasSeasonStats,
}: {
  player: string;
  club: string;
  locale: Locale;
  hasSeasonStats: boolean;
}): Meta {
  const copy = {
    ar: {
      title: `${player}: الإحصائيات والمسيرة`,
      club: `${player} لاعب في ${club}.`,
      stats: 'اطّلع على إحصائياته المتاحة حسب الموسم والبطولة ومسيرته مع الأندية.',
    },
    fr: {
      title: `${player} : statistiques et parcours`,
      club: `${player} joue pour ${club}.`,
      stats:
        'Consultez ses statistiques disponibles par saison et par compétition, ainsi que son parcours en club.',
    },
    en: {
      title: `${player}: stats and career`,
      club: `${player} plays for ${club}.`,
      stats: 'View his available stats by season and competition and his club career.',
    },
  }[locale];
  return hasSeasonStats
    ? { title: copy.title, description: `${copy.club} ${copy.stats}` }
    : { title: buildPlayerMeta({ player, locale }).title, description: copy.club };
}
