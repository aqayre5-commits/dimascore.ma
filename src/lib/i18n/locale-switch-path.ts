import { switchBotolaFixtureLocale } from '@/lib/seo/botola-fixture-pilot';
import { botolaRoundPath, parseBotolaRoundPath } from '@/lib/seo/botola-round-urls';
import type { Locale } from '@/lib/i18n/config';
import { rewriteBotolaSeasonOpenerPath } from '@/lib/seo/botola-calendar-urls';
import { rewriteBotolaClassementPath } from '@/lib/seo/botola-classement';
import { rewriteBotola2ClassementPath } from '@/lib/seo/botola-2-classement';
import { rewriteBotolaMatchsPath } from '@/lib/seo/botola-matchs';
import { rewriteCountryDirectoryPath } from '@/lib/seo/country-directory-url';
import { rewriteCompetitionPath } from '@/lib/seo/competition-canonical';
import { hubPath, parseHubPath } from '@/lib/team/hub-paths';

export const PLAYER_TAB_HASHES = {
  fr: { season: 'saison', career: 'carriere', trophies: 'palmares' },
  en: { season: 'season', career: 'career', trophies: 'trophies' },
  ar: { season: 'الموسم', career: 'المسيرة', trophies: 'الألقاب' },
} satisfies Record<Locale, Record<string, string>>;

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

export function localeSwitchPath(
  { pathname, search, hash }: Pick<Location, 'pathname' | 'search' | 'hash'>,
  locale: Locale,
): string {
  const hub = parseHubPath(pathname);
  const localizedHub = hub?.tab && hubPath(locale, hub.kind, hub.slug, hub.tab);
  const botolaRound = parseBotolaRoundPath(pathname);
  const localizedPath =
    localizedHub ||
    switchBotolaFixtureLocale(pathname, locale) ||
    (botolaRound && botolaRoundPath(locale, botolaRound.round)) ||
    rewriteBotolaSeasonOpenerPath(pathname, locale) ||
    rewriteCompetitionPath(pathname, locale) ||
    rewriteBotolaClassementPath(pathname, locale) ||
    rewriteBotola2ClassementPath(pathname, locale) ||
    rewriteBotolaMatchsPath(pathname, locale) ||
    rewriteCountryDirectoryPath(pathname, locale) ||
    pathname.replace(/^\/(fr|en|ar)(?=\/|$)/, `/${locale}`);
  const localizedHash = /^\/(fr|en|ar)\/joueur\//.test(pathname) ? playerHash(hash, locale) : hash;
  return `${localizedPath}${search}${localizedHash}`;
}
