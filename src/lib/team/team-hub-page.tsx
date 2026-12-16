import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import { cacheLife } from 'next/cache';
import { notFound, permanentRedirect } from 'next/navigation';
import { buildBotolaTeamMeta, buildTeamMeta } from '@/lib/seo/hub-metadata';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';
import {
  isMoroccoMatchesIndexingTarget,
  isTeamIndexable,
  MOROCCO_MATCHES_INDEX_LOCALE,
} from '@/lib/seo/indexable';
import { locales, defaultLocale, type Locale } from '@/lib/i18n/config';
import type { BreadcrumbSegment } from '@/components/chrome/SeoBreadcrumb';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  clubTeamEntityId,
  buildGraph,
  buildWebPage,
  buildSportsTeam,
  buildBreadcrumbList,
  competitionEntityId,
  playerEntityId,
} from '@/lib/seo/jsonld';
import { sameAsForSportsTeam } from '@/lib/seo/club-same-as';
import { db } from '@/lib/db/client';
import { getTeamBySlug } from '@/lib/db/queries/team';
import { getVerifiedClubSquadIds } from '@/lib/db/queries/player-club';
import { getDirectoryCountry } from '@/lib/directory/country';
import { nationalFlagCountry } from '@/lib/logos/flag-src';
import { countryDirectoryPath } from '@/lib/seo/country-directory-url';
import { BASE_URL } from '@/lib/constants/site';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { getCurrentBotolaClubIds } from '@/lib/competitions/botola-clubs';
import { playerHref } from '@/lib/seo/person-paths';
import { getTeamDisplayName } from '@/lib/utils/team-name';
import { loadTeamHub, type TeamHubData } from '@/lib/team/load-team-hub';
import { clubCountryCode } from '@/lib/team/club-countries';
import { hubPath, teamHubKind, type HubKind, type HubTab } from '@/lib/team/hub-paths';
import { TeamHub } from '@/components/team-hub/TeamHub';
import { resolveTeamMatchFilters, type TeamMatchSearchParams } from '@/lib/team/match-filters';
import { mcFont } from '@/components/match/centre/font';
import '@/components/match/centre/match-centre.css';

export type TeamHubRoute = { kind: HubKind; tab: HubTab };

const baseUrl = BASE_URL;

export async function getCachedTeam(teamSlug: string) {
  'use cache';
  cacheLife('minutes');
  return getTeamBySlug(db, teamSlug);
}

async function getCachedVerifiedClubSquadIds(teamId: number, playerIds: number[]) {
  'use cache';
  cacheLife('minutes');
  return getVerifiedClubSquadIds(db, teamId, playerIds);
}

export function tabHasContent(data: TeamHubData, tab: HubTab): boolean {
  if (tab === 'overview') return true;
  if (tab === 'transfers') return data.populated.transfers && !data.team.isNational;
  return data.populated[tab];
}

/** Localised path of each tab that has content. */
export function tabPathsOf(
  locale: Locale,
  kind: HubKind,
  data: TeamHubData,
): Partial<Record<HubTab, string>> {
  const out: Partial<Record<HubTab, string>> = {};
  for (const tab of ['overview', 'matches', 'squad', 'stats', 'transfers'] as const)
    if (tabHasContent(data, tab))
      out[tab] = hubPath(locale, kind, data.team.slug, tab, data.team.countryCode);
  return out;
}

// ── Metadata ──

export async function teamHubMetadata(
  locale: string,
  teamSlug: string,
  route: TeamHubRoute,
): Promise<Metadata> {
  const typedLocale = locale as Locale;
  const team = await getCachedTeam(teamSlug);

  // Unknown team → noindex. Middleware returns the real 404 (or 503 if the DB is down) before
  // this runs; the body still notFound()s so a request that skips middleware gets the 404 UI.
  if (!team) return { title: 'Team | DimaScore', robots: { index: false, follow: false } };

  const kind = teamHubKind(team);
  const name = getTeamDisplayName({ ...team, isNational: kind === 'national' }, typedLocale);
  // Data-gate: only index teams with real data (fixtures / squad / standings). Mirrors
  // teamIndexableSitemapCondition so the page and sitemap agree.
  const { tab } = route;
  const moroccoMatchesTab = isMoroccoMatchesIndexingTarget(team, MOROCCO_MATCHES_INDEX_LOCALE, tab);
  const countryCode = clubCountryCode(team.id, team.countryCode);
  const [indexable, botolaClubIds, tTab] = await Promise.all([
    tab === 'overview' || (moroccoMatchesTab && typedLocale === MOROCCO_MATCHES_INDEX_LOCALE)
      ? isTeamIndexable(db, team.id)
      : false,
    kind === 'club' && tab === 'overview' && (countryCode == null || countryCode === 'MA')
      ? getCurrentBotolaClubIds()
      : null,
    getTranslations({ locale, namespace: 'teamHub' }),
  ]);
  const botolaData = botolaClubIds?.includes(team.id)
    ? await loadTeamHub(team.slug, typedLocale)
    : null;
  const meta = botolaData
    ? buildBotolaTeamMeta({
        team: name,
        locale: typedLocale,
        squad: botolaData.populated.squad,
        standings:
          botolaData.standings?.competitionId === LEAGUE_IDS.BOTOLA_PRO_1 &&
          botolaData.standings.rows.some((row) => row.teamId === team.id),
      })
    : buildTeamMeta({ team: name, locale });
  const { description } = meta;
  const title = tab === 'overview' ? meta.title : `${tTab(tab)} · ${meta.title}`;
  const urlFor = (loc: Locale) =>
    `${baseUrl}${hubPath(loc, kind, team.slug, tab, team.countryCode)}`;
  // Canonical uses the resolved stored slug (not the requested one) so a soft-rendered variant
  // still declares the true URL — the SEO consolidation signal, alongside the self-heal redirect.
  const pageUrl = urlFor(typedLocale);

  // The sitemap lists the Arabic Morocco Matches page alone. Its translations are noindex.
  const languages: Record<string, string> = {};
  if (!moroccoMatchesTab) {
    for (const loc of locales) {
      languages[loc] = urlFor(loc);
    }
    languages['x-default'] = urlFor(defaultLocale);
  }

  return {
    title: botolaData ? `${title} | DimaScore` : title,
    description,
    alternates: { canonical: pageUrl, languages },
    robots: { index: indexable, follow: true },
    openGraph: {
      title,
      description,
      url: pageUrl,
      siteName: 'DimaScore',
      locale: typedLocale === 'fr' ? 'fr_FR' : typedLocale === 'ar' ? 'ar_MA' : 'en_US',
      type: 'website',
      images: [DEFAULT_SHARE_IMAGE],
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}

// ── Page ──

export async function TeamHubPage({
  locale,
  teamSlug,
  route,
  searchParams,
}: {
  locale: string;
  teamSlug: string;
  route: TeamHubRoute;
  searchParams?: Promise<TeamMatchSearchParams>;
}): Promise<ReactElement> {
  setRequestLocale(locale);
  const typedLocale = locale as Locale;

  const [data, tBc] = await Promise.all([
    loadTeamHub(teamSlug, typedLocale),
    getTranslations({ locale, namespace: 'breadcrumb' }),
  ]);
  if (!data) notFound();
  const { team } = data;
  // The request gate handles aliases before streaming. Keep the canonical check as a fallback.
  const kind: HubKind = team.isNational ? 'national' : 'club';
  const tabNow = route.tab;
  const canonicalPath = hubPath(typedLocale, kind, team.slug, tabNow, team.countryCode);
  if (!tabHasContent(data, tabNow)) notFound();
  if (team.slug !== teamSlug || route.kind !== kind) permanentRedirect(canonicalPath);
  const tabPaths = tabPathsOf(typedLocale, kind, data);
  const matchFilters =
    kind === 'club' && tabNow === 'matches'
      ? resolveTeamMatchFilters(data.fixtures, await searchParams)
      : undefined;
  const countryCode = team.isNational
    ? nationalFlagCountry(team.id, true, team.countryCode)
    : clubCountryCode(team.id, team.countryCode);
  // The Squad tab renders only players grouped under its recognized positions.
  const squad =
    kind === 'club' && tabNow === 'squad'
      ? data.squad.filter((player) => player.position && player.slug && player.name.trim())
      : [];
  const [country, verifiedPlayerIds] = await Promise.all([
    countryCode ? getDirectoryCountry(countryCode, typedLocale) : null,
    squad.length
      ? getCachedVerifiedClubSquadIds(
          team.id,
          squad.map((player) => player.id),
        ).catch(() => [])
      : [],
  ]);
  const verified = new Set(verifiedPlayerIds);
  const athletes = squad
    .filter((player) => verified.has(player.id))
    .map((player) => ({
      entityId: playerEntityId(baseUrl, player.id),
      name: player.name,
      url: `${baseUrl}${playerHref(typedLocale, player.slug)}`,
    }));
  const countryLink = country
    ? { label: country.name, href: countryDirectoryPath(typedLocale, country.code) }
    : undefined;

  const breadcrumbs: BreadcrumbSegment[] = [{ label: tBc('football'), href: `/${locale}` }];
  const crumbComp =
    data.competitions.find((c) => c.id === data.primaryCompetitionId) ?? data.competitions[0];
  if (countryLink) breadcrumbs.push(countryLink);
  else if (crumbComp)
    breadcrumbs.push({ label: crumbComp.name, href: crumbComp.href ?? undefined });
  breadcrumbs.push({ label: team.name });
  const pageUrl = `${baseUrl}${canonicalPath}`;

  return (
    <>
      <JsonLd
        graph={buildGraph(
          buildWebPage({
            url: pageUrl,
            name: team.name,
            locale: typedLocale,
            baseUrl,
            hasBreadcrumb: true,
            primaryImage: team.logoUrl,
          }),
          buildSportsTeam({
            url: `${baseUrl}${hubPath(typedLocale, kind, team.slug, 'overview', team.countryCode)}`,
            entityId: clubTeamEntityId(baseUrl, team),
            name: team.name,
            logo: team.logoUrl,
            competitionName: crumbComp?.name ?? null,
            competitionEntityId:
              kind === 'club' && crumbComp?.id === LEAGUE_IDS.BOTOLA_PRO_1
                ? competitionEntityId(baseUrl, crumbComp.id)
                : undefined,
            sameAs: sameAsForSportsTeam(team, typedLocale),
            athletes,
          }),
          buildBreadcrumbList(breadcrumbs, pageUrl, baseUrl),
        )}
      />
      <div className={`mc ${mcFont.variable}`}>
        <div className="mc-mainarea">
          <TeamHub
            data={data}
            locale={typedLocale}
            initialTab={tabNow}
            initialMatchFilters={matchFilters}
            tabPaths={tabPaths}
            countryLink={countryLink}
          />
        </div>
      </div>
    </>
  );
}
