/**
 * SEO title and description templates for competition, team and player pages,
 * keyed on locale. Copy mirrors the SEO blueprint (Section 01, "Hubs") and report §E.
 *
 * Same conventions as match-metadata: keyword-first, hyphen/colon separators (no pipes),
 * no brand suffix, localized descriptor. Pure and framework-free for unit testing.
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
    title: `Classement ${competition} ${seasonLabel} : résultats, calendrier & buteurs`,
    description: `Classement ${competition} ${seasonLabel} à jour, résultats et calendrier journée par journée, meilleurs buteurs et statistiques des clubs.`,
  }),
  en: ({ competition, seasonLabel }) => ({
    title: `${competition} ${seasonLabel} table: results, fixtures & top scorers`,
    description: `The ${competition} ${seasonLabel} table, results and fixtures round by round, top scorers and club statistics.`,
  }),
  ar: ({ competition, seasonLabel }) => ({
    title: `ترتيب ${competition} ${seasonLabel}: النتائج والمباريات والهدافون`,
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

// ── Player ──

interface PlayerVars {
  player: string;
  club?: string;
}

const PLAYER: ByLocale<PlayerVars> = {
  fr: ({ player, club }) => ({
    title: `${player} : stats, profil & actualités`,
    description: `${player}${club ? ` (${club})` : ''} — profil, statistiques par saison, derniers matchs et parcours en club.`,
  }),
  en: ({ player, club }) => ({
    title: `${player}: stats, profile & news`,
    description: `${player}${club ? ` (${club})` : ''} player profile, season stats, recent matches and club career.`,
  }),
  ar: ({ player, club }) => ({
    title: `${player}: إحصائيات وملف اللاعب والأخبار`,
    description: `ملف ${player}${club ? ` (${club})` : ''}، إحصائيات كل موسم، آخر المباريات ومسيرته مع الأندية.`,
  }),
};

export function buildPlayerMeta(input: PlayerVars & { locale: string }): Meta {
  return pick(PLAYER, input.locale)(input);
}
