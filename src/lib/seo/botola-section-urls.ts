import type { Locale } from '@/lib/i18n/config';

type BotolaSection = 'fixtures' | 'standings' | 'second-division-standings';

const sections = {
  fixtures: {
    path: '/leagues/botola-pro/fixtures',
    en: 'botola-pro-matches',
    fr: 'matchs-botola-pro',
    aliases: ['botola-pro-matches', 'matchs-botola-pro', 'matchs-de-botola', 'botola-pro-fixtures'],
  },
  standings: {
    path: '/leagues/botola-pro/standings',
    en: 'botola-pro-standings',
    fr: 'classement-botola-pro',
    aliases: ['botola-pro-standings', 'classement-botola-pro'],
  },
  'second-division-standings': {
    path: '/leagues/botola-2/standings',
    en: 'botola-2-standings',
    fr: 'classement-botola-2',
    aliases: ['botola-2-standings', 'classement-botola-2'],
  },
} satisfies Record<BotolaSection, { path: string; en: string; fr: string; aliases: string[] }>;

export function botolaSectionPath(locale: Locale, section: BotolaSection) {
  return `/${locale}${sections[section].path}`;
}

export function parseBotolaSectionPath(pathname: string): BotolaSection | null {
  for (const [key, section] of Object.entries(sections) as [
    BotolaSection,
    (typeof sections)[BotolaSection],
  ][]) {
    if (pathname === section.path || section.aliases.some((alias) => pathname === `/${alias}`)) {
      return key;
    }
  }
  return null;
}

export function botolaSectionRenderer(locale: Locale, section: BotolaSection) {
  return `/${locale}/${sections[section][locale === 'en' ? 'en' : 'fr']}`;
}
