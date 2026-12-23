import { championsLeagueLinkPath } from '@/lib/seo/champions-league-link-urls';
import { switchBotolaFixtureLocale } from '@/lib/seo/match-slug';
import { botolaRoundPath, parseBotolaRoundPath } from '@/lib/seo/botola-round-urls';
import { LEAGUE_TAB_HASHES } from '@/lib/competitions/league-navigation';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import type { Locale } from '@/lib/i18n/config';
import {
  BOTOLA_CALENDAR_PATHS,
  botolaCalendarPath,
  isBotolaArchiveCalendarYear,
  rewriteBotolaSeasonOpenerPath,
} from '@/lib/seo/botola-calendar-urls';
import { rewriteBotolaClassementPath } from '@/lib/seo/botola-classement';
import { rewriteBotola2ClassementPath } from '@/lib/seo/botola-2-classement';
import { rewriteBotolaMatchsPath } from '@/lib/seo/botola-matchs';
import { rewriteCountryDirectoryPath } from '@/lib/seo/country-directory-url';
import {
  competitionEditionPath,
  parseCompetitionPath,
  rewriteCompetitionPath,
} from '@/lib/seo/competition-canonical';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { parsedHubPath, parseHubPath } from '@/lib/team/hub-paths';
import { usesLocalizedFootballRoute } from '@/lib/seo/regional-league-routes';
import { botolaTrackerPath, isBotolaTrackerPath } from '@/lib/seo/botola-tracker-paths';

export const PLAYER_TAB_HASHES = {
  fr: { season: 'saison', career: 'carriere', trophies: 'palmares' },
  en: { season: 'season', career: 'career', trophies: 'trophies' },
  ar: { season: 'الموسم', career: 'المسيرة', trophies: 'الألقاب' },
} satisfies Record<Locale, Record<string, string>>;

function leagueHash(hash: string, locale: Locale) {
  try {
    const value = decodeURIComponent(hash.slice(1));
    const tabs = LEAGUE_TAB_HASHES.en;
    const tab = (Object.keys(tabs) as (keyof typeof tabs)[]).find((key) =>
      Object.values(LEAGUE_TAB_HASHES).some((hashes) => hashes[key] === value),
    );
    return tab ? `#${encodeURIComponent(LEAGUE_TAB_HASHES[locale][tab])}` : hash;
  } catch {
    return hash;
  }
}

function botolaTeamsHash(hash: string, locale: Locale) {
  let value: string;
  try {
    value = decodeURIComponent(hash.slice(1));
  } catch {
    return hash;
  }
  return Object.values(LEAGUE_TAB_HASHES).some((tabs) => tabs.teams === value)
    ? `#${encodeURIComponent(LEAGUE_TAB_HASHES[locale].teams)}`
    : hash;
}

function playerHash(hash: string, locale: Locale) {
  let value: string;
  try {
    value = decodeURIComponent(hash.slice(1));
  } catch {
    return hash;
  }
  const key = (Object.keys(PLAYER_TAB_HASHES.en) as (keyof typeof PLAYER_TAB_HASHES.en)[]).find(
    (tab) => Object.values(PLAYER_TAB_HASHES).some((hashes) => hashes[tab] === value),
  );
  return key ? `#${encodeURIComponent(PLAYER_TAB_HASHES[locale][key])}` : hash;
}

/** Server-rendered language links may receive the internal rewrite path from Next. */
function localizedRendererPath(pathname: string, locale: Locale): string | null {
  if (pathname === '/ar/botola-tracker-preview') return botolaTrackerPath(locale);
  if (pathname === '/ar/botola-2026-render/calendar') return BOTOLA_CALENDAR_PATHS[locale];
  const champions =
    /^\/(?:ar|fr|en)\/champions-league-view\/(calendar|fixtures|stats)\/(current|[1-9]\d{3})$/.exec(pathname);
  if (champions) {
    const section = champions[1] as 'calendar' | 'fixtures' | 'stats';
    const year = champions[2] === 'current' ? null : Number(champions[2]);
    return championsLeagueLinkPath(locale, year, null, section);
  }
  const archiveYear = Number(
    /^\/(?:ar|fr|en)\/botola-archive-calendar\/(\d{4})$/.exec(pathname)?.[1],
  );
  if (isBotolaArchiveCalendarYear(archiveYear)) return botolaCalendarPath(locale, archiveYear);
  const round = /^\/ar\/botola-2026-render\/round\/([1-9]\d*)$/.exec(pathname)?.[1];
  if (round) return botolaRoundPath(locale, round);
  const league =
    /^\/(?:ar|fr|en)\/league-view\/([a-z0-9-]+)\/(fixtures|standings|stats)(?:\/(\d{4}))?$/.exec(
      pathname,
    );
  if (!league) return null;
  const entry = resolveCompetitionEntry(league[1]);
  return entry
    ? competitionEditionPath(
        entry,
        locale,
        league[3] ? Number(league[3]) : null,
        null,
        `/${league[2]}`,
      )
    : null;
}

export function localeSwitchPath(
  { pathname, search, hash }: Pick<Location, 'pathname' | 'search' | 'hash'>,
  locale: Locale,
): string {
  if (isBotolaTrackerPath(pathname)) {
    return `${botolaTrackerPath(locale)}${search}${hash}`;
  }

  const hub = parseHubPath(pathname);
  const localizedHub = hub?.tab && parsedHubPath(locale, hub, hub.tab);
  const botolaRound = parseBotolaRoundPath(pathname);
  const localizedPath =
    localizedRendererPath(pathname, locale) ||
    localizedHub ||
    switchBotolaFixtureLocale(pathname, locale) ||
    (botolaRound && botolaRoundPath(locale, botolaRound.round)) ||
    rewriteBotolaSeasonOpenerPath(pathname, locale) ||
    rewriteCompetitionPath(pathname, locale) ||
    rewriteBotolaClassementPath(pathname, locale) ||
    rewriteBotola2ClassementPath(pathname, locale) ||
    rewriteBotolaMatchsPath(pathname, locale) ||
    rewriteCountryDirectoryPath(pathname, locale) ||
    pathname
      .replace(/^\/(fr|en|ar)(?=\/|$)/, `/${locale}`)
      .replace(/^\/(fr|en|ar)\/joueur\//, '/$1/player/')
      .replace(/^\/(fr|en|ar)\/entraineur\//, '/$1/coach/');
  const competitionId = parseCompetitionPath(localizedPath)?.entry?.competitionId;
  const localizedHash =
    competitionId === LEAGUE_IDS.BOTOLA_PRO_1
      ? botolaTeamsHash(hash, locale)
      : competitionId != null && usesLocalizedFootballRoute(competitionId)
        ? leagueHash(hash, locale)
        : /^\/(fr|en|ar)\/(?:joueur|player)\//.test(pathname)
          ? playerHash(hash, locale)
          : hash;
  return `${localizedPath}${search}${localizedHash}`;
}
