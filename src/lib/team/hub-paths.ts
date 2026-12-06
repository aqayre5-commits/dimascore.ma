/**
 * Team-page paths: /{locale}/{teams|national-team}/{slug}[/{tab}].
 * Pure helpers (no DB) shared by the pages, the middleware existence check and the client.
 * The Overview tab has no tab segment; `#hash` links of the earlier page map onto these paths.
 */
import { locales, type Locale } from '@/lib/i18n/config';
import { TEAM_IDS } from '@/lib/constants/canonical-ids';
import { slugify } from '@/lib/ingestion/slug';
import { parseTrailingId } from '@/lib/seo/entity-slug';

export type HubTab = 'overview' | 'matches' | 'squad' | 'stats' | 'transfers';
export type PathTab = Exclude<HubTab, 'overview'>;
export type HubKind = 'club' | 'national';

const HUB_SEGMENTS: Record<HubKind, string> = { club: 'teams', national: 'national-team' };
const WYDAD_SLUG = 'wydad-ac';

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
): string {
  return teamPath(locale, HUB_SEGMENTS[kind], publicTeamSlug(kind, slug), tab);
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

export function teamHref(locale: Locale, team: { slug: string; isNational?: boolean | null }) {
  return hubPath(locale, team.isNational ? 'national' : 'club', team.slug);
}

export function kindOfSegment(segment: string): HubKind | null {
  if (segment === 'teams' || segment === 'club') return 'club';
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
}

/** Recognize a team route family even when its subpath is invalid, before streaming begins. */
export function parseTeamRequest(pathname: string): TeamRequest | null {
  const match = /^\/(fr|en|ar)\/(teams|club|national-team|selection|equipe)(?=\/|$)(.*)$/.exec(
    pathname,
  );
  if (!match) return null;
  const locale = match[1] as Locale;
  const segment = match[2];
  const kind = kindOfSegment(segment) ?? 'legacy';
  const invalid: TeamRequest = { locale, kind, slug: '', tab: null, alias: false };
  const parts = match[3].replace(/^\//, '').replace(/\/$/, '').split('/');
  if (parts.length > (kind === 'legacy' ? 1 : 2)) return invalid;
  try {
    const [slug, section] = parts.map(decodeURIComponent);
    if (!slug || slug.length > 200 || /[\/\\]/.test(slug)) return invalid;
    const tab = tabOfSegment('en', section);
    const translatedTab = tab ?? locales.map((loc) => tabOfSegment(loc, section)).find(Boolean);
    return {
      locale,
      kind,
      slug,
      tab: translatedTab ?? null,
      alias: kind === 'legacy' || segment !== HUB_SEGMENTS[kind] || tab === null,
    };
  } catch {
    return invalid;
  }
}

/** Team link interpretation for locale switching, including localized legacy tabs. */
export function parseHubPath(
  pathname: string,
): { locale: Locale; kind: HubKind; slug: string; tab: HubTab | null } | null {
  const ref = parseTeamRequest(pathname);
  if (!ref?.slug || ref.kind === 'legacy') return null;
  return { locale: ref.locale, kind: ref.kind, slug: ref.slug, tab: ref.tab };
}
