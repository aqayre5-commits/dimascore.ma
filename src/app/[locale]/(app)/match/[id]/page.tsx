import type { Metadata } from 'next';
import { Suspense } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { QueryClient, dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { cacheLife } from 'next/cache';
import { db } from '@/lib/db/client';
import {
  getMatchDetail,
  getMatchCoverage,
  getMatchEvents,
  getMatchLineups,
  getMatchStatistics,
  getHeadToHead,
  type MatchDetail,
} from '@/lib/db/queries/match-detail';
import {
  getCompetitionResults,
  getUpcomingCompetitionFixtures,
} from '@/lib/db/queries/match-centre';
import { getStandings } from '@/lib/db/queries';
import { getMatchRelated } from '@/lib/top-matches/cached';
import { LIVE_CODES_ARRAY, matchDisplayPhase } from '@/lib/match-status';
import { buildMatchMeta, buildMatchH1, getMatchContentState } from '@/lib/seo/match-metadata';
import { summarizeH2H } from '@/lib/seo/match-narrative';
import { isMatchIndexable } from '@/lib/seo/indexable';
import { qk } from '@/lib/query-keys';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { editionYearLabel, SINGLE_YEAR_EDITION_IDS } from '@/lib/competitions/group-stage';
import { competitionHeading } from '@/lib/competitions/display-name';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { getLocalizedCompetitionName } from '@/lib/constants/competition-names-i18n';
import { resolveCompetitionLogo } from '@/lib/constants/competition-logos';
import { getTeamDisplayName } from '@/lib/utils/team-name';
import { teamHref as canonicalTeamHref } from '@/lib/team/hub-paths';
import { flagImageSrc } from '@/components/shared/Flag';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildCompetitionCoverage,
  teamEntityId,
  buildGraph,
  buildWebPage,
  buildSportsEventMatch,
  buildBreadcrumbList,
} from '@/lib/seo/jsonld';
import { buildFootballCompetitionEntity } from '@/lib/seo/competition-graph';
import { SeoBreadcrumb, type BreadcrumbSegment } from '@/components/chrome/SeoBreadcrumb';
import { isAfconU23QualifyingEdition } from '@/lib/competitions/afcon-u23-2027';
import { countryDirectoryPath } from '@/lib/seo/country-directory-url';
import { getMatchNavigation } from '@/lib/seo/match-navigation';
import { resolveVerifiedMatchVenue } from '@/lib/seo/verified-match-venues';
import { parseTrailingId } from '@/lib/seo/entity-slug';
import { buildMatchSlug, matchHref, matchPathFromSlug } from '@/lib/seo/match-slug';
import { matchOgImageAlt, matchOgImageUrl } from '@/lib/og/og-urls';
import { OG_SIZE } from '@/lib/og/og-size';
import { sameAsForCompetition } from '@/lib/constants/entity-links';
import { sameAsForSportsTeam } from '@/lib/seo/club-same-as';
import {
  formatLongMatchDate,
  formatMoroccoKickoff,
  formatShortMatchDate,
} from '@/lib/match/key-facts';
import { lineupState } from '@/lib/match/lineup-state';
import { keyMoments, matchweekNumber } from '@/lib/match/match-view';
import type { Phase, TableBase } from '@/lib/match/match-centre';
import { MatchLiveUpdater } from '@/components/match/MatchLiveUpdater';
import { MatchCentre } from '@/components/match/centre/MatchCentre';
import { MatchBoard } from '@/components/match/centre/MatchBoard';
import { mcFont } from '@/components/match/centre/font';
import type { McMatch, McTable, McTeam, McUpcoming } from '@/components/match/centre/types';
import '@/components/match/centre/match-centre.css';
import { locales, defaultLocale, type Locale } from '@/lib/i18n/config';
import { BASE_URL } from '@/lib/constants/site';

const LIVE_CODES = new Set<string>(LIVE_CODES_ARRAY);

interface PageProps {
  params: Promise<{ locale: string; id: string }>;
}

async function getMatchCompetitionName(match: MatchDetail, locale: string) {
  if (isAfconU23QualifyingEdition(match.competition.id, match.seasonYear)) {
    const t = await getTranslations({ locale, namespace: 'megaMenu' });
    return t('afconU23Qualifiers');
  }
  return getLocalizedCompetitionName(match.competition, locale);
}

function parseFixtureId(raw: string): number | null {
  // Accepts both the legacy bare id ("1570386") and the slug+id form
  // ("real-betis-getafe-1570386") — resolution is always by the trailing id.
  // Upper bound caps pathological inputs before they hit the DB (API-Football ids are <10M today).
  const id = parseTrailingId(raw);
  return id != null && id > 0 && id < 2_000_000_000 ? id : null;
}

async function getCachedMatch(fixtureId: number) {
  'use cache';
  cacheLife('match');
  const match = await getMatchDetail(db, fixtureId);
  return match ? { match, asOf: Date.now() } : null;
}

async function getCachedMatchBook(
  fixtureId: number,
  competitionId: number,
  seasonYear: number,
  revisions: { score: number; events: number },
  started: boolean,
) {
  'use cache';
  cacheLife('match');
  const [coverage, events, lineups] = await Promise.all([
    getMatchCoverage(db, competitionId, seasonYear),
    started ? getMatchEvents(db, fixtureId, revisions.score) : null,
    getMatchLineups(db, fixtureId),
  ]);
  return { coverage, events, lineups };
}

async function getCachedPanels(
  fixtureId: number,
  competitionId: number,
  seasonYear: number,
  homeTeamId: number,
  awayTeamId: number,
  kickoffIso: string,
  started: boolean,
) {
  'use cache';
  cacheLife('match');
  const hasTeams = homeTeamId > 0 && awayTeamId > 0;
  const [teamStats, standings, upcoming, results, meetings] = await Promise.all([
    started ? getMatchStatistics(db, fixtureId) : null,
    hasTeams ? getStandings(db, competitionId, seasonYear) : [],
    hasTeams
      ? getMatchRelated(fixtureId, competitionId, homeTeamId, awayTeamId)
      : getUpcomingCompetitionFixtures(db, competitionId, fixtureId),
    hasTeams ? getCompetitionResults(db, competitionId, seasonYear) : [],
    hasTeams ? getHeadToHead(db, homeTeamId, awayTeamId, fixtureId, new Date(kickoffIso)) : [],
  ]);

  const group = standings.find(
    (row) => row.teamId === homeTeamId || row.teamId === awayTeamId,
  )?.groupLabel;
  const groupRows =
    group != null
      ? standings
          .filter((row) => row.groupLabel === group && row.teamId != null)
          .sort((a, b) => a.rank - b.rank)
      : [];
  const groupIds = new Set(groupRows.map((row) => row.teamId as number));
  const inGroup = (row: { homeTeamId: number; awayTeamId: number }) =>
    groupIds.has(row.homeTeamId) && groupIds.has(row.awayTeamId);

  return {
    upcoming,
    table: groupRows.length
      ? {
          rows: groupRows,
          results: results.filter((row) => !row.live && inGroup(row)),
          live: results.filter((row) => row.live && inGroup(row)),
        }
      : null,
    teamStats,
    h2h: summarizeH2H(meetings, homeTeamId, awayTeamId),
  };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, id: rawId } = await params;
  const fixtureId = parseFixtureId(decodeURIComponent(rawId));
  // Unknown match → noindex. Middleware returns the real 404 (or 503 if the DB is down) before
  // this runs; the body still notFound()s so a request that skips middleware gets the 404 UI.
  if (!fixtureId) return { title: 'Match | DimaScore', robots: { index: false, follow: false } };

  const data = await getCachedMatch(fixtureId);
  if (!data) return { title: 'Match | DimaScore', robots: { index: false, follow: false } };
  const { match } = data;

  const home = getTeamDisplayName(match.homeTeam, locale);
  const away = getTeamDisplayName(match.awayTeam, locale);
  const typedLocale = locale as Locale;
  const isBotola = match.competition.id === LEAGUE_IDS.BOTOLA_PRO_1;
  const state = getMatchContentState(match.statusCode, match.homeScore, match.awayScore);
  const [compName, book, indexable] = await Promise.all([
    getMatchCompetitionName(match, locale),
    state === 'finished' && match.homeScore != null && match.awayScore != null
      ? getCachedMatchBook(
          fixtureId,
          match.competition.id,
          match.seasonYear,
          { score: match.scoreRevision, events: match.eventsRevision },
          true,
        )
      : null,
    // Keep the same index policy as the sitemap.
    isMatchIndexable(db, fixtureId, match.competition.id),
  ]);

  const coverage = {
    matchweek:
      isBotola || match.competition.type === 'League' ? matchweekNumber(match.round) : null,
    kickoffLabel:
      state === 'upcoming' ? formatMoroccoKickoff(match.kickoffAt, typedLocale) : undefined,
    hasLineups: lineupState(book?.lineups) !== 'none',
    hasKeyEvents: book?.events ? keyMoments(book.events, 1).length > 0 : false,
    homePenalties: match.statusCode.toUpperCase() === 'PEN' ? match.homeScorePen : null,
    awayPenalties: match.statusCode.toUpperCase() === 'PEN' ? match.awayScorePen : null,
  };
  const { title, description } = buildMatchMeta({
    home,
    away,
    competition: compName,
    locale,
    state,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    dateLabel: formatShortMatchDate(match.kickoffAt, typedLocale),
    dateLabelLong: formatLongMatchDate(match.kickoffAt, typedLocale, isBotola ? 'long' : 'short'),
    ...(isBotola ? { botola: coverage } : { coverage }),
  });
  // Slug+ID canonical (Latin, identical across locales); the bare-id request 308s to this.
  const matchSlug = buildMatchSlug(match.homeTeam?.slug, match.awayTeam?.slug, fixtureId);
  const canonical = `${BASE_URL}${matchPathFromSlug(locale, matchSlug)}`;

  return {
    title,
    description,
    robots: { index: indexable, follow: true },
    alternates: {
      canonical,
      languages: {
        ...Object.fromEntries(
          locales.map((l) => [l, `${BASE_URL}${matchPathFromSlug(l, matchSlug)}`]),
        ),
        'x-default': `${BASE_URL}${matchPathFromSlug(defaultLocale, matchSlug)}`,
      },
    },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: 'DimaScore',
      locale: locale === 'ar' ? 'ar_MA' : locale === 'fr' ? 'fr_MA' : 'en_US',
      type: 'website',
      // Set explicitly (instead of the file convention's static alt) so the alt is in the page
      // language. Same URL as the opengraph-image route; twitter:image is filled from it.
      images: [
        {
          url: matchOgImageUrl(BASE_URL, locale, matchSlug),
          width: OG_SIZE.width,
          height: OG_SIZE.height,
          type: 'image/png',
          alt: matchOgImageAlt(home, away, locale),
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function MatchDetailPage({ params }: PageProps) {
  const { locale, id: rawId } = await params;
  setRequestLocale(locale);
  const fixtureId = parseFixtureId(decodeURIComponent(rawId));
  if (!fixtureId) notFound();

  const data = await getCachedMatch(fixtureId);
  if (!data) notFound();
  const { match } = data;
  const typedLocale = locale as Locale;

  // Canonical slug+ID URL; 308 the legacy bare-id (or any stale name-part) to it. Resolution was
  // by the trailing ID, so the page still renders the right match regardless of the name-part.
  const matchSlug = buildMatchSlug(match.homeTeam?.slug, match.awayTeam?.slug, fixtureId);
  const matchPath = matchPathFromSlug(locale, matchSlug);
  if (decodeURIComponent(rawId) !== decodeURIComponent(matchPath.split('/').at(-1)!)) {
    permanentRedirect(matchPath);
  }

  const homeTeamId = match.homeTeam?.id ?? -1;
  const awayTeamId = match.awayTeam?.id ?? -1;
  const isLive = LIVE_CODES.has(match.statusCode);
  const nowMs = data.asOf;
  const bcp = typedLocale === 'ar' ? 'ar-MA' : typedLocale === 'en' ? 'en-GB' : 'fr-MA';

  const home = getTeamDisplayName(match.homeTeam, typedLocale);
  const away = getTeamDisplayName(match.awayTeam, typedLocale);
  const teamHref = (team: { slug: string; isNational?: boolean | null } | null | undefined) =>
    team?.slug ? canonicalTeamHref(typedLocale, team) : null;

  const phase: Phase = matchDisplayPhase(match.statusCode, {
    home: match.homeScore,
    away: match.awayScore,
  });

  const [{ coverage, events, lineups }, compName, navigation, tBreadcrumb] = await Promise.all([
    getCachedMatchBook(
      fixtureId,
      match.competition.id,
      match.seasonYear,
      { score: match.scoreRevision, events: match.eventsRevision },
      phase !== 'upcoming',
    ),
    getMatchCompetitionName(match, typedLocale),
    getMatchNavigation(match, typedLocale),
    getTranslations({ locale: typedLocale, namespace: 'breadcrumb' }),
  ]);

  const matchId = String(fixtureId);
  const queryClient = new QueryClient();
  if (events) {
    queryClient.setQueryData(
      qk.matchEvents(matchId, match.scoreRevision, match.eventsRevision),
      events,
    );
  }
  queryClient.setQueryData(qk.matchLineups(matchId), lineups);

  const { competitionHref, editionHref, entry, roundHref, roundKey, roundLabel, country } =
    navigation;
  const breadcrumbs: BreadcrumbSegment[] = [
    { label: tBreadcrumb('football'), href: `/${typedLocale}` },
  ];
  if (country) {
    breadcrumbs.push({
      label: country.name,
      href: countryDirectoryPath(typedLocale, country.code),
    });
  }
  breadcrumbs.push({ label: compName, href: competitionHref ?? undefined });
  if (roundLabel) breadcrumbs.push({ label: roundLabel, href: roundHref });
  breadcrumbs.push({ label: `${home} – ${away}` });
  const pageUrl = `${BASE_URL}${matchPath}`;

  const matchH1 = buildMatchH1({
    home,
    away,
    competition: compName,
    locale: typedLocale,
    state: getMatchContentState(match.statusCode, match.homeScore, match.awayScore),
    homeScore: match.homeScore,
    awayScore: match.awayScore,
  });

  const team = (tm: typeof match.homeTeam, id: number, name: string): McTeam => ({
    id,
    name,
    href: teamHref(tm),
    logo: tm ? flagImageSrc({ ...tm, logoStatus: tm.logoStatus }) : null,
    logoStatus: tm?.logoStatus ?? null,
    code: tm?.code ?? null,
    primary: tm?.primaryColor ?? null,
    secondary: tm?.secondaryColor ?? null,
  });
  const venue = resolveVerifiedMatchVenue(match, typedLocale);
  const address = venue?.address;
  const view: McMatch = {
    competitionId: match.competition.id,
    seasonYear: match.seasonYear,
    id: fixtureId,
    locale: typedLocale,
    bcp,
    h1: matchH1,
    coverage,
    phase,
    statusCode: match.statusCode,
    minute: match.minute,
    extraMinute: match.extraMinute,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    homeScoreHt: match.homeScoreHt,
    awayScoreHt: match.awayScoreHt,
    homeScorePen: match.homeScorePen,
    awayScorePen: match.awayScorePen,
    kickoffIso: match.kickoffAt.toISOString(),
    venue: venue?.name ?? match.venue?.name ?? null,
    venueAddress: address
      ? `${address.streetAddress}, ${address.addressLocality} ${address.postalCode}`
      : null,
    competition: {
      id: match.competition.id,
      name: compName,
      href: competitionHref,
      logo: resolveCompetitionLogo(
        match.competition.id,
        match.competition.logoUrl,
        match.competition.logoStatus,
        match.seasonYear,
      ),
    },
    roundLabel,
    roundHref,
    home: team(match.homeTeam, homeTeamId, home),
    away: team(match.awayTeam, awayTeamId, away),
  };

  const competitionSameAs = sameAsForCompetition(match.competition.id);
  const competitionEntity = entry
    ? buildFootballCompetitionEntity({
        entry,
        locale: typedLocale,
        name: compName,
        league: match.competition.type === 'League',
        country: country
          ? {
              name: country.name,
              url: new URL(countryDirectoryPath(typedLocale, country.code), BASE_URL).href,
            }
          : undefined,
      })
    : null;
  const editionCoverage =
    competitionEntity && editionHref
      ? buildCompetitionCoverage({
          baseUrl: BASE_URL,
          locale: typedLocale,
          competitionId: match.competition.id,
          seasonYear: match.seasonYear,
          editionName: competitionHeading(
            compName,
            SINGLE_YEAR_EDITION_IDS.has(match.competition.id)
              ? editionYearLabel(match.competition.id, match.seasonYear)
              : formatSeasonLabel(match.seasonYear),
          ),
          editionHref,
          round:
            roundHref && roundLabel && roundKey
              ? { key: roundKey, name: roundLabel, href: roundHref }
              : undefined,
        })
      : null;
  const teamMentions = [
    { team: match.homeTeam, display: view.home },
    { team: match.awayTeam, display: view.away },
  ].flatMap(({ team, display }) => {
    const id = teamEntityId(BASE_URL, team);
    return id && display.href
      ? [
          {
            '@type': 'SportsTeam',
            '@id': id,
            name: display.name,
            url: new URL(display.href, BASE_URL).href,
          },
        ]
      : [];
  });
  const matchEvent =
    match.homeTeam && match.awayTeam
      ? buildSportsEventMatch({
          url: pageUrl,
          entityId: `${BASE_URL}/#match-${fixtureId}`,
          name: matchH1,
          locale: typedLocale,
          homeName: home,
          awayName: away,
          homeTeamEntityId: teamEntityId(BASE_URL, match.homeTeam),
          awayTeamEntityId: teamEntityId(BASE_URL, match.awayTeam),
          homeUrl: view.home.href ? new URL(view.home.href, BASE_URL).href : null,
          awayUrl: view.away.href ? new URL(view.away.href, BASE_URL).href : null,
          image: matchOgImageUrl(BASE_URL, typedLocale, matchSlug),
          homeLogo: match.homeTeam ? flagImageSrc(match.homeTeam) : null,
          awayLogo: match.awayTeam ? flagImageSrc(match.awayTeam) : null,
          kickoffAt: match.kickoffAt,
          statusCode: match.statusCode,
          venue,
          competitionEntityId: competitionEntity?.['@id'],
          homeSameAs: sameAsForSportsTeam(match.homeTeam, typedLocale),
          awaySameAs: sameAsForSportsTeam(match.awayTeam, typedLocale),
        })
      : null;
  const pageContent = (
    <>
      <JsonLd
        graph={buildGraph(
          buildWebPage({
            url: pageUrl,
            name: `${home} - ${away} — ${compName}`,
            locale: typedLocale,
            baseUrl: BASE_URL,
            hasBreadcrumb: true,
            collectionId: editionCoverage?.collectionId,
            mainEntityId: matchEvent?.['@id'],
            mentions: teamMentions,
            about: competitionEntity
              ? { '@id': competitionEntity['@id'] }
              : {
                  '@type': 'Thing',
                  name: compName,
                  ...(competitionHref ? { url: `${BASE_URL}${competitionHref}` } : {}),
                  ...(competitionSameAs?.length ? { sameAs: competitionSameAs } : {}),
                },
          }),
          matchEvent,
          competitionEntity,
          editionCoverage?.season,
          editionCoverage?.round,
          buildBreadcrumbList(breadcrumbs, pageUrl, BASE_URL),
        )}
      />
      {/* Edge cache TTL input (cf/edge-cache-policy.ts): status and kick-off already loaded above. */}
      <div
        className={`mc ${mcFont.variable}`}
        data-edge-status={match.statusCode}
        data-edge-ko={Math.floor(match.kickoffAt.getTime() / 1000)}
      >
        <div className="mc-mainarea">
          <SeoBreadcrumb segments={breadcrumbs} emitJsonLd={false} compact wrap />
          <div className="mc-page">
            <MatchBoard match={view} />
          </div>
          <Suspense fallback={null}>
            <MatchPanels match={view} />
          </Suspense>
        </div>
      </div>
    </>
  );

  const body = (
    <MatchLiveUpdater
      fixtureId={match.id}
      initialLiveRevision={match.liveRevision}
      initialScoreRevision={match.scoreRevision}
      initialEventsRevision={match.eventsRevision}
      initialHomePenalties={match.homeScorePen}
      initialAwayPenalties={match.awayScorePen}
      observe={
        isLive ||
        (match.kickoffAt.getTime() > nowMs - 4 * 60 * 60_000 &&
          match.kickoffAt.getTime() < nowMs + 2 * 60 * 60_000)
      }
      initialStatus={match.statusCode}
      initialHomeScore={match.homeScore}
      initialAwayScore={match.awayScore}
      initialMinute={match.minute}
      initialExtraMinute={match.extraMinute}
    >
      {pageContent}
    </MatchLiveUpdater>
  );

  return <HydrationBoundary state={dehydrate(queryClient)}>{body}</HydrationBoundary>;
}

async function MatchPanels({ match }: { match: McMatch }) {
  const data = await getCachedPanels(
    match.id,
    match.competitionId,
    match.seasonYear,
    match.home.id,
    match.away.id,
    match.kickoffIso,
    match.phase !== 'upcoming',
  );
  const typedLocale = match.locale;
  const teamHref = (team: { slug: string; isNational?: boolean | null } | null | undefined) =>
    team?.slug ? canonicalTeamHref(typedLocale, team) : null;
  const upcoming: McUpcoming[] = data.upcoming.map((f) => {
    return {
      id: f.id,
      href: matchHref(typedLocale, { id: f.id, homeSlug: f.home?.slug, awaySlug: f.away?.slug }),
      iso: new Date(f.kickoffAt).toISOString(),
      home: {
        name: getTeamDisplayName(f.home, typedLocale),
        logo: f.home ? flagImageSrc(f.home) : null,
      },
      away: {
        name: getTeamDisplayName(f.away, typedLocale),
        logo: f.away ? flagImageSrc(f.away) : null,
      },
    };
  });

  const table: McTable | null = data.table
    ? {
        standings: data.table.rows,
        base: data.table.rows.map(
          (r): TableBase => ({
            teamId: r.teamId as number,
            name: getTeamDisplayName(r.team, typedLocale),
            logo: r.team ? flagImageSrc(r.team) : null,
            href: teamHref(r.team),
            rank: r.rank,
            played: r.played,
            goalDiff: r.goalDiff ?? (r.goalsFor ?? 0) - (r.goalsAgainst ?? 0),
            points: r.points,
          }),
        ),
        results: data.table.results,
        live: data.table.live,
      }
    : null;

  const queryClient = new QueryClient();
  if (data.teamStats) {
    queryClient.setQueryData(qk.matchStats(String(match.id)), { teamStats: data.teamStats });
  }
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <MatchCentre
        match={match}
        upcoming={upcoming}
        table={table}
        h2h={data.h2h}
        headerAlreadyRendered
      />
    </HydrationBoundary>
  );
}
