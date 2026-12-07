import type { Locale } from '@/lib/i18n/config';

const ARABIC_COUNTRY_PREFIX = '/ar/كرة-القدم/دولة/';
const COUNTRY_PUBLIC_SLUGS = new Map([
  ['MA', 'morocco'],
  ['DZ', 'algeria'],
  ['TN', 'tunisia'],
  ['FR', 'france'],
  ['GB-ENG', 'england'],
  ['ES', 'spain'],
  ['DE', 'germany'],
  ['IT', 'italy'],
  ['EG', 'egypt'],
  ['SA', 'saudi-arabia'],
  ['AE', 'uae'],
  ['TR', 'turkey'],
]);
const COUNTRY_CODE_BY_SLUG = new Map(
  Array.from(COUNTRY_PUBLIC_SLUGS, ([code, slug]) => [slug, code]),
);

export function countryDirectoryCodeFromSlug(slug: string): string | undefined {
  return COUNTRY_CODE_BY_SLUG.get(slug.toLowerCase());
}

export function namedCountryDirectorySlug(countryCode: string): string | undefined {
  return COUNTRY_PUBLIC_SLUGS.get(countryCode.toUpperCase());
}

// Association identifiers from the previously published Arabic country routes.
const COUNTRY_ASSOCIATIONS = new Map([
  ['UAE', 'AE'],
  ['GER', 'DE'],
  ['ALG', 'DZ'],
  ['EGY', 'EG'],
  ['ESP', 'ES'],
  ['FRA', 'FR'],
  ['ENG', 'GB-ENG'],
  ['ITA', 'IT'],
  ['MAR', 'MA'],
  ['KSA', 'SA'],
  ['TUN', 'TN'],
  ['TUR', 'TR'],
]);

export type CountryDirectoryView = 'overview' | 'matches' | 'teams' | 'competitions' | 'tv';
export type CountryDirectoryStatus = 'upcoming' | 'results' | 'live';
export interface CountryDirectorySelection {
  status: CountryDirectoryStatus;
  squad?: number;
  day?: string;
}

export type CountryDirectoryQuery = Partial<
  Record<'view' | 'tab' | 'squad' | 'day', string | string[]>
>;

// API-Football also distinguishes Great Britain's individual football associations.
export function normalizeCountryDirectoryCode(value: string): string | null {
  return /^(?:[a-z]{2}|gb-(?:eng|sct|wls|nir))$/i.test(value) ? value.toUpperCase() : null;
}

export function countriesDirectoryPath(locale: Locale): string {
  return `/${locale}/countries`;
}

export function countryRankingsPath(locale: Locale): string {
  return `${countriesDirectoryPath(locale)}#fifa-rankings`;
}

export function parseCountryDirectoryPath(
  pathname: string,
): { locale: Locale; code: string | null } | null {
  const legacy = /^\/(en|fr|ar)\/(?:country\/([^/]+)|edition\/maroc)\/?$/.exec(pathname);
  if (legacy) {
    const segment = legacy[2] ?? 'ma';
    return {
      locale: legacy[1] as Locale,
      code: countryDirectoryCodeFromSlug(segment) ?? normalizeCountryDirectoryCode(segment),
    };
  }
  let path: string;
  try {
    path = decodeURI(pathname);
  } catch {
    return null;
  }
  if (!path.startsWith(ARABIC_COUNTRY_PREFIX)) return null;
  const match = /^[^/]+\/([a-z]{3})\/?$/i.exec(path.slice(ARABIC_COUNTRY_PREFIX.length));
  return {
    locale: 'ar',
    code: match ? (COUNTRY_ASSOCIATIONS.get(match[1].toUpperCase()) ?? null) : null,
  };
}

export function isCountryDirectoryPath(pathname: string): boolean {
  return (
    /^\/(en|fr|ar)\/countries\/?$/.test(pathname) || !!parseCountryDirectoryPath(pathname)?.code
  );
}

export function countryDirectoryRenderPath(locale: Locale, countryCode: string): string {
  const code = normalizeCountryDirectoryCode(countryCode);
  if (!code) throw new RangeError('Invalid football country code');
  return code === 'MA' ? `/${locale}/edition/maroc` : `/${locale}/country/${code.toLowerCase()}`;
}

export function countryDirectoryPath(locale: Locale, countryCode: string): string {
  const code = normalizeCountryDirectoryCode(countryCode);
  if (!code) throw new RangeError('Invalid football country code');
  const slug = namedCountryDirectorySlug(code) ?? code.toLowerCase();
  return `/${locale}/country/${slug}`;
}

export function lionsAbroadPath(locale: Locale): string {
  return `${countryDirectoryPath(locale, 'MA')}/lions-abroad`;
}

export function rewriteCountryDirectoryPath(pathname: string, locale: Locale): string | null {
  const route = parseCountryDirectoryPath(pathname);
  return route?.code ? countryDirectoryPath(locale, route.code) : null;
}

function matchStatus(tab: CountryDirectoryQuery['tab']): CountryDirectoryStatus | undefined {
  if (tab === 'fixtures') return 'upcoming';
  return tab === 'live' || tab === 'results' ? tab : undefined;
}

export function countryDirectoryView(query: CountryDirectoryQuery): CountryDirectoryView {
  if (
    query.view === 'matches' ||
    query.view === 'teams' ||
    query.view === 'competitions' ||
    query.view === 'tv'
  ) {
    return query.view;
  }
  // Keep the original tab-only links working on the Morocco edition.
  return matchStatus(query.tab) ? 'matches' : 'overview';
}

export function countryDirectorySelection(query: CountryDirectoryQuery): CountryDirectorySelection {
  const status = matchStatus(query.tab) ?? 'upcoming';
  const squad =
    typeof query.squad === 'string' && /^[1-9]\d*$/.test(query.squad) ? Number(query.squad) : NaN;
  const rawDay = typeof query.day === 'string' ? query.day : '';
  const day = /^[1-9]\d{3}-\d{2}-\d{2}$/.test(rawDay) ? new Date(`${rawDay}T12:00:00Z`) : null;

  return {
    status,
    ...(Number.isSafeInteger(squad) && { squad }),
    ...(day &&
      !Number.isNaN(day.getTime()) &&
      day.toISOString().slice(0, 10) === rawDay && { day: rawDay }),
  };
}

/** Filter and section URLs share the base directory's canonical. */
export function countryDirectoryHref(
  basePath: string,
  view: CountryDirectoryView,
  selection?: CountryDirectorySelection,
): string {
  if (view === 'overview') return basePath;
  const query = new URLSearchParams({ view });
  if (view === 'matches' && selection) {
    if (selection.status !== 'upcoming') query.set('tab', selection.status);
    if (selection.squad != null) query.set('squad', String(selection.squad));
    if (selection.day) query.set('day', selection.day);
  }
  return `${basePath}?${query}`;
}
