/**
 * SEO title and description templates for competition, team and player pages,
 * keyed on locale. Copy mirrors the SEO blueprint (Section 01, "Hubs") and report §E.
 *
 * Keyword-first with localized descriptors. Routes add their document title suffix.
 */

import { competitionHeading } from '@/lib/competitions/display-name';
import type { Locale } from '@/lib/i18n/config';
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

// Standings-first: league tables are what people search for ("classement Ligue 1",
// "ترتيب الدوري الإنجليزي"), so the table leads the title in every locale.
const LEAGUE: ByLocale<LeagueVars> = {
  fr: ({ competition, seasonLabel }) => ({
    title: `Classement ${competitionHeading(competition, seasonLabel)}`,
    description: `Classement ${competition} ${seasonLabel} à jour, résultats et calendrier journée par journée, meilleurs buteurs et statistiques des clubs.`,
  }),
  en: ({ competition, seasonLabel }) => ({
    title: `${competitionHeading(competition, seasonLabel)} table`,
    description: `The ${competition} ${seasonLabel} table, results and fixtures round by round, top scorers and club statistics.`,
  }),
  ar: ({ competition, seasonLabel }) => ({
    title: `ترتيب ${competitionHeading(competition, seasonLabel)}`,
    description: `جدول ترتيب ${competition} ${seasonLabel}، النتائج والمباريات جولة بجولة، الهدافون وإحصائيات الأندية.`,
  }),
};

export function buildLeagueMeta(input: LeagueVars & { locale: string }): Meta {
  return pick(
    LEAGUE,
    input.locale,
  )({ competition: input.competition, seasonLabel: input.seasonLabel });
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

const TEAM: ByLocale<TeamVars> = {
  fr: ({ team }) => ({
    title: `${team} : effectif, calendrier, résultats & stats`,
    description: `${team} : effectif complet, prochain match, derniers résultats, classement et statistiques de la saison.`,
  }),
  en: ({ team }) => ({
    title: `${team}: squad, fixtures, results & stats`,
    description: `${team}: full squad, next match, latest results, standings and season statistics.`,
  }),
  ar: ({ team }) => ({
    title: `${team}: التشكيلة والمباريات والنتائج`,
    description: `${team}: التشكيلة الكاملة والمباراة القادمة وآخر النتائج والترتيب وإحصائيات الموسم.`,
  }),
};

export function buildTeamMeta(input: TeamVars & { locale: string }): Meta {
  return pick(TEAM, input.locale)({ team: input.team });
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
