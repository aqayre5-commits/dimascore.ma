import { canonicalCompetitionPath } from '@/lib/seo/competition-canonical';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { Locale } from '@/lib/i18n/config';
import { type MegaMenuEntry } from '@/lib/constants/competitions-mega-menu';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import {
  getMetadataForCompetition,
  getMetadataForCompetitionSeason,
} from '@/lib/constants/tournament-metadata';
import { findCupContentBySlug, findEditionYearBySlug } from '@/lib/constants/cup-content';
import { getCachedCompetition } from '@/lib/competitions/cached-competition';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { renderCupPage } from './render-cup-page';
import { renderLeaguePage } from './render-league-page';
import { renderGenericCupPage } from './render-generic-cup-page';
import { renderDomesticCupPage } from './render-domestic-cup-page';
import { getCompetitionFormat } from '@/lib/competitions/formats';
import { GROUP_STAGE_TEMPLATE_IDS } from '@/lib/competitions/group-stage';
import { AFCON_2027_LOGO, resolveCompetitionHeaderLogo } from '@/lib/constants/competition-logos';
import { DARK_LOGOS } from '@/lib/competitions/artwork';
import { CompetitionUnavailable } from './CompetitionUnavailable';

/** Normalize the slug to a competition entry across all supported locales. */
export function resolveEntry(tournament: string): MegaMenuEntry | undefined {
  return resolveCompetitionEntry(tournament);
}

interface CompetitionContentProps {
  /** Raw (still percent-encoded) locale string from the route. */
  rawLocale: string;
  /** Raw (still percent-encoded) country slug from the route. */
  rawCountry: string;
  /** Raw (still percent-encoded) tournament slug from the route. */
  rawTournament: string;
  /** Explicit season from the /[season] route; undefined = current season. */
  season?: number;
  /** Round slug from the /round/[round] route. */
  roundSlug?: string;
  /** Standalone knockout draw, sharing the competition's rendering and edition. */
  bracket?: boolean;
}

/**
 * Single source of competition-route content: resolves the slug to a
 * competition, picks the render path (cup / league / generic-cup / coming-soon),
 * and dispatches. Reads NO request-time dynamic APIs (no searchParams), so the
 * default route (season undefined) prerenders fully static.
 */
export async function CompetitionContent({
  rawLocale,
  rawTournament,
  season,
  roundSlug,
  bracket,
}: CompetitionContentProps) {
  const typedLocale = rawLocale as Locale;
  const tournament = decodeURIComponent(rawTournament);
  const seasonParam = season != null ? String(season) : undefined;

  const entry = resolveEntry(tournament);
  const basePath = entry ? canonicalCompetitionPath(entry, typedLocale) : `/${typedLocale}`;
  const slugCupContent = findCupContentBySlug(tournament);
  let metadata = entry ? getMetadataForCompetition(entry.competitionId) : undefined;
  if (slugCupContent && entry && metadata?.type === 'cup') {
    const editionYear = findEditionYearBySlug(entry.competitionId, tournament);
    if (editionYear != null && editionYear !== metadata.editionYear) {
      const seasonMeta = getMetadataForCompetitionSeason(entry.competitionId, editionYear);
      if (seasonMeta) metadata = seasonMeta;
    }
  }

  // Group-stage tournaments (World Cup, AFCON, WAFCON, EURO, CAF club cups, women's UEFA cups,
  // qualifiers, Nations League) use the redesigned cup template when the competition has a DB
  // row. An edition slug (wafcon-2024) picks its season when no /[season] segment is given.
  if (entry && GROUP_STAGE_TEMPLATE_IDS.has(entry.competitionId)) {
    const groupComp = await getCachedCompetition(entry.competitionId);
    if (groupComp) {
      const editionYear = findEditionYearBySlug(entry.competitionId, tournament);
      return renderDomesticCupPage(
        groupComp,
        entry,
        typedLocale,
        rawLocale,
        seasonParam ?? (editionYear != null ? String(editionYear) : undefined),
        roundSlug,
        bracket,
      );
    }
  }

  // Cup-metadata path (constants-driven, e.g. WC 2026 / AFCON / WAFCON)
  if (metadata?.type === 'cup') {
    return renderCupPage(
      metadata,
      typedLocale,
      rawLocale,
      rawTournament,
      seasonParam,
      bracket ? 'knockout' : roundSlug ? 'fixtures' : 'overview',
      roundSlug,
    );
  }

  if (!entry) {
    // Slug isn't a recognized competition (not in ALL_ENTRIES or cup-content) → real 404, not a
    // 200 soft-404 shell. This covers raw DB slugs (e.g. `world-cup` vs `world-cup-2026`) and
    // garbage. Covered-but-dataless competitions (entry resolves, no DB row) still show ComingSoon.
    if (!slugCupContent) notFound();
    return (
      <ComingSoon
        locale={typedLocale}
        basePath={basePath}
        name={slugCupContent.titles[typedLocale]}
      />
    );
  }

  // Everything below the competition row needs only the competition id, which the slug already
  // gave us. Start the independent cached reads now so they overlap with the competition lookup
  // (and with each other) instead of queueing behind it. The renderers await the same memoised
  // promises (React `cache`), so nothing is fetched twice.
  const competitionPromise = getCachedCompetition(entry.competitionId);
  // Warm the request-cached edition lookup while the competition row loads.
  const requestedYear = season != null && Number.isFinite(season) ? season : null;
  void resolveCompetitionSeason(entry.competitionId, requestedYear).catch(() => {});
  const competition = await competitionPromise;
  if (!competition) {
    return <ComingSoon locale={typedLocale} basePath={basePath} entry={entry} name={tournament} />;
  }

  if (competition.type === 'League') {
    return renderLeaguePage(competition, entry, typedLocale, rawLocale, seasonParam, roundSlug);
  }

  if (competition.type === 'Cup') {
    const format = getCompetitionFormat(competition.id);
    // Domestic cups and the UEFA league-phase cups (format rows with a configured league phase:
    // CL 2, EL 3, ECL 848) use the reference template. Others stay on the generic cup page.
    if (
      format?.kind === 'domestic-cup' ||
      (format?.kind === 'league-phase-knockout' && format.leaguePhase != null)
    ) {
      return renderDomesticCupPage(
        competition,
        entry,
        typedLocale,
        rawLocale,
        seasonParam,
        roundSlug,
        bracket,
      );
    }
    return renderGenericCupPage(
      competition,
      entry,
      typedLocale,
      rawLocale,
      seasonParam,
      roundSlug,
      bracket,
    );
  }

  return <ComingSoon locale={typedLocale} basePath={basePath} entry={entry} name={tournament} />;
}

async function ComingSoon({
  locale,
  basePath,
  entry,
  name,
}: {
  locale: Locale;
  basePath: string;
  entry?: MegaMenuEntry;
  name: string;
}) {
  const [tPlaceholder, tMenu] = await Promise.all([
    getTranslations({ locale, namespace: 'placeholder' }),
    getTranslations({ locale, namespace: 'megaMenu' }),
  ]);
  const competitionId = entry?.competitionId;
  const logoSrc = resolveCompetitionHeaderLogo(competitionId, null);
  return (
    <CompetitionUnavailable
      locale={locale}
      basePath={basePath}
      competitionId={competitionId}
      logoSrc={logoSrc}
      invertLogo={
        competitionId != null && DARK_LOGOS.has(competitionId) && logoSrc !== AFCON_2027_LOGO
      }
      name={entry && tMenu.has(entry.labelKey) ? tMenu(entry.labelKey) : name.replace(/-/g, ' ')}
      message={tPlaceholder('competitionComingSoon')}
    />
  );
}
