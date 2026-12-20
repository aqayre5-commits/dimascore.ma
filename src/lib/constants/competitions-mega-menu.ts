import type { Locale } from '@/lib/i18n/config';
import { getCompetitionFormat } from '@/lib/competitions/formats';
import { LEAGUE_IDS } from './canonical-ids';
import { getCountrySlug } from './country-slugs';
import { botolaPublicPath } from '@/lib/seo/botola-public-routes';

type CompetitionRegion =
  | 'africa'
  | 'asia'
  | 'europe'
  | 'north-america'
  | 'oceania'
  | 'south-america'
  | 'world';

export interface MegaMenuEntry {
  competitionId: number;
  labelKey: string;
  countryKey: string;
  slugs: Record<Locale, string>;
  region?: CompetitionRegion;
  publicSlug?: string;
  editionYear?: number;
  isPermanentAnchor?: boolean;
  isCurrentlyVisible: boolean;
}

export interface MegaMenuSection {
  titleKey: string;
  entries: MegaMenuEntry[];
}

// ---------------------------------------------------------------------------
// All competition entries (flat registry)
// ---------------------------------------------------------------------------

const ALL_ENTRIES: MegaMenuEntry[] = [
  // Morocco
  {
    competitionId: 200,
    labelKey: 'botolaPro',
    countryKey: 'maroc',
    slugs: { fr: 'botola-pro', en: 'botola-pro', ar: 'البطولة-الاحترافية' },
    isPermanentAnchor: true,
    isCurrentlyVisible: true,
  },
  {
    competitionId: 201,
    labelKey: 'botola2',
    countryKey: 'maroc',
    slugs: { fr: 'botola-2', en: 'botola-2', ar: 'بطولة-القسم-الثاني' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 822,
    labelKey: 'coupeDuTrone',
    countryKey: 'maroc',
    slugs: { fr: 'coupe-du-trone', en: 'coupe-du-trone', ar: 'كأس-العرش' },
    isCurrentlyVisible: true,
  },

  // FIFA
  {
    competitionId: 1,
    labelKey: 'worldCup2026',
    countryKey: 'fifa',
    publicSlug: 'world-cup',
    editionYear: 2026,
    slugs: { fr: 'coupe-du-monde-2026', en: 'world-cup-2026', ar: 'كأس-العالم-2026' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 29,
    labelKey: 'wcQualAfrica',
    countryKey: 'fifa',
    region: 'africa',
    slugs: {
      fr: 'qualifications-cm-afrique',
      en: 'wc-qualifiers-africa',
      ar: 'تصفيات-كأس-العالم-أفريقيا',
    },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 32,
    labelKey: 'wcQualEurope',
    countryKey: 'fifa',
    region: 'europe',
    slugs: {
      fr: 'qualifications-cm-europe',
      en: 'wc-qualifiers-europe',
      ar: 'تصفيات-كأس-العالم-أوروبا',
    },
    isCurrentlyVisible: false,
  },
  {
    competitionId: 31,
    labelKey: 'wcQualConcacaf',
    countryKey: 'fifa',
    region: 'north-america',
    slugs: {
      fr: 'qualifications-cm-concacaf',
      en: 'wc-qualifiers-concacaf',
      ar: 'تصفيات-كأس-العالم-كونكاكاف',
    },
    isCurrentlyVisible: false,
  },
  {
    competitionId: 34,
    labelKey: 'wcQualSouthAmerica',
    countryKey: 'fifa',
    region: 'south-america',
    slugs: {
      fr: 'qualifications-cm-amerique-du-sud',
      en: 'wc-qualifiers-south-america',
      ar: 'تصفيات-كأس-العالم-أمريكا-الجنوبية',
    },
    isCurrentlyVisible: false,
  },
  {
    competitionId: 30,
    labelKey: 'wcQualAsia',
    countryKey: 'fifa',
    region: 'asia',
    slugs: { fr: 'qualifications-cm-asie', en: 'wc-qualifiers-asia', ar: 'تصفيات-كأس-العالم-آسيا' },
    isCurrentlyVisible: false,
  },
  {
    competitionId: 33,
    labelKey: 'wcQualOceania',
    countryKey: 'fifa',
    region: 'oceania',
    slugs: {
      fr: 'qualifications-cm-oceanie',
      en: 'wc-qualifiers-oceania',
      ar: 'تصفيات-كأس-العالم-أوقيانوسيا',
    },
    isCurrentlyVisible: false,
  },
  {
    competitionId: 37,
    labelKey: 'wcQualIntercontinental',
    countryKey: 'fifa',
    slugs: {
      fr: 'qualifications-cm-intercontinental',
      en: 'wc-qualifiers-intercontinental',
      ar: 'تصفيات-كأس-العالم-القارية',
    },
    isCurrentlyVisible: false,
  },

  // Africa
  {
    competitionId: 6,
    labelKey: 'afcon',
    countryKey: 'caf',
    publicSlug: 'afcon',
    editionYear: 2025,
    slugs: { fr: 'can-2025', en: 'afcon-2025', ar: 'كأس-أمم-إفريقيا-2025' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 36,
    labelKey: 'afconQualifiers',
    countryKey: 'caf',
    slugs: { fr: 'qualifications-can', en: 'afcon-qualifiers', ar: 'تصفيات-كأس-أمم-إفريقيا' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 922,
    labelKey: 'wafcon2024',
    countryKey: 'caf',
    publicSlug: 'wafcon',
    editionYear: 2024,
    slugs: { fr: 'can-feminine-2024', en: 'wafcon-2024', ar: 'كأس-أمم-إفريقيا-للسيدات-2024' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 922,
    labelKey: 'wafcon2026',
    countryKey: 'caf',
    publicSlug: 'wafcon',
    editionYear: 2026,
    slugs: { fr: 'can-feminine-2026', en: 'wafcon-2026', ar: 'كأس-أمم-إفريقيا-للسيدات-2026' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 12,
    labelKey: 'cafChampionsLeague',
    countryKey: 'caf',
    slugs: { fr: 'ligue-des-champions-caf', en: 'caf-champions-league', ar: 'دوري-أبطال-أفريقيا' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 20,
    labelKey: 'cafConfederationCup',
    countryKey: 'caf',
    slugs: {
      fr: 'coupe-confederation-caf',
      en: 'caf-confederation-cup',
      ar: 'كأس-الكونفدرالية-الأفريقية',
    },
    isCurrentlyVisible: true,
  },

  // Europe — top 5 leagues
  {
    competitionId: 39,
    labelKey: 'premierLeague',
    countryKey: 'angleterre',
    slugs: { fr: 'premier-league', en: 'premier-league', ar: 'الدوري-الإنجليزي-الممتاز' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 140,
    labelKey: 'laLiga',
    countryKey: 'espagne',
    slugs: { fr: 'la-liga', en: 'la-liga', ar: 'الدوري-الإسباني' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 78,
    labelKey: 'bundesliga',
    countryKey: 'allemagne',
    slugs: { fr: 'bundesliga', en: 'bundesliga', ar: 'الدوري-الألماني' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 135,
    labelKey: 'serieA',
    countryKey: 'italie',
    slugs: { fr: 'serie-a', en: 'serie-a', ar: 'الدوري-الإيطالي' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 61,
    labelKey: 'ligue1',
    countryKey: 'france',
    slugs: { fr: 'ligue-1', en: 'ligue-1', ar: 'الدوري-الفرنسي' },
    isCurrentlyVisible: true,
  },

  // Europe — UEFA cups
  {
    competitionId: 2,
    labelKey: 'championsLeague',
    countryKey: 'uefa',
    publicSlug: 'uefa-champions-league',
    slugs: { fr: 'ligue-des-champions', en: 'champions-league', ar: 'دوري-أبطال-أوروبا' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 3,
    labelKey: 'europaLeague',
    countryKey: 'uefa',
    slugs: { fr: 'ligue-europa', en: 'europa-league', ar: 'الدوري-الأوروبي' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 848,
    labelKey: 'conferenceLeague',
    countryKey: 'uefa',
    slugs: { fr: 'ligue-europa-conference', en: 'conference-league', ar: 'دوري-المؤتمر-الأوروبي' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 5,
    labelKey: 'nationsLeague',
    countryKey: 'uefa',
    slugs: { fr: 'ligue-des-nations', en: 'nations-league', ar: 'دوري-الأمم-الأوروبية' },
    isCurrentlyVisible: true,
  },

  // Europe — women's
  {
    competitionId: 525,
    labelKey: 'uwcl',
    countryKey: 'uefa',
    slugs: { fr: 'ligue-des-champions-feminine', en: 'uwcl', ar: 'دوري-أبطال-أوروبا-للسيدات' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 1191,
    labelKey: 'uefaEuropaCupWomen',
    countryKey: 'uefa',
    slugs: { fr: 'coupe-europa-feminine', en: 'uefa-europa-cup-women', ar: 'كأس-أوروبا-للسيدات' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 44,
    labelKey: 'faWsl',
    countryKey: 'angleterre',
    slugs: { fr: 'fa-wsl', en: 'fa-wsl', ar: 'الدوري-الإنجليزي-للسيدات' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 82,
    labelKey: 'frauenBundesliga',
    countryKey: 'allemagne',
    slugs: { fr: 'frauen-bundesliga', en: 'frauen-bundesliga', ar: 'الدوري-الألماني-للسيدات' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 142,
    labelKey: 'ligaF',
    countryKey: 'espagne',
    slugs: { fr: 'liga-f', en: 'liga-f', ar: 'الدوري-الإسباني-للسيدات' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 139,
    labelKey: 'serieAWomen',
    countryKey: 'italie',
    slugs: { fr: 'serie-a-femminile', en: 'serie-a-women', ar: 'الدوري-الإيطالي-للسيدات' },
    isCurrentlyVisible: true,
  },

  // Arab & Turkish leagues
  {
    competitionId: 307,
    labelKey: 'saudiProLeague',
    countryKey: 'arabie-saoudite',
    slugs: { fr: 'saudi-pro-league', en: 'saudi-pro-league', ar: 'دوري-المحترفين-السعودي' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 233,
    labelKey: 'egyptPremierLeague',
    countryKey: 'egypte',
    slugs: {
      fr: 'premier-league-egypte',
      en: 'egyptian-premier-league',
      ar: 'الدوري-المصري-الممتاز',
    },
    isCurrentlyVisible: true,
  },
  {
    competitionId: LEAGUE_IDS.ALGERIA_LIGUE_1,
    labelKey: 'algeriaLigue1',
    countryKey: 'algerie',
    slugs: { fr: 'ligue-1-algerie', en: 'algeria-ligue-1', ar: 'الدوري-الجزائري' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: LEAGUE_IDS.TUNISIA_LIGUE_1,
    labelKey: 'tunisiaLigue1',
    countryKey: 'tunisie',
    slugs: { fr: 'ligue-1-tunisie', en: 'tunisia-ligue-1', ar: 'الدوري-التونسي' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 301,
    labelKey: 'uaeProLeague',
    countryKey: 'emirats',
    slugs: { fr: 'uae-pro-league', en: 'uae-pro-league', ar: 'دوري-المحترفين-الإماراتي' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 203,
    labelKey: 'superLig',
    countryKey: 'turquie',
    slugs: { fr: 'super-lig', en: 'super-lig', ar: 'الدوري-التركي' },
    isCurrentlyVisible: true,
  },

  // D1 catalog additions (25 Nov 2026) — no UI pages yet; ids and slugs are registered here
  // so later format PRs can link them without a second catalog change.
  {
    competitionId: 4,
    labelKey: 'euro',
    countryKey: 'uefa',
    slugs: { fr: 'euro', en: 'euro', ar: 'يورو' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 960,
    labelKey: 'euroQualifiers',
    countryKey: 'uefa',
    slugs: { fr: 'qualifs-euro', en: 'euro-qualifiers', ar: 'تصفيات-اليورو' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 45,
    labelKey: 'faCup',
    countryKey: 'angleterre',
    slugs: { fr: 'fa-cup', en: 'fa-cup', ar: 'كأس-إنجلترا' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 143,
    labelKey: 'copaDelRey',
    countryKey: 'espagne',
    slugs: { fr: 'coupe-du-roi', en: 'copa-del-rey', ar: 'كأس-الملك' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 538,
    labelKey: 'afconU20',
    countryKey: 'caf',
    slugs: { fr: 'can-u20', en: 'afcon-u20', ar: 'كأس-أمم-إفريقيا-تحت-20' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 973,
    labelKey: 'afconU17',
    countryKey: 'caf',
    slugs: { fr: 'can-u17', en: 'afcon-u17', ar: 'كأس-أمم-إفريقيا-تحت-17' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 1015,
    labelKey: 'afconU23',
    countryKey: 'caf',
    slugs: { fr: 'can-u23', en: 'afcon-u23', ar: 'كأس-أمم-إفريقيا-تحت-23' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 953,
    labelKey: 'afconU23Qualifiers',
    countryKey: 'caf',
    slugs: {
      fr: 'qualifs-can-u23',
      en: 'afcon-u23-qualifiers',
      ar: 'تصفيات-كأس-أمم-إفريقيا-تحت-23',
    },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 8,
    labelKey: 'womensWorldCup',
    countryKey: 'fifa',
    slugs: { fr: 'coupe-du-monde-feminine', en: 'womens-world-cup', ar: 'كأس-العالم-للسيدات' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 480,
    labelKey: 'olympicsMen',
    countryKey: 'ioc',
    slugs: { fr: 'jo-hommes', en: 'olympics-men', ar: 'الأولمبياد-رجال' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 524,
    labelKey: 'olympicsWomen',
    countryKey: 'ioc',
    slugs: { fr: 'jo-femmes', en: 'olympics-women', ar: 'الأولمبياد-سيدات' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 15,
    labelKey: 'clubWorldCup',
    countryKey: 'fifa',
    slugs: { fr: 'coupe-du-monde-des-clubs', en: 'club-world-cup', ar: 'كأس-العالم-للأندية' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 9,
    labelKey: 'copaAmerica',
    countryKey: 'fifa',
    region: 'south-america',
    slugs: { fr: 'copa-america', en: 'copa-america', ar: 'كوبا-أمريكا' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 490,
    labelKey: 'u20WorldCup',
    countryKey: 'fifa',
    slugs: { fr: 'coupe-du-monde-u20', en: 'u20-world-cup', ar: 'كأس-العالم-تحت-20' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 587,
    labelKey: 'u17WorldCup',
    countryKey: 'fifa',
    slugs: { fr: 'coupe-du-monde-u17', en: 'u17-world-cup', ar: 'كأس-العالم-تحت-17' },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 920,
    labelKey: 'u20WomensWorldCup',
    countryKey: 'fifa',
    slugs: {
      fr: 'coupe-du-monde-u20-feminine',
      en: 'u20-womens-world-cup',
      ar: 'كأس-العالم-للسيدات-تحت-20',
    },
    isCurrentlyVisible: true,
  },
  {
    competitionId: 950,
    labelKey: 'u17WomensWorldCup',
    countryKey: 'fifa',
    slugs: {
      fr: 'coupe-du-monde-u17-feminine',
      en: 'u17-womens-world-cup',
      ar: 'كأس-العالم-للسيدات-تحت-17',
    },
    isCurrentlyVisible: true,
  },
];

/** All competition entries — used for lookups across both top nav and "More" menu. */
export { ALL_ENTRIES };

// ---------------------------------------------------------------------------
// Top nav — 8 direct competition links shown in the navbar
// ---------------------------------------------------------------------------

/** Competition IDs shown as direct links in the top nav bar, in display order. */
// Lean, FotMob-style top nav: a marquee set only (Morocco/Africa cluster → global). Competition
// breadth lives in the "Competitions" mega-menu + the left rail. Order: Botola · AFCON · CAF CL ·
// WC26 · UCL. Demoted leagues (EPL/LaLiga/Bundesliga/Ligue 1/Serie A/WAFCON) are in MEGA_MENU_SECTIONS.
export const TOP_NAV_COMPETITION_IDS = [200, 6, 12, 1, 2] as const;

/** Label keys for top nav items (used by Topbar to render short labels). */
const TOP_NAV_LABEL_KEYS: Record<number, string> = {
  200: 'botolaPro',
  6: 'afcon',
  12: 'cafChampionsLeague',
  1: 'worldCup2026',
  2: 'championsLeague',
};

/** Returns the 11 top-nav entries in display order. */
export function getTopNavEntries(): MegaMenuEntry[] {
  return TOP_NAV_COMPETITION_IDS.map((id) => {
    const labelKey = TOP_NAV_LABEL_KEYS[id];
    return ALL_ENTRIES.find((e) => e.competitionId === id && e.labelKey === labelKey)!;
  });
}

// ---------------------------------------------------------------------------
// "More" mega menu — remaining competitions grouped into 6 sections
// ---------------------------------------------------------------------------

const topNavSet = new Set<string>(
  TOP_NAV_COMPETITION_IDS.map((id) => `${id}:${TOP_NAV_LABEL_KEYS[id]}`),
);

function isTopNav(e: MegaMenuEntry): boolean {
  return topNavSet.has(`${e.competitionId}:${e.labelKey}`);
}

function entriesFor(labelKeys: string[]): MegaMenuEntry[] {
  const keySet = new Set(labelKeys);
  return ALL_ENTRIES.filter((e) => keySet.has(e.labelKey) && !isTopNav(e));
}

/**
 * Mega-menu sections for the "More" dropdown.
 * Excludes the 8 top-nav competitions. Grouped into 6 logical sections.
 */
export const MEGA_MENU_SECTIONS: MegaMenuSection[] = [
  {
    titleKey: 'morocco',
    entries: entriesFor(['botola2', 'coupeDuTrone']),
  },
  {
    titleKey: 'africa',
    entries: entriesFor([
      'afcon',
      'afconQualifiers',
      'wafcon2026',
      'wafcon2024',
      'cafChampionsLeague',
      'cafConfederationCup',
      'afconU20',
      'afconU17',
      'afconU23',
      'afconU23Qualifiers',
    ]),
  },
  {
    titleKey: 'wcQualifiers',
    entries: entriesFor([
      'wcQualAfrica',
      'wcQualEurope',
      'wcQualConcacaf',
      'wcQualSouthAmerica',
      'wcQualAsia',
      'wcQualOceania',
      'wcQualIntercontinental',
    ]),
  },
  {
    titleKey: 'europe',
    entries: entriesFor([
      'premierLeague',
      'laLiga',
      'bundesliga',
      'ligue1',
      'serieA',
      'championsLeague',
      'europaLeague',
      'conferenceLeague',
      'nationsLeague',
      'euro',
      'euroQualifiers',
      'faCup',
      'copaDelRey',
    ]),
  },
  {
    titleKey: 'arabTurkish',
    entries: entriesFor([
      'saudiProLeague',
      'egyptPremierLeague',
      'algeriaLigue1',
      'tunisiaLigue1',
      'uaeProLeague',
      'superLig',
    ]),
  },
  {
    titleKey: 'womens',
    entries: entriesFor([
      'uwcl',
      'uefaEuropaCupWomen',
      'faWsl',
      'frauenBundesliga',
      'ligaF',
      'serieAWomen',
      'womensWorldCup',
      'olympicsWomen',
      'u20WomensWorldCup',
      'u17WomensWorldCup',
    ]),
  },
  {
    titleKey: 'international',
    entries: entriesFor([
      'clubWorldCup',
      'copaAmerica',
      'olympicsMen',
      'u20WorldCup',
      'u17WorldCup',
    ]),
  },
];

// ---------------------------------------------------------------------------
// Lookup helpers
// ---------------------------------------------------------------------------

/**
 * Look up a mega menu entry by competition ID. Returns null if not found.
 */
export function findEntryByCompetitionId(competitionId: number): MegaMenuEntry | null {
  return ALL_ENTRIES.find((e) => e.competitionId === competitionId) ?? null;
}

export function isDomesticLeague(entry: MegaMenuEntry) {
  return getCompetitionFormat(entry.competitionId)?.kind === 'league';
}

export function isDomesticCup(entry: MegaMenuEntry) {
  return getCompetitionFormat(entry.competitionId)?.kind === 'domestic-cup';
}

const organizerRegions: Partial<Record<string, CompetitionRegion>> = {
  caf: 'africa',
  uefa: 'europe',
  fifa: 'world',
  ioc: 'world',
};

export function competitionGeography(entry: MegaMenuEntry): string {
  return (
    entry.region ?? organizerRegions[entry.countryKey] ?? getCountrySlug(entry.countryKey, 'en')
  );
}

const regionSlugs: Record<CompetitionRegion, Record<Locale, string>> = {
  africa: { en: 'africa', fr: 'afrique', ar: 'إفريقيا' },
  asia: { en: 'asia', fr: 'asie', ar: 'آسيا' },
  europe: { en: 'europe', fr: 'europe', ar: 'أوروبا' },
  'north-america': { en: 'north-america', fr: 'amerique-du-nord', ar: 'أمريكا-الشمالية' },
  oceania: { en: 'oceania', fr: 'oceanie', ar: 'أوقيانوسيا' },
  'south-america': { en: 'south-america', fr: 'amerique-du-sud', ar: 'أمريكا-الجنوبية' },
  world: { en: 'world', fr: 'monde', ar: 'العالم' },
};

export function competitionGeographySlug(entry: MegaMenuEntry, locale: Locale): string {
  const region = entry.region ?? organizerRegions[entry.countryKey];
  return region ? regionSlugs[region][locale] : getCountrySlug(entry.countryKey, locale);
}

export function competitionSeriesSlug(entry: MegaMenuEntry, locale: Locale): string {
  if (locale === 'en' && entry.publicSlug) return entry.publicSlug;
  const slug = entry.slugs[locale];
  const yearSuffix = `-${entry.editionYear}`;
  return entry.editionYear && slug.endsWith(yearSuffix) ? slug.slice(0, -yearSuffix.length) : slug;
}

export const COUNTRY_COMPETITION_PATHS = {
  [LEAGUE_IDS.BOTOLA_PRO_1]: '/football/morocco/botola-pro',
  [LEAGUE_IDS.BOTOLA_2]: '/competition/morocco/botola-2',
} as const;

export function buildCompetitionSeriesHref(entry: MegaMenuEntry, locale: Locale): string {
  if (entry.competitionId === LEAGUE_IDS.BOTOLA_PRO_1) return botolaPublicPath(locale);
  const sport = locale === 'ar' ? 'كرة-القدم' : 'football';
  return `/${locale}/${sport}/${competitionGeographySlug(entry, locale)}/${competitionSeriesSlug(entry, locale)}`;
}

export function buildCompetitionHref(entry: MegaMenuEntry, locale: Locale): string {
  const series = buildCompetitionSeriesHref(entry, locale);
  return entry.editionYear ? `${series}/${entry.editionYear}` : series;
}

/**
 * Build a competition URL from a competition id, or return null when the competition isn't in
 * ALL_ENTRIES (i.e. has no real page). Link sites that only hold a DB id should use this so links
 * always resolve to the canonical localized URL — never a raw DB slug that lands on a 404.
 */
export function buildCompetitionHrefById(competitionId: number, locale: Locale): string | null {
  const entry = findEntryByCompetitionId(competitionId);
  return entry ? buildCompetitionHref(entry, locale) : null;
}

// ---------------------------------------------------------------------------
// Competition families — related competitions shown at bottom of pages
// ---------------------------------------------------------------------------

/**
 * Maps a competition ID to its sibling/related competition IDs.
 * Used by RelatedCompetitions component on competition pages.
 */
const COMPETITION_FAMILIES: Record<number, number[]> = {
  // FIFA World Cup family
  1: [29, 32, 31, 34, 30, 33, 37], // WC 2026 → all qualifiers
  29: [1, 32, 31, 34, 30, 33, 37], // WC Qual Africa → WC + other quals
  32: [1, 29, 31, 34, 30, 33, 37], // WC Qual Europe
  31: [1, 29, 32, 34, 30, 33, 37], // WC Qual CONCACAF
  34: [1, 29, 32, 31, 30, 33, 37], // WC Qual South America
  30: [1, 29, 32, 31, 34, 33, 37], // WC Qual Asia
  33: [1, 29, 32, 31, 34, 30, 37], // WC Qual Oceania
  37: [1, 29, 32, 31, 34, 30, 33], // WC Qual Intercontinental

  // Morocco family
  200: [201, 822], // Botola Pro → Botola 2, Coupe du Trône
  201: [200, 822], // Botola 2 → Botola Pro, Coupe du Trône
  822: [200, 201], // Coupe du Trône → Botola Pro, Botola 2

  // CAF family
  6: [36, 12, 20], // AFCON → AFCON Qual, CAF CL, CAF Confed
  36: [6, 12, 20], // AFCON Qual → AFCON, CAF CL, CAF Confed
  922: [6, 36, 12, 20], // WAFCON → AFCON, AFCON Qual, CAF CL, CAF Confed
  12: [20, 6, 36], // CAF CL → CAF Confed, AFCON, AFCON Qual
  20: [12, 6, 36], // CAF Confed → CAF CL, AFCON, AFCON Qual
  538: [973, 1015, 953, 6], // AFCON U20 → U17, U23, U23 qual, AFCON
  973: [538, 1015, 953, 6],
  1015: [538, 973, 953, 6],
  953: [1015, 538, 973, 6],

  // UEFA competitions
  2: [3, 848, 5], // UCL → UEL, UECL, Nations League
  3: [2, 848, 5], // UEL → UCL, UECL, Nations League
  848: [2, 3, 5], // UECL → UCL, UEL, Nations League
  5: [2, 3, 848], // Nations League → UCL, UEL, UECL
  4: [960, 5], // EURO → EURO qual, Nations League
  960: [4, 5],

  // Top-5 European leagues (siblings)
  39: [140, 78, 135, 61], // PL → La Liga, Bundesliga, Serie A, Ligue 1
  140: [39, 78, 135, 61], // La Liga → PL, Bundesliga, Serie A, Ligue 1
  78: [39, 140, 135, 61], // Bundesliga → PL, La Liga, Serie A, Ligue 1
  135: [39, 140, 78, 61], // Serie A → PL, La Liga, Bundesliga, Ligue 1
  61: [39, 140, 78, 135], // Ligue 1 → PL, La Liga, Bundesliga, Serie A

  // Women's competitions
  525: [1191, 44, 82, 142, 139], // UWCL → UEFA Europa Cup W, WSL, Frauen BL, Liga F, Serie A W
  1191: [525, 44, 82, 142, 139], // UEFA Europa Cup W → UWCL, WSL, etc.
  44: [525, 82, 142, 139], // FA WSL → UWCL, Frauen BL, Liga F, Serie A W
  82: [525, 44, 142, 139], // Frauen BL → UWCL, WSL, Liga F, Serie A W
  142: [525, 44, 82, 139], // Liga F → UWCL, WSL, Frauen BL, Serie A W
  139: [525, 44, 82, 142], // Serie A W → UWCL, WSL, Frauen BL, Liga F
  8: [524, 920, 950], // Women's WC → Olympics W, U20 W, U17 W
  524: [8, 480],
  920: [8, 950, 490],
  950: [8, 920, 587],

  // Arab & Turkish leagues (siblings)
  307: [233, 186, 202, 301, 203], // Saudi → Egypt, Algeria, Tunisia, UAE, Turkey
  233: [307, 186, 202, 301, 203], // Egypt → Saudi, Algeria, Tunisia, UAE, Turkey
  186: [307, 233, 202, 301, 203], // Algeria → Saudi, Egypt, Tunisia, UAE, Turkey
  202: [307, 233, 186, 301, 203], // Tunisia → Saudi, Egypt, Algeria, UAE, Turkey
  301: [307, 233, 186, 202, 203], // UAE → Saudi, Egypt, Algeria, Tunisia, Turkey
  203: [307, 233, 186, 202, 301], // Turkey → Saudi, Egypt, Algeria, Tunisia, UAE

  // International tournaments
  15: [1, 9], // Club World Cup → WC, Copa América
  9: [15, 1, 4],
  480: [524, 1015, 953],
  490: [587, 920, 1],
  587: [490, 950, 1],
  45: [39], // FA Cup → Premier League
  143: [140], // Copa del Rey → La Liga
};

/** Get related competition IDs for a given competition. Returns empty array if none. */
export function getRelatedCompetitionIds(competitionId: number): number[] {
  return COMPETITION_FAMILIES[competitionId] ?? [];
}
