import { locales, type Locale } from '@/lib/i18n/config';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { COUNTRY_COMPETITION_PATHS } from '@/lib/constants/competitions-mega-menu';
import { botolaPublicPath, parseBotolaPublicPath } from './botola-public-routes';

const botolaProPath = botolaPublicPath('en').slice(3);
const botola2Path = COUNTRY_COMPETITION_PATHS[LEAGUE_IDS.BOTOLA_2];

type BotolaSection = 'fixtures' | 'standings' | 'second-division-standings';

const sections = {
  fixtures: {
    path: `${botolaProPath}/fixtures`,
    en: 'botola-pro-matches',
    fr: 'matchs-botola-pro',
    aliases: ['botola-pro-matches', 'matchs-botola-pro', 'matchs-de-botola', 'botola-pro-fixtures'],
  },
  standings: {
    path: `${botolaProPath}/standings`,
    en: 'botola-pro-standings',
    fr: 'classement-botola-pro',
    aliases: ['botola-pro-standings', 'classement-botola-pro'],
  },
  'second-division-standings': {
    path: `${botola2Path}/standings`,
    en: 'botola-2-standings',
    fr: 'classement-botola-2',
    aliases: ['botola-2-standings', 'classement-botola-2'],
  },
} satisfies Record<BotolaSection, { path: string; en: string; fr: string; aliases: string[] }>;

export function botolaSectionPath(locale: Locale, section: BotolaSection) {
  return section === 'second-division-standings'
    ? `/${locale}${sections[section].path}`
    : botolaPublicPath(locale, `/${section}`);
}

export function parseBotolaSectionPath(pathname: string, locale?: Locale): BotolaSection | null {
  for (const lang of locale ? [locale] : locales) {
    const suffix = parseBotolaPublicPath(`/${lang}${pathname}`)?.suffix;
    if (suffix === '/fixtures') return 'fixtures';
    if (suffix === '/standings') return 'standings';
  }
  for (const [key, section] of Object.entries(sections) as [
    BotolaSection,
    (typeof sections)[BotolaSection],
  ][]) {
    const oldPath = section.path.replace('/football/', '/competition/');
    if (
      pathname === section.path ||
      pathname === oldPath ||
      pathname === oldPath.replace('/competition/', '/competitions/') ||
      pathname === oldPath.replace('/competition/', '/leagues/') ||
      pathname === oldPath.replace('/competition/morocco/', '/leagues/') ||
      section.aliases.some((alias) => pathname === `/${alias}`)
    ) {
      return key;
    }
  }
  return null;
}

export function botolaSectionRenderer(locale: Locale, section: BotolaSection) {
  return `/${locale}/${sections[section][locale === 'en' ? 'en' : 'fr']}`;
}
