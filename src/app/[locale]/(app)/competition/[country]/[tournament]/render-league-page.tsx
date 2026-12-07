import { BOTOLA_COMPETITION_HUB } from '@/lib/seo/botola-calendar-urls';
import { countryDirectoryPath } from '@/lib/seo/country-directory-url';
import Link from 'next/link';
import {
  canonicalCompetitionPath,
  competitionAlternates,
  competitionEditionPath,
} from '@/lib/seo/competition-canonical';
import { botolaRoundPath, BOTOLA_URL_SEASON } from '@/lib/seo/botola-round-urls';
import { competitionRoundSlugs } from '@/lib/seo/competition-rounds';
import { isCompetitionEditionIndexable } from '@/lib/seo/competition-season-indexability';
import {
  BOTOLA_SEASON_OPENER_COMPETITION_ID,
  botolaSeasonOpenerPath,
} from '@/lib/seo/botola-season-opener';
import { Suspense, type ReactNode } from 'react';
import { cacheLife } from 'next/cache';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';
import { CompetitionPage, LeagueStatsPanel } from '@/components/league/template/CompetitionPage';
import { CompetitionXI } from '@/components/league/template/PremierLeagueMatchweek';
import { DARK_LOGOS } from '@/lib/competitions/artwork';
import { countryFlagSrc } from '@/lib/logos/flag-src';
import { resolveCompetitionHeaderLogo } from '@/lib/constants/competition-logos';
import { JsonLd } from '@/components/seo/JsonLd';
import { TvListings } from '@/components/shared/TvListings';
import { verifiedLeagueTv } from '@/lib/constants/verified-tv-listings';
import { buildGraph, buildWebPage, buildBreadcrumbList } from '@/lib/seo/jsonld';
import { BASE_URL } from '@/lib/constants/site';
import { isDomesticLeague, type MegaMenuEntry } from '@/lib/constants/competitions-mega-menu';
import { getDirectoryCountry } from '@/lib/directory/country';
import { db } from '@/lib/db/client';
import { getStandings, type FixtureWithTeams } from '@/lib/db/queries';
import {
  getCompetitionById,
  getLeagueRounds,
  getCurrentRound,
  getLeagueFixtures,
  getResolvedTopScorers,
  getResolvedTopAssists,
  getCompetitionTeams,
  getLeagueStatsMeta,
} from '@/lib/db/queries/league';
import { getLeagueXIOverview } from '@/lib/db/queries/premier-league-matchweek';
import { getCompetitionCleanSheets } from '@/lib/db/queries/premier-league-clean-sheets';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { LEAGUE_TAB_HASHES, leagueTrackerHref } from '@/lib/competitions/league-navigation';
import { cacheCompetitionData } from '@/lib/competitions/cache-life';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { INTL_LOCALE, SITE_TZ } from '@/lib/utils/date';
import {
  competitionHomeCards,
  getCompetitionMatchCardLabels,
} from '@/lib/competitions/match-card-labels';
import { competitionHubDisplayName, competitionHeading } from '@/lib/competitions/display-name';
import { getLeagueCountryName } from '@/lib/constants/league-content';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { teamLabel } from '@/lib/i18n/localized-names';
import { localizeRound } from '@/lib/i18n/feed-labels';
import { matchweekNumber } from '@/lib/match/match-view';
import { mcFont } from '@/components/match/centre/font';
import { SeoBreadcrumb, type BreadcrumbSegment } from '@/components/chrome/SeoBreadcrumb';
import type { CompetitionTab } from '@/lib/seo/competition-tab-redirects';
import { CompetitionUnavailable } from './CompetitionUnavailable';
import '@/components/match/centre/match-centre.css';

export async function getCachedLeagueOverview(
  competitionId: number,
  seasonYear: number,
  finishedSeason: boolean,
) {
  'use cache';
  cacheCompetitionData(finishedSeason);
  const [standings, rounds, currentRound, fixtures, competitionTeams] = await Promise.all([
    getStandings(db, competitionId, seasonYear),
    getLeagueRounds(db, competitionId, seasonYear),
    getCurrentRound(db, competitionId, seasonYear),
    getLeagueFixtures(db, competitionId, seasonYear),
    getCompetitionTeams(db, competitionId, seasonYear),
  ]);
  return { standings, rounds, currentRound, fixtures, competitionTeams };
}

interface LeagueEdition {
  competitionId: number;
  seasonYear: number;
  locale: Locale;
  finishedSeason: boolean;
}

export async function getCachedLeagueStats({
  competitionId,
  seasonYear,
  locale,
  finishedSeason,
}: LeagueEdition) {
  'use cache';
  cacheCompetitionData(finishedSeason);
  const [topScorers, topAssists, cleanSheets, statsMeta] = await Promise.all([
    getResolvedTopScorers(db, competitionId, seasonYear, locale, 200),
    getResolvedTopAssists(db, competitionId, seasonYear, locale, 200),
    getCompetitionCleanSheets(db, competitionId, seasonYear, locale),
    getLeagueStatsMeta(db, competitionId, seasonYear),
  ]);
  return { topScorers, topAssists, cleanSheets, statsMeta };
}

async function getCachedLeagueTeamOfWeek({
  competitionId,
  seasonYear,
  locale,
  finishedSeason,
}: LeagueEdition) {
  'use cache';
  cacheCompetitionData(finishedSeason);
  const { fixtures, currentRound } = await getCachedLeagueOverview(
    competitionId,
    seasonYear,
    finishedSeason,
  );
  return getLeagueXIOverview(db, competitionId, seasonYear, fixtures, currentRound, locale);
}

export async function LeagueStats({ edition }: { edition: LeagueEdition }) {
  const { topScorers, topAssists, cleanSheets, statsMeta } = await getCachedLeagueStats(edition);
  const throughLabel = statsMeta.throughAt
    ? new Intl.DateTimeFormat(INTL_LOCALE[edition.locale], {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: SITE_TZ,
      }).format(new Date(statsMeta.throughAt))
    : null;
  return (
    <LeagueStatsPanel
      topScorers={topScorers}
      topAssists={topAssists}
      cleanSheets={cleanSheets}
      locale={edition.locale}
      playerCount={statsMeta.playerCount}
      throughLabel={throughLabel}
    />
  );
}

async function LeagueTeamOfWeek({
  edition,
  fixtures,
}: {
  edition: LeagueEdition;
  fixtures: FixtureWithTeams[];
}) {
  const league = await getCachedLeagueTeamOfWeek(edition);
  return (
    <CompetitionXI
      key={`${edition.competitionId}-${edition.seasonYear}-${league?.week.roundNumber ?? ''}`}
      league={league}
      competitionId={edition.competitionId}
      seasonYear={edition.seasonYear}
      fixtures={fixtures}
      locale={edition.locale}
    />
  );
}

async function getSiteTime() {
  'use cache';
  cacheLife('minutes');
  return Date.now();
}

export async function renderLeaguePage(
  competition: NonNullable<Awaited<ReturnType<typeof getCompetitionById>>>,
  entry: MegaMenuEntry,
  locale: Locale,
  rawLocale: string,
  seasonParam?: string,
  roundSlug?: string,
  view?: {
    section: CompetitionTab;
    anchors?: readonly string[];
    statsExtras?: ReactNode;
    fixtureList?: ReactNode;
  },
) {
  const section = view?.section;
  const requestedYear = seasonParam ? Number(seasonParam) : null;
  const roundMatch = /^(?:round-|matchday-)?(\d+)$/.exec(roundSlug ?? '');
  const requestedRound = roundMatch ? Number(roundMatch[1]) : null;
  // Independent reads (translation bundles, season snapshot and today key) run together; only the
  // league data below needs the resolved season year. This used to be six awaits in series.
  const [tBc, tL, tMenu, season, snapshotTime, homeCardLabels, country] = await Promise.all([
    getTranslations({ locale: rawLocale, namespace: 'breadcrumb' }),
    getTranslations({ locale: rawLocale, namespace: 'leaguePage' }),
    getTranslations({ locale: rawLocale, namespace: 'megaMenu' }),
    resolveCompetitionSeason(
      competition.id,
      requestedYear != null && Number.isFinite(requestedYear) ? requestedYear : null,
    ),
    getSiteTime(),
    getCompetitionMatchCardLabels(rawLocale),
    isDomesticLeague(entry) && competition.countryCode
      ? getDirectoryCountry(competition.countryCode, locale)
      : null,
  ]);
  const { seasonYear, seasons: availableSeasons, currentSeasonYear } = season;
  const logoSrc = resolveCompetitionHeaderLogo(
    competition.id,
    competition.logoUrl,
    competition.logoStatus,
  );
  const invertLogo = DARK_LOGOS.has(competition.id);
  const flag = countryFlagSrc(competition.countryCode);
  const countryName =
    getLeagueCountryName(competition.countryCode, locale) ?? country?.name ?? null;
  const countryHref = country ? countryDirectoryPath(locale, country.code) : undefined;
  const basePath = canonicalCompetitionPath(entry, locale);

  if (!seasonYear) {
    const name = competitionHubDisplayName(
      competition.id,
      competition.name,
      locale,
      tMenu.has(entry.labelKey) ? tMenu(entry.labelKey) : null,
      competition.slug,
    );
    return (
      <CompetitionUnavailable
        locale={locale}
        competitionId={competition.id}
        name={name}
        basePath={basePath}
        message={tL('comingSoon')}
        logoSrc={logoSrc}
        invertLogo={invertLogo}
        countryName={countryName}
        countryHref={countryHref}
        countryFlag={flag}
      />
    );
  }

  const finishedSeason = currentSeasonYear != null && seasonYear < currentSeasonYear;
  const edition = { competitionId: competition.id, seasonYear, locale, finishedSeason };
  const isBotola = competition.id === BOTOLA_SEASON_OPENER_COMPETITION_ID;
  const isBotolaPilot = isBotola && seasonYear === BOTOLA_URL_SEASON;
  const isBotola2 = competition.id === LEAGUE_IDS.BOTOLA_2;
  const showRoundNavigation = isBotolaPilot || isBotola2;
  const showIndexedRoundLinks =
    !showRoundNavigation && !roundSlug && (!section || section === 'fixtures');
  const [{ standings, rounds, currentRound, fixtures, competitionTeams }, seasonIndexable] =
    await Promise.all([
      getCachedLeagueOverview(competition.id, seasonYear, finishedSeason),
      showIndexedRoundLinks && isCompetitionEditionIndexable(competition.id, seasonYear),
    ]);

  const competitionName = competitionHubDisplayName(
    competition.id,
    competition.name,
    locale,
    tMenu.has(entry.labelKey) ? tMenu(entry.labelKey) : null,
    competition.slug,
  );
  const seasonLabel = formatSeasonLabel(seasonYear);

  const storedRound = rounds.find(({ roundNumber }) => roundNumber === requestedRound)?.round;
  const roundTitle =
    requestedRound == null
      ? null
      : storedRound && matchweekNumber(storedRound) == null
        ? localizeRound(storedRound, locale)
        : tL('roundNumber', { n: requestedRound });
  const editionPath = isBotolaPilot
    ? BOTOLA_COMPETITION_HUB[locale]
    : competitionEditionPath(entry, locale, seasonYear, currentSeasonYear);
  const breadcrumbs: BreadcrumbSegment[] = [
    { label: tBc('football'), href: `/${rawLocale}` },
    ...(countryName ? [{ label: countryName, href: countryHref }] : []),
    ...(section
      ? [
          { label: competitionName, href: editionPath },
          {
            label: tL(
              section === 'fixtures'
                ? 'viewFixtures'
                : section === 'standings'
                  ? 'tableTab'
                  : 'stats',
            ),
          },
        ]
      : roundTitle
        ? [{ label: competitionName, href: editionPath }, { label: roundTitle }]
        : [{ label: competitionName }]),
  ];

  const hashes = LEAGUE_TAB_HASHES[locale];
  const clubs = competitionTeams.map((team) => ({
    id: team.id,
    slug: team.slug,
    name: teamLabel(team, locale),
    logoUrl: team.logoUrl,
    countryCode: team.countryCode,
    isNational: team.isNational,
  }));
  clubs.sort(
    (first, second) => first.name.localeCompare(second.name, locale) || first.id - second.id,
  );
  const seasonLinks =
    isBotola || section
      ? Object.fromEntries(
          availableSeasons.map(({ year }) => [
            year,
            `${competitionEditionPath(entry, locale, year, currentSeasonYear)}${section ? `/${section}` : ''}`,
          ]),
        )
      : undefined;
  const pageUrl = competitionAlternates(
    entry,
    locale,
    seasonYear,
    currentSeasonYear,
    section ? `/${section}` : requestedRound == null ? '' : `/round/${requestedRound}`,
  ).canonical;
  const homeCards = competitionHomeCards(
    homeCardLabels,
    fixtures,
    competition.id,
    seasonYear,
    seasonYear === currentSeasonYear,
    snapshotTime,
  );

  const navigationRound = requestedRound ?? currentRound ?? 1;
  const indexableRounds = seasonIndexable
    ? competitionRoundSlugs(competition.id, seasonYear, {
        type: competition.type,
        rounds,
        groupLabels: [],
      }).indexable
    : null;
  const linkedRounds = isBotola2
    ? rounds.filter(({ roundNumber }) => roundNumber > 0)
    : isBotolaPilot
      ? rounds.filter(({ roundNumber }) => Math.abs(roundNumber - navigationRound) <= 1)
      : rounds.filter(({ roundNumber }) => indexableRounds?.has(String(roundNumber)));
  const calendarLabel = isBotolaPilot
    ? (await getTranslations({ locale, namespace: 'botolaClassement' }))('ctaCalendar')
    : '';
  const roundNavigation =
    linkedRounds.length > 0 || isBotolaPilot ? (
      <details className="px-4 py-2 text-sm">
        <summary className="cursor-pointer">{tL('fixturesHeading')}</summary>
        <nav
          aria-label={tL('fixturesHeading')}
          className={
            isBotolaPilot
              ? 'grid justify-items-start gap-2 pt-2'
              : 'grid grid-cols-2 justify-items-start gap-2 pt-2 sm:grid-cols-3'
          }
        >
          {isBotolaPilot && (
            <Link href={botolaSeasonOpenerPath(locale)} className="underline">
              {calendarLabel}
            </Link>
          )}
          {linkedRounds.map(({ roundNumber, round }) => (
            <Link
              key={roundNumber}
              href={
                isBotolaPilot
                  ? botolaRoundPath(locale, roundNumber)
                  : `${editionPath}/round/${roundNumber}`
              }
              prefetch={showRoundNavigation ? undefined : false}
              aria-current={requestedRound === roundNumber ? 'page' : undefined}
              className="underline"
            >
              {!showRoundNavigation && matchweekNumber(round) == null
                ? localizeRound(round, locale)
                : tL('roundNumber', { n: roundNumber })}
            </Link>
          ))}
        </nav>
      </details>
    ) : null;

  return (
    <>
      <div className={`mc ${mcFont.variable}`}>
        <div className="mc-mainarea">
          {(showRoundNavigation || roundTitle || section) && (
            <SeoBreadcrumb segments={breadcrumbs} emitJsonLd={false} compact wrap />
          )}
          <CompetitionPage
            key={pageUrl}
            locale={locale}
            competitionId={competition.id}
            competitionName={competitionName}
            logoSrc={logoSrc}
            invertLogo={invertLogo}
            countryName={countryName}
            countryHref={countryHref}
            countryFlag={flag}
            seasonYear={seasonYear}
            seasonLabel={seasonLabel}
            availableSeasons={availableSeasons}
            currentSeasonYear={currentSeasonYear}
            basePath={basePath}
            hashes={hashes}
            seasonLinks={seasonLinks}
            trackerHref={leagueTrackerHref(basePath, seasonYear)}
            sectionHrefs={{
              overview: editionPath,
              fixtures: `${editionPath}/fixtures`,
              standings: `${editionPath}/standings`,
              stats: `${editionPath}/stats`,
            }}
            fixtures={fixtures}
            standings={standings}
            rounds={rounds}
            defaultRound={requestedRound ?? currentRound ?? 1}
            initialTab={requestedRound == null ? 'overview' : 'fixtures'}
            section={section}
            sectionAnchors={view?.anchors}
            roundLinks={showIndexedRoundLinks ? roundNavigation : null}
            clubs={clubs}
            tableCaption={tL('tableCaption', {
              competition: competitionName,
              season: seasonLabel,
            })}
            homeCards={homeCards}
            stats={
              !section || section === 'stats' ? (
                <Suspense fallback={<div aria-busy="true" />}>
                  <LeagueStats edition={edition} />
                  {view?.statsExtras}
                </Suspense>
              ) : null
            }
            teamOfWeek={
              !section ? (
                <Suspense fallback={<div aria-busy="true" />}>
                  <LeagueTeamOfWeek edition={edition} fixtures={fixtures} />
                </Suspense>
              ) : null
            }
          />
          {requestedRound == null && (
            <TvListings locale={locale} listings={verifiedLeagueTv(competition.id, seasonYear)} />
          )}
          {view?.fixtureList}
          {showRoundNavigation && roundNavigation}
        </div>
      </div>
      <JsonLd
        graph={buildGraph(
          buildWebPage({
            url: pageUrl,
            name: competitionHeading(competitionName, seasonLabel),
            locale,
            baseUrl: BASE_URL,
            type: section ? 'WebPage' : 'CollectionPage',
            hasBreadcrumb: true,
          }),
          buildBreadcrumbList(breadcrumbs, pageUrl, BASE_URL),
        )}
      />
    </>
  );
}
