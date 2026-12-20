/**
 * Typed JSON-LD @graph builder. Pure, framework-free node builders + a graph assembler that
 * emits a single { "@context", "@graph": [...] } linked by stable @ids. Rendered server-side via
 * <JsonLd> (never from generateMetadata, where JSON-LD is silently ignored).
 *
 * Task 15.3 ships the sitewide nodes (Organization + WebSite). Per-page entity nodes
 * (SportsEvent, SportsTeam, Athlete, BreadcrumbList) are added in 15.4 and reference these @ids.
 *
 * Types are hand-declared (no schema-dts dependency) — the node set is small and the shapes are
 * pinned to what Google documents.
 */

import { matchupLabel } from '@/lib/i18n/feed-labels';
import { defaultLocale, type Locale } from '@/lib/i18n/config';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import type { VerifiedMatchVenue } from './verified-match-venues';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { getLocalizedCountryName } from '@/lib/constants/country-names-i18n';
import { sameAsForCompetition } from '@/lib/constants/entity-links';
import { SOCIAL_ALLOWLIST } from '@/lib/constants/social-links';
import { teamHubKind } from '@/lib/team/hub-paths';
import { botolaPublicPath } from './botola-public-routes';
import { countryDirectoryPath } from './country-directory-url';

export interface JsonLdNode {
  '@type': string | string[];
  '@id'?: string;
  [key: string]: unknown;
}

export interface JsonLdGraph {
  '@context': 'https://schema.org';
  '@graph': JsonLdNode[];
}

/** Stable @ids so nodes across the sitewide graph and per-page graphs reconcile to one entity. */
export const organizationId = (baseUrl: string): string => `${baseUrl}/#organization`;
export const webSiteId = (baseUrl: string): string => `${baseUrl}/#website`;
export const founderId = (baseUrl: string): string => `${baseUrl}/#founder`;

/** Role as the About page words it in each language (the JSON-LD must match the visible text). */
const FOUNDER_JOB_TITLE: Record<string, string> = {
  en: 'Founder and Editor',
  fr: 'Fondateur et éditeur',
  ar: 'المؤسس والمحرّر',
};

/**
 * Founder and editor. Emitted on /about only, the one page whose visible text names him (Google:
 * mark up only what the page shows). Name and role only; the role follows the page language and
 * falls back to English.
 */
export function buildFounder(baseUrl: string, locale = 'en'): JsonLdNode {
  return {
    '@type': 'Person',
    '@id': founderId(baseUrl),
    name: 'Abdilahi Qayre',
    jobTitle: FOUNDER_JOB_TITLE[locale] ?? FOUNDER_JOB_TITLE.en,
  };
}

/** Publisher / brand entity — sitewide, identical on every page. */
export function buildOrganization(baseUrl: string): JsonLdNode {
  return {
    '@type': 'NewsMediaOrganization',
    '@id': organizationId(baseUrl),
    name: 'DimaScore',
    url: `${baseUrl}/`,
    logo: { '@type': 'ImageObject', url: `${baseUrl}/dimascore-logo.svg` },
    // Only confirmed accounts (X, Facebook Page); same list as the footer (constants/social-links).
    // Instagram/YouTube/TikTok @dimascore are unconfirmed — omitted.
    sameAs: [...SOCIAL_ALLOWLIST],
  };
}

/**
 * WebSite node. No SearchAction: site search is the header modal (`/api/v1/search`), and
 * `/{locale}/recherche` is not a page, so a SearchAction target would 404.
 */
export function buildWebSite(baseUrl: string): JsonLdNode {
  return {
    '@type': 'WebSite',
    '@id': webSiteId(baseUrl),
    url: `${baseUrl}/${defaultLocale}`,
    name: 'DimaScore',
    alternateName: ['ديماسكور', 'DimaScore'],
    inLanguage: ['fr-MA', 'ar-MA', 'en'],
    publisher: { '@id': organizationId(baseUrl) },
  };
}

/** Assemble one graph. Falsy nodes are dropped so callers can conditionally include entities. */
export function buildGraph(...nodes: (JsonLdNode | null | undefined | false)[]): JsonLdGraph {
  return {
    '@context': 'https://schema.org',
    '@graph': nodes.filter((n): n is JsonLdNode => Boolean(n)),
  };
}

// ── Per-page nodes (Task 15.4) ─────────────────────────────────────────────
// Each page emits ONE graph: a WebPage anchor + its entity + a BreadcrumbList,
// all linked by @id back to the sitewide #organization / #website nodes.

/** BCP-47 tag for a UI locale, matching the sitewide WebSite.inLanguage set. */
const bcp47 = (locale: string): string =>
  locale === 'ar' ? 'ar-MA' : locale === 'en' ? 'en' : 'fr-MA';

/** Stable per-page @ids (url is the page's canonical, locale-scoped URL). */
export const webPageId = (url: string): string => `${url}#webpage`;
const breadcrumbId = (url: string): string => `${url}#breadcrumb`;

/** Shared by all public profiles for the same stored player, independent of locale or slug. */
export const playerEntityId = (baseUrl: string, playerId: number): string =>
  `${baseUrl}/#player-${playerId}`;

/** A league keeps the same identity across its editions and language versions. */
export const competitionEntityId = (baseUrl: string, competitionId: number): string =>
  `${baseUrl}/#competition-${competitionId}`;

export function buildSportsLeague(args: {
  baseUrl: string;
  competitionId: number;
  name: string;
  url: string;
  country?: { name: string; url?: string };
  sameAs?: readonly string[];
}): JsonLdNode & { '@id': string } {
  return {
    '@type': 'SportsOrganization',
    '@id': competitionEntityId(args.baseUrl, args.competitionId),
    name: args.name,
    url: args.url,
    sport: 'Football',
    ...(args.sameAs?.length ? { sameAs: args.sameAs } : {}),
    ...(args.country
      ? {
          areaServed: {
            '@type': 'Country',
            name: args.country.name,
            ...(args.country.url ? { url: args.country.url } : {}),
          },
        }
      : {}),
  };
}

/** The same published league entity on the overview and pages about a particular edition. */
export function buildBotolaLeague(baseUrl: string, locale: Locale, name: string) {
  return buildSportsLeague({
    baseUrl,
    competitionId: LEAGUE_IDS.BOTOLA_PRO_1,
    name,
    url: new URL(botolaPublicPath(locale), baseUrl).href,
    country: {
      name: getLocalizedCountryName('MA', locale) ?? 'Morocco',
      url: new URL(countryDirectoryPath(locale, 'MA'), baseUrl).href,
    },
    sameAs: sameAsForCompetition(LEAGUE_IDS.BOTOLA_PRO_1),
  });
}

/** Group published coverage by edition and round, independently of the language or URL rollover. */
export function buildCompetitionCoverage(args: {
  baseUrl: string;
  locale: Locale;
  competitionId: number;
  seasonYear: number;
  editionName: string;
  editionHref: string;
  round?: { key: string | number; name: string; href: string };
}) {
  const leagueId = competitionEntityId(args.baseUrl, args.competitionId);
  const season = {
    '@type': 'Collection',
    '@id': `${leagueId}-season-${args.seasonYear}`,
    name: args.editionName,
    url: new URL(args.editionHref, args.baseUrl).href,
    inLanguage: bcp47(args.locale),
    about: { '@id': leagueId },
  };
  const round = args.round
    ? {
        '@type': 'Collection',
        '@id': `${season['@id']}-round-${encodeURIComponent(args.round.key)}`,
        name: args.round.name,
        url: new URL(args.round.href, args.baseUrl).href,
        inLanguage: bcp47(args.locale),
        isPartOf: { '@id': season['@id'] },
      }
    : undefined;
  return { season, round, collectionId: (round ?? season)['@id'] };
}

export function buildBotolaCoverage(args: {
  baseUrl: string;
  locale: Locale;
  leagueName: string;
  seasonYear: number;
  editionHref: string;
  round?: { number: number; name: string; href: string };
}) {
  return buildCompetitionCoverage({
    baseUrl: args.baseUrl,
    locale: args.locale,
    competitionId: LEAGUE_IDS.BOTOLA_PRO_1,
    seasonYear: args.seasonYear,
    editionName: `${args.leagueName} ${formatSeasonLabel(args.seasonYear)}`,
    editionHref: args.editionHref,
    round: args.round
      ? { key: args.round.number, name: args.round.name, href: args.round.href }
      : undefined,
  });
}

/** Use the same identity across languages, team tabs and match pages. */
export function teamEntityId(
  baseUrl: string,
  team: { id: number } | null | undefined,
): string | undefined {
  if (!team || !Number.isSafeInteger(team.id) || team.id <= 0) return undefined;
  return `${baseUrl}/#team-${team.id}`;
}

/** Limit affiliations and club membership claims to club profiles. */
export function clubTeamEntityId(
  baseUrl: string,
  team: { id: number; isNational?: boolean | null } | null | undefined,
): string | undefined {
  return team && teamHubKind(team) === 'club' ? teamEntityId(baseUrl, team) : undefined;
}

export function buildPlayerRankingItemList(
  pageUrl: string,
  name: string,
  players: readonly { name: string; url: string; entityId: string }[],
  fragment: 'top-scorers' | 'top-assists' = 'top-scorers',
): JsonLdNode | null {
  if (!players.length) return null;
  return {
    '@type': 'ItemList',
    '@id': `${pageUrl}#${fragment}`,
    name,
    mainEntityOfPage: { '@id': webPageId(pageUrl) },
    numberOfItems: players.length,
    itemListElement: players.map(({ name: playerName, url, entityId }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      item: { '@type': 'Person', '@id': entityId, name: playerName, url },
    })),
  };
}

export function buildFixtureItemList(
  pageUrl: string,
  name: string,
  matchUrls: readonly string[],
): (JsonLdNode & { '@id': string }) | null {
  if (matchUrls.length === 0) return null;
  return {
    '@type': 'ItemList',
    '@id': `${pageUrl}#fixtures`,
    name,
    numberOfItems: matchUrls.length,
    itemListElement: matchUrls.map((url, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url,
    })),
  };
}

/**
 * schema.org EventStatusType only lists EventCancelled, EventMovedOnline, EventPostponed,
 * EventRescheduled and EventScheduled. A match that was played (FT/AET/PEN), awarded or
 * a walkover took place as scheduled, so it stays EventScheduled. Postponed is
 * EventPostponed. Cancelled and abandoned are EventCancelled. Suspended has no enum
 * value; the page label is "Suspended", so it stays EventScheduled rather than postponed.
 */
export function sportsEventStatus(statusCode: string): string {
  if (statusCode === 'PST') return 'https://schema.org/EventPostponed';
  if (statusCode === 'CANC' || statusCode === 'ABD') return 'https://schema.org/EventCancelled';
  return 'https://schema.org/EventScheduled';
}

export function buildStandingsItemList(
  pageUrl: string,
  name: string,
  teams: readonly { name: string; url: string; entityId?: string }[],
) {
  if (teams.length === 0) return null;
  return {
    '@type': 'ItemList',
    '@id': `${pageUrl}#standings`,
    name,
    numberOfItems: teams.length,
    itemListElement: teams.map(({ name: teamName, url, entityId }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      item: {
        '@type': 'SportsTeam',
        ...(entityId ? { '@id': entityId } : {}),
        name: teamName,
        url,
      },
    })),
  };
}

export interface BreadcrumbNodeSegment {
  label: string;
  href?: string;
}

/**
 * BreadcrumbList node from the visible trail. Mirrors the rules in SeoBreadcrumb: drop non-last
 * hrefless nodes and renumber; emit `item` as an absolute URL. Returns null when nothing remains.
 */
export function buildBreadcrumbList(
  segments: readonly BreadcrumbNodeSegment[],
  pageUrl: string,
  baseUrl: string,
): JsonLdNode | null {
  const schemaSegments = segments.filter((seg, i) => seg.href || i === segments.length - 1);
  if (schemaSegments.length === 0) return null;
  return {
    '@type': 'BreadcrumbList',
    '@id': breadcrumbId(pageUrl),
    itemListElement: schemaSegments.map((seg, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: seg.label,
      ...(seg.href
        ? { item: seg.href.startsWith('http') ? seg.href : `${baseUrl}${seg.href}` }
        : {}),
    })),
  };
}

/** WebPage anchor node — links the page to the sitewide WebSite and its own breadcrumb. */
export function buildWebPage(args: {
  url: string;
  name: string;
  locale: string;
  baseUrl: string;
  /** WebPage subtype — e.g. 'CollectionPage' for league/competition hubs. Defaults to 'WebPage'. */
  type?: string;
  hasBreadcrumb?: boolean;
  primaryImage?: string | null;
  collectionId?: string;
  about?: JsonLdNode | { '@id': string };
  mentions?: readonly JsonLdNode[];
  mainEntityId?: string;
  relatedLink?: string;
}): JsonLdNode {
  return {
    '@type': args.type ?? 'WebPage',
    '@id': webPageId(args.url),
    url: args.url,
    name: args.name,
    inLanguage: bcp47(args.locale),
    isPartOf: args.collectionId
      ? [{ '@id': webSiteId(args.baseUrl) }, { '@id': args.collectionId }]
      : { '@id': webSiteId(args.baseUrl) },
    ...(args.hasBreadcrumb ? { breadcrumb: { '@id': breadcrumbId(args.url) } } : {}),
    ...(args.about ? { about: args.about } : {}),
    ...(args.mentions?.length ? { mentions: args.mentions } : {}),
    ...(args.mainEntityId ? { mainEntity: { '@id': args.mainEntityId } } : {}),
    ...(args.relatedLink ? { relatedLink: args.relatedLink } : {}),
    ...(args.primaryImage
      ? { primaryImageOfPage: { '@type': 'ImageObject', url: args.primaryImage } }
      : {}),
  };
}

/**
 * Per-match SportsEvent. The score stays on the page: SportsEvent, Event and Thing have no
 * score property, so none is emitted here.
 */
export function buildSportsEventMatch(args: {
  url: string;
  entityId?: string;
  homeName: string;
  awayName: string;
  homeTeamEntityId?: string;
  awayTeamEntityId?: string;
  /** Visible heading. Defaults to "Home vs Away" (in `locale`) when the caller has no on-page H1. */
  name?: string;
  /** Page language, for the default name's connector ("vs" / "ضد"). */
  locale?: string;
  /** A visible sentence about the match (the answer block). */
  description?: string | null;
  /** The match share image (1200×630 og:image). Falls back to the crests when absent. */
  image?: string | null;
  homeLogo?: string | null;
  awayLogo?: string | null;
  /** Team pages the visible team names link to. */
  homeUrl?: string | null;
  awayUrl?: string | null;
  kickoffAt: Date;
  statusCode: string;
  venue?: VerifiedMatchVenue;
  competitionEntityId?: string;
  homeSameAs?: string[];
  awaySameAs?: string[];
}): JsonLdNode | null {
  const { venue } = args;
  if (!venue || args.statusCode === 'TBD' || !Number.isFinite(args.kickoffAt.getTime()))
    return null;
  const team = (
    side: 'home' | 'away',
    name: string,
    entityId?: string,
    logo?: string | null,
    teamUrl?: string | null,
    sameAs?: string[],
  ): JsonLdNode => ({
    '@type': 'SportsTeam',
    '@id': entityId ?? `${args.url}#${side}-team`,
    name,
    ...(logo ? { logo } : {}),
    ...(teamUrl ? { url: teamUrl } : {}),
    ...(sameAs && sameAs.length > 0 ? { sameAs } : {}),
  });
  const home = team(
    'home',
    args.homeName,
    args.homeTeamEntityId,
    args.homeLogo,
    args.homeUrl,
    args.homeSameAs,
  );
  const away = team(
    'away',
    args.awayName,
    args.awayTeamEntityId,
    args.awayLogo,
    args.awayUrl,
    args.awaySameAs,
  );
  const ref = (n: JsonLdNode) => ({ '@id': n['@id'] as string });
  // performer carries its name too, so a reader doesn't have to follow the @id.
  const named = (n: JsonLdNode) => ({
    '@type': 'SportsTeam',
    '@id': n['@id'] as string,
    name: n.name,
  });
  const images = args.image
    ? [args.image]
    : [args.homeLogo, args.awayLogo].filter((x): x is string => !!x);
  // Only what the page shows: the venue strip (name and address), the share image, the answer sentence. No
  // score property (the visible H1 carries it), no organizer/offers/endDate (we don't have them).
  // No athlete or lineup fields: those must stay omitted when the fixture has no stored lineups
  // (lineupState === 'none'), and this builder does not emit them for any state.
  return {
    '@type': 'SportsEvent',
    '@id': args.entityId ?? `${args.url}#event`,
    name: args.name ?? matchupLabel(args.homeName, args.awayName, args.locale ?? 'en'),
    ...(args.description ? { description: args.description } : {}),
    ...(args.competitionEntityId ? { about: { '@id': args.competitionEntityId } } : {}),
    sport: 'Football',
    startDate: args.kickoffAt.toISOString(),
    eventStatus: sportsEventStatus(args.statusCode),
    mainEntityOfPage: { '@id': webPageId(args.url) },
    ...(images.length > 0 ? { image: images } : {}),
    homeTeam: ref(home),
    awayTeam: ref(away),
    competitor: [home, away],
    performer: [named(home), named(away)],
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: {
      '@type': 'Place',
      '@id': new URL(`/#venue-${venue.key}`, args.url).href,
      name: venue.name,
      address: { '@type': 'PostalAddress', ...venue.address },
    },
    url: args.url,
  };
}

/** SportsTeam node for team pages — club / national-team entity. */
export function buildSportsTeam(args: {
  url: string;
  entityId?: string;
  name: string;
  logo?: string | null;
  competitionName?: string | null;
  competitionEntityId?: string;
  competitionUrl?: string | null;
  sameAs?: string[];
  athletes?: readonly { entityId: string; name: string; url: string }[];
}): JsonLdNode {
  return {
    '@type': 'SportsTeam',
    '@id': args.entityId ?? `${args.url}#team`,
    name: args.name,
    sport: 'Football',
    mainEntityOfPage: { '@id': webPageId(args.url) },
    ...(args.logo ? { logo: args.logo } : {}),
    ...(args.competitionName
      ? {
          memberOf: {
            '@type': 'SportsOrganization',
            ...(args.competitionEntityId ? { '@id': args.competitionEntityId } : {}),
            ...(args.competitionUrl ? { url: args.competitionUrl } : {}),
            name: args.competitionName,
          },
        }
      : {}),
    ...(args.sameAs && args.sameAs.length > 0 ? { sameAs: args.sameAs } : {}),
    ...(args.athletes?.length
      ? {
          athlete: args.athletes.map(({ entityId, name, url }) => ({
            '@type': 'Person',
            '@id': entityId,
            name,
            url,
          })),
        }
      : {}),
    url: args.url,
  };
}

/** Person node for player & coach pages. */
export function buildPerson(args: {
  url: string;
  name: string;
  entityId?: string;
  nationality?: string | null;
  image?: string | null;
  affiliation?: string | { '@id': string; url: string; name: string } | null;
  jobTitle?: string | null;
}): JsonLdNode {
  return {
    '@type': 'Person',
    '@id': args.entityId ?? `${args.url}#person`,
    name: args.name,
    mainEntityOfPage: { '@id': webPageId(args.url) },
    ...(args.jobTitle ? { jobTitle: args.jobTitle } : {}),
    ...(args.nationality ? { nationality: { '@type': 'Country', name: args.nationality } } : {}),
    ...(args.affiliation
      ? {
          affiliation: {
            '@type': 'SportsTeam',
            ...(typeof args.affiliation === 'string'
              ? { name: args.affiliation }
              : args.affiliation),
          },
        }
      : {}),
    ...(args.image ? { image: args.image } : {}),
    url: args.url,
  };
}

/** FAQPage node. Returns null for an empty FAQ set. */
export function buildFaqPage(
  faqs: readonly { question: string; answer: string }[],
  pageUrl: string,
): JsonLdNode | null {
  if (faqs.length === 0) return null;
  return {
    '@type': 'FAQPage',
    '@id': `${pageUrl}#faq`,
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  };
}

/** NewsArticle (match recap) — a supported rich result. Linked to the WebPage + SportsEvent by @id. */
export function buildNewsArticle(args: {
  url: string;
  baseUrl: string;
  headline: string;
  body: string;
  datePublished: string;
  dateModified?: string;
  image?: string | null;
}): JsonLdNode {
  return {
    '@type': 'NewsArticle',
    '@id': `${args.url}#recap`,
    headline: args.headline,
    articleBody: args.body,
    datePublished: args.datePublished,
    dateModified: args.dateModified ?? args.datePublished,
    author: { '@id': organizationId(args.baseUrl) },
    publisher: { '@id': organizationId(args.baseUrl) },
    mainEntityOfPage: { '@id': webPageId(args.url) },
    about: { '@id': `${args.url}#event` },
    ...(args.image ? { image: [args.image] } : {}),
  };
}

/**
 * VideoObject (match highlights) — a supported rich result. Only emit with a REAL hosted video
 * (YouTube here); a fabricated contentUrl is a schema violation, so callers gate on actual data.
 */
export function buildVideoObject(args: {
  url: string;
  youtubeId: string;
  name: string;
  description?: string | null;
  thumbnailUrl?: string | null;
  uploadDate: string;
  durationSeconds?: number | null;
}): JsonLdNode {
  const iso =
    args.durationSeconds && args.durationSeconds > 0
      ? `PT${Math.floor(args.durationSeconds / 60)}M${args.durationSeconds % 60}S`
      : undefined;
  return {
    '@type': 'VideoObject',
    '@id': `${args.url}#highlights`,
    name: args.name,
    description: args.description ?? args.name,
    thumbnailUrl: args.thumbnailUrl ?? `https://i.ytimg.com/vi/${args.youtubeId}/hqdefault.jpg`,
    uploadDate: args.uploadDate,
    contentUrl: `https://www.youtube.com/watch?v=${args.youtubeId}`,
    embedUrl: `https://www.youtube.com/embed/${args.youtubeId}`,
    ...(iso ? { duration: iso } : {}),
  };
}
