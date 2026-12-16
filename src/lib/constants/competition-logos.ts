import { usableLogoUrl, type LogoStatus } from '@/lib/logos/status';
import { BOTOLA_RAIL_BADGE } from '@/lib/logos/botola-image-variants';

export const AFCON_2027_LOGO = '/competitions/afcon-2027.svg';

/**
 * Competition logo overrides. api-sports serves a generic placeholder shield for some competitions
 * (e.g. World Cup id 1), so we ship custom trophy assets under /public/competitions and prefer them
 * everywhere a competition logo is shown.
 */
/** Full-resolution senior World Cup emblem — only for the big WC page header. */
export const COMPETITION_LOGO_FULL: Record<number, string> = {
  1: '/competitions/wc-2026.svg',
};

export const COMPETITION_LOGO_OVERRIDES: Record<number, string> = {
  1: '/competitions/wc-2026-128.webp', // Senior WC light copy (sidebar, ticker, rails, etc.)
  6: '/competitions/afcon-trophy.svg', // AFCON
  200: BOTOLA_RAIL_BADGE.source, // Botola Pro Inwi
  233: '/competitions/egyptian-premier-league.svg', // ORA League
  922: '/competitions/wafcon-trophy.png', // WAFCON
};

/** Verified competition artwork sized for the shared navigation rail. */
const RAIL_VECTOR_LOGOS = new Set([
  39, 140, 307, 12, 2, 186, 202, 61, 78, 135, 201, 203, 45, 143, 3, 848, 15, 4, 9, 5, 525,
]);

const RAIL_THEMED_LOGOS: Partial<Record<number, { logo: string; darkLogo: string }>> = {
  20: {
    logo: '/competitions/rail/20-light.png',
    darkLogo: '/competitions/rail/20-dark.png',
  },
};

const PROVIDER_COMPETITION_PNG = /^https:\/\/media\.api-sports\.io\/football\/leagues\/(\d+)\.png$/;

// Lossless copies of the current artwork, preserving every source pixel for the larger headers.
const PROVIDER_HEADER_COPIES = new Map([
  [
    'https://media.api-sports.io/football/leagues/39.png',
    '/competitions/premier-league-header.webp',
  ],
  ['https://media.api-sports.io/football/leagues/140.png', '/competitions/la-liga-header.webp'],
]);

// 96 px copies of the provider artwork already used in the rail. Provider images
// with identical pixels share a file. Full-size and edition-specific art stays in place.
const COMPACT_PROVIDER_COMPETITION_LOGOS = new Map([
  [8, 490],
  [29, 29],
  [44, 44],
  [82, 82],
  [139, 139],
  [142, 142],
  [301, 301],
  [480, 480],
  [490, 490],
  [524, 524],
  [538, 538],
  [587, 490],
  [822, 822],
  [920, 490],
  [950, 490],
  [953, 538],
  [960, 960],
  [973, 1015],
  [1015, 1015],
  [1191, 1191],
]);

export function compactCompetitionLogoSrc(src: string | null, size?: number): string | null {
  if (!src || size == null || size > 32) return src;
  if (src === BOTOLA_RAIL_BADGE.source) return BOTOLA_RAIL_BADGE.path;
  if (src === COMPETITION_LOGO_OVERRIDES[922]) return '/competitions/rail/wafcon-trophy-96.webp';
  const headerCopy = PROVIDER_HEADER_COPIES.get(src);
  if (headerCopy) return headerCopy;
  const match = src.match(PROVIDER_COMPETITION_PNG);
  const compactId = match && COMPACT_PROVIDER_COMPETITION_LOGOS.get(Number(match[1]));
  return compactId ? `/competitions/rail/${compactId}-96.webp` : src;
}

/** The custom logo for a competition if one exists, otherwise the provided DB logo url. */
export function resolveCompetitionLogo(
  competitionId: number | null | undefined,
  dbLogoUrl: string | null,
  logoStatus?: LogoStatus | null,
  seasonYear?: number | null,
): string | null {
  // Navigation without an edition points to the current qualifying campaign.
  if (
    (competitionId === 6 && seasonYear === 2027) ||
    (competitionId === 36 && (seasonYear == null || seasonYear === 2027))
  ) {
    return AFCON_2027_LOGO;
  }
  if (competitionId != null && COMPETITION_LOGO_OVERRIDES[competitionId]) {
    return COMPETITION_LOGO_OVERRIDES[competitionId];
  }
  return usableLogoUrl(dbLogoUrl, logoStatus);
}

/** The compact rails may favor the crest over a horizontal wordmark. */
export function resolveCompetitionRailLogos(
  competitionId: number,
  dbLogoUrl: string | null,
  logoStatus?: LogoStatus | null,
): { logo: string | null; darkLogo?: string } {
  if (competitionId === 200) return { logo: BOTOLA_RAIL_BADGE.path };
  const themed = RAIL_THEMED_LOGOS[competitionId];
  if (themed) return themed;
  if (RAIL_VECTOR_LOGOS.has(competitionId))
    return { logo: `/competitions/rail/${competitionId}.svg` };
  return { logo: resolveCompetitionLogo(competitionId, dbLogoUrl, logoStatus) };
}

/**
 * Big competition-page header only. Prefers the full-resolution emblem when one
 * is registered (senior World Cup SVG); compact surfaces keep resolveCompetitionLogo.
 */
export function resolveCompetitionHeaderLogo(
  competitionId: number | null | undefined,
  dbLogoUrl: string | null,
  logoStatus?: LogoStatus | null,
  seasonYear?: number | null,
): string | null {
  if (competitionId != null && COMPETITION_LOGO_FULL[competitionId]) {
    return COMPETITION_LOGO_FULL[competitionId];
  }
  const source = resolveCompetitionLogo(competitionId, dbLogoUrl, logoStatus, seasonYear);
  return source ? (PROVIDER_HEADER_COPIES.get(source) ?? source) : null;
}
