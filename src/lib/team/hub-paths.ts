/**
 * Team-page paths: /{locale}/team/{country}/{club-or-squad}.
 * Pure helpers (no DB) shared by the pages, the middleware existence check and the client.
 * The Overview tab has no tab segment; `#hash` links of the earlier page map onto these paths.
 */
import { locales, type Locale } from '@/lib/i18n/config';
import { TEAM_IDS } from '@/lib/constants/canonical-ids';
import { slugify } from '@/lib/ingestion/slug';
import { parseTrailingId } from '@/lib/seo/entity-slug';
import { clubCountryCode, clubCountrySlug } from './club-countries';
import nationalSquadRoutes from './national-squad-routes.json';

export type HubTab = 'overview' | 'matches' | 'squad' | 'stats' | 'transfers';
export type PathTab = Exclude<HubTab, 'overview'>;
export type HubKind = 'club' | 'national';

const HUB_SEGMENTS: Record<HubKind, string> = { club: 'team', national: 'national-team' };
const WYDAD_SLUG = 'wydad-ac';

/** Verified assignments keep team links stable even if provider names change. */
const COUNTRY_SQUADS = new Map<string, Readonly<Record<string, number>>>(
  Object.entries(nationalSquadRoutes).map(([country, squads]) => [`team/${country}`, squads]),
);

const COUNTRY_SQUAD_PATHS = new Map(
  [...COUNTRY_SQUADS].flatMap(([segment, squads]) =>
    Object.entries(squads).map(([squad, id]) => [id, { segment, squad }] as const),
  ),
);

export const REGISTERED_NATIONAL_TEAM_IDS = Array.from(COUNTRY_SQUAD_PATHS.keys());

export function registeredCountrySquadIds(countrySlug: string): number[] {
  const squads = COUNTRY_SQUADS.get(`team/${countrySlug}`);
  return squads ? Object.values(squads).filter((id) => id !== TEAM_IDS.BASQUE_COUNTRY) : [];
}

function countrySquadOf(slug: string) {
  const id = parseTrailingId(slug);
  return id == null ? undefined : COUNTRY_SQUAD_PATHS.get(id);
}

/** A verified route assignment survives a provider change to the national flag. */
export function teamHubKind(team: { id: number; isNational?: boolean | null }): HubKind {
  return team.isNational || COUNTRY_SQUAD_PATHS.has(team.id) ? 'national' : 'club';
}

export const TAB_SEGMENTS: Record<Locale, Record<PathTab, string>> = {
  en: { matches: 'matches', squad: 'squad', stats: 'player-stats', transfers: 'transfers' },
  fr: {
    matches: 'matchs',
    squad: 'effectif',
    stats: 'statistiques-joueurs',
    transfers: 'transferts',
  },
  ar: {
    matches: 'المباريات',
    squad: 'التشكيلة',
    stats: 'إحصاءات-اللاعبين',
    transfers: 'الانتقالات',
  },
};

/** Hash values of the earlier single-URL page (any locale), mapped to a tab. */
export const LEGACY_HASHES: Record<string, HubTab | 'table'> = {
  overview: 'overview',
  apercu: 'overview',
  'نظرة-عامة': 'overview',
  matches: 'matches',
  matchs: 'matches',
  المباريات: 'matches',
  squad: 'squad',
  effectif: 'squad',
  التشكيلة: 'squad',
  stats: 'stats',
  'player-stats': 'stats',
  statistiques: 'stats',
  الإحصاءات: 'stats',
  transfers: 'transfers',
  transferts: 'transfers',
  الانتقالات: 'transfers',
  table: 'table',
  classement: 'table',
  الترتيب: 'table',
};

export function legacyHashTab(hash: string): HubTab | 'table' | null {
  let h = hash.replace(/^#/, '');
  try {
    h = decodeURIComponent(h);
  } catch {
    /* raw */
  }
  return LEGACY_HASHES[h] ?? null;
}

export function hubPath(
  locale: Locale,
  kind: HubKind,
  slug: string,
  tab: HubTab = 'overview',
  countryCode?: string | null,
): string {
  const squad = countrySquadOf(slug);
  if (squad) return teamPath(locale, squad.segment, squad.squad, tab);
  if (kind === 'club') {
    const country = clubCountrySlug(
      clubCountryCode(parseTrailingId(requestedTeamSlug(slug)), countryCode),
    );
    if (country) return scopedClubPath(locale, country, slug, tab);
  }
  return teamPath(locale, HUB_SEGMENTS[kind], publicTeamSlug(kind, slug), tab);
}

function scopedClubPath(locale: Locale, country: string, slug: string, tab: HubTab): string {
  return teamPath(locale, `${HUB_SEGMENTS.club}/${country}`, publicTeamSlug('club', slug), tab);
}

export function publicTeamSlug(kind: HubKind, storedSlug: string): string {
  return kind === 'club' && parseTrailingId(storedSlug) === TEAM_IDS.WYDAD
    ? WYDAD_SLUG
    : slugify(storedSlug);
}

export function teamHubRenderPath(locale: Locale, kind: HubKind, storedSlug: string, tab: HubTab) {
  return teamPath(locale, kind === 'club' ? 'club' : 'national-team', storedSlug, tab);
}

function teamPath(locale: Locale, segment: string, slug: string, tab: HubTab) {
  const base = `/${locale}/${segment}/${encodeURIComponent(slug)}`;
  return tab === 'overview' ? base : `${base}/${TAB_SEGMENTS.en[tab]}`;
}

export function requestedTeamSlug(slug: string): string {
  return slug === WYDAD_SLUG ? String(TEAM_IDS.WYDAD) : slug;
}

export function teamHref(
  locale: Locale,
  team: { slug: string; isNational?: boolean | null; countryCode?: string | null },
) {
  return hubPath(
    locale,
    team.isNational ? 'national' : 'club',
    team.slug,
    'overview',
    team.countryCode,
  );
}

export function kindOfSegment(segment: string): HubKind | null {
  if (segment === 'team' || segment === 'teams' || segment === 'club') return 'club';
  if (segment === 'national-team' || segment === 'selection') return 'national';
  return null;
}

/** The tab for a path segment in this locale; null when it is not a tab of that locale. */
export function tabOfSegment(locale: Locale, segment: string | undefined): HubTab | null {
  if (segment == null) return 'overview';
  const hit = (Object.entries(TAB_SEGMENTS[locale]) as [PathTab, string][]).find(
    ([, v]) => v === segment,
  );
  return hit ? hit[0] : null;
}

export interface TeamRequest {
  locale: Locale;
  kind: HubKind | 'legacy';
  slug: string;
  tab: HubTab | null;
  alias: boolean;
  clubCountry?: string;
  /** Parsed document path, absent for server-side section availability checks. */
  pathname?: string;
}

function localizedTabOfSegment(segment: string | undefined): HubTab | null {
  return (
    tabOfSegment('en', segment) ??
    locales.map((locale) => tabOfSegment(locale, segment)).find(Boolean) ??
    null
  );
}

/** Recognize a team route family even when its subpath is invalid, before streaming begins. */
export function parseTeamRequest(pathname: string): TeamRequest | null {
  const match = /^\/(fr|en|ar)\/(teams?|club|national-team|selection|equipe)(?=\/|$)(.*)$/.exec(
    pathname,
  );
  if (!match) return null;
  const locale = match[1] as Locale;
  const segment = match[2];
  const routeKind = kindOfSegment(segment) ?? 'legacy';
  const invalid: TeamRequest = { locale, kind: routeKind, slug: '', tab: null, alias: false };
  const parts = match[3].replace(/^\//, '').replace(/\/$/, '').split('/');
  if (parts.length > 3) return invalid;
  try {
    const [first, second, third] = parts.map(decodeURIComponent);
    // Both spellings support old flat pages with a tab after their slug.
    const country =
      (segment === 'team' || segment === 'teams') &&
      second &&
      /^[a-z]+(?:-[a-z]+)*$/.test(first) &&
      (third != null || localizedTabOfSegment(second) === null)
        ? first
        : undefined;
    if (parts.length > 2 && !country) return invalid;
    const [pathSlug, section] = country ? [second, third] : [first, second];
    const countrySquads =
      segment === 'team' && country ? COUNTRY_SQUADS.get(`team/${country}`) : null;
    const squadId =
      countrySquads && Object.hasOwn(countrySquads, pathSlug) ? countrySquads[pathSlug] : undefined;
    // Registered squad paths take precedence. Remaining scoped paths resolve as clubs,
    // with country and squad identity checked against the resolved team.
    const kind = squadId == null ? routeKind : 'national';
    const slug = squadId != null ? String(squadId) : pathSlug;
    if (!slug || slug.length > 200 || /[\/\\]/.test(slug)) return invalid;
    const countrySquadAlias = squadId == null && Boolean(countrySquadOf(slug));
    if (kind === 'legacy' && section != null && !countrySquadAlias) return invalid;
    const tab = tabOfSegment('en', section);
    return {
      locale,
      kind,
      slug,
      tab: tab ?? localizedTabOfSegment(section),
      alias:
        countrySquadAlias ||
        kind === 'legacy' ||
        (squadId == null && segment !== HUB_SEGMENTS[kind]) ||
        tab === null,
      ...(country && squadId == null && { clubCountry: country }),
      pathname,
    };
  } catch {
    return invalid;
  }
}

/** Normalize team document slashes before Next adds a separate redirect hop. */
export function teamDocumentPathWithoutTrailingSlash(pathname: string): string | null {
  if (!pathname.endsWith('/')) return null;
  const path = pathname.slice(0, -1);
  return parseTeamRequest(path)?.tab ? path : null;
}

/** Team link interpretation for locale switching, including localized legacy tabs. */
type ParsedHub = Omit<TeamRequest, 'alias' | 'pathname' | 'kind'> & { kind: HubKind };

export function parseHubPath(pathname: string): ParsedHub | null {
  const ref = parseTeamRequest(pathname);
  if (!ref?.slug || ref.kind === 'legacy') return null;
  const { locale, kind, slug, tab, clubCountry } = ref;
  return { locale, kind, slug, tab, ...(clubCountry && { clubCountry }) };
}

export function parsedHubPath(locale: Locale, hub: ParsedHub, tab: HubTab): string {
  return hub.clubCountry
    ? scopedClubPath(locale, hub.clubCountry, hub.slug, tab)
    : hubPath(locale, hub.kind, hub.slug, tab);
}
