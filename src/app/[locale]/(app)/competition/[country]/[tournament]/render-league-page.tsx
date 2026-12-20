import { competitionCalendarPath } from '@/lib/seo/competition-extra-sections';
import { hasCalendarFixtures } from '@/lib/seo/competition-calendar-policy';
import { countryDirectoryPath } from '@/lib/seo/country-directory-url';
import {
  canonicalCompetitionPath,
  competitionAlternates,
  competitionEditionPath,
} from '@/lib/seo/competition-canonical';
import { BOTOLA_URL_SEASON, botolaRoundPath } from '@/lib/seo/botola-round-urls';
import {
  BOTOLA_SEASON_OPENER_COMPETITION_ID,
  botolaSeasonOpenerPath,
} from '@/lib/seo/botola-season-opener';
import { Suspense, type ReactNode } from 'react';
import { cacheLife } from 'next/cache';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';
import {
  botolaPageContent,
  botolaRoundStageLabel,
  botolaSectionContent,
} from '@/lib/competitions/botola-page-content';
import { CompetitionPage, LeagueStatsPanel } from '@/components/league/template/CompetitionPage';
import { CompetitionXI } from '@/components/league/template/PremierLeagueMatchweek';
import { DARK_LOGOS } from '@/lib/competitions/artwork';
import { countryFlagSrc } from '@/lib/logos/flag-src';
import { resolveCompetitionHeaderLogo } from '@/lib/constants/competition-logos';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildCompetitionCoverage,
  buildGraph,
  buildWebPage,
  buildBreadcrumbList,
  buildFixtureItemList,
  buildStandingsItemList,
  clubTeamEntityId,
  buildPlayerRankingItemList,
  playerEntityId,
} from '@/lib/seo/jsonld';
import { buildFootballCompetitionEntity } from '@/lib/seo/competition-graph';
import {
  groupFixturesByDay,
  listedRoundFixtures,
  standingsRowsForGroup,
  standingsForSplit,
  uniqueGroups,
  PLAYER_RANKING_INITIAL_LIMIT,
} from '@/lib/competitions/template-model';
import { teamHref } from '@/lib/team/hub-paths';
import { getTeamDisplayName } from '@/lib/utils/team-name';
import {
  isConfirmedArchivedBotolaStandings,
  isConfirmedArchivedLeagueStandings,
  isConfirmedProviderStandings,
} from '@/lib/standings/provider-snapshot';
import { playerHref } from '@/lib/seo/person-paths';
import { matchHref } from '@/lib/seo/match-slug';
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
  getLeaguePlayerLeaders,
  getCompetitionTeams,
  getLeagueStatsMeta,
} from '@/lib/db/queries/league';
import { getLeagueXIOverview } from '@/lib/db/queries/premier-league-matchweek';
import { getCompetitionCleanSheets } from '@/lib/db/queries/premier-league-clean-sheets';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { LEAGUE_TAB_HASHES, leagueTrackerHref } from '@/lib/competitions/league-navigation';
import { MATCHWEEK_QUERY_PARAM } from '@/lib/competitions/matchweek-query';
import { botolaTrackerPath } from '@/lib/seo/botola-tracker-paths';
import { cacheCompetitionData } from '@/lib/competitions/cache-life';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { INTL_LOCALE, SITE_TZ } from '@/lib/utils/date';
import {
  competitionHomeCards,
  getCompetitionMatchCardLabels,
} from '@/lib/competitions/match-card-labels';
import { competitionHubDisplayName, competitionHeading } from '@/lib/competitions/display-name';
import { getLeagueCountryName } from '@/lib/constants/league-content';
import { regionalLeagueContent } from '@/lib/seo/regional-league-content';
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
  const [scorers, assists, cleanSheets, statsMeta] = await Promise.all([
    getLeaguePlayerLeaders(db, competitionId, seasonYear, locale, 200, 'goals'),
    getLeaguePlayerLeaders(db, competitionId, seasonYear, locale, 200, 'assists'),
    getCompetitionCleanSheets(db, competitionId, seasonYear, locale),
    getLeagueStatsMeta(db, competitionId, seasonYear),
  ]);
  return {
    topScorers: scorers.rows,
    topAssists: assists.rows,
    leaderSources: { goals: scorers.source, assists: assists.source },
    cleanSheets,
    statsMeta,
  };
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

export async function LeagueStats({
  edition,
  statsPageUrl,
  renderCollapsedScorerRows,
}: {
  edition: LeagueEdition;
  statsPageUrl?: string;
  renderCollapsedScorerRows: boolean;
}) {
  const { topScorers, topAssists, cleanSheets, statsMeta, leaderSources } =
    await getCachedLeagueStats(edition);
  const throughLabel = statsMeta.throughAt
    ? new Intl.DateTimeFormat(INTL_LOCALE[edition.locale], {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: SITE_TZ,
      }).format(new Date(statsMeta.throughAt))
    : null;
  const t =
    statsPageUrl && topScorers.length
      ? await getTranslations({ locale: edition.locale, namespace: 'leaguePage' })
      : null;
  const list =
    statsPageUrl && t
      ? buildPlayerRankingItemList(
          statsPageUrl,
          t('topScorers'),
          topScorers.slice(0, PLAYER_RANKING_INITIAL_LIMIT).map((row) => {
            const url = BASE_URL + playerHref(edition.locale, row.playerSlug);
            return {
              name: row.playerName,
              url,
              entityId: playerEntityId(BASE_URL, row.playerId),
            };
          }),
        )
      : null;
  return (
    <>
      {list && <JsonLd graph={buildGraph(list)} />}
      <LeagueStatsPanel
        topScorers={topScorers}
        topAssists={topAssists}
        cleanSheets={cleanSheets}
        locale={edition.locale}
        playerCount={statsMeta.playerCount}
        throughLabel={throughLabel}
        leaderSources={statsPageUrl ? leaderSources : undefined}
        renderCollapsedScorerRows={renderCollapsedScorerRows && topScorers.length > 0}
        linkClubs={Boolean(statsPageUrl) || edition.competitionId === LEAGUE_IDS.BOTOLA_PRO_1}
        showMetricHeading={
          edition.competitionId === LEAGUE_IDS.BOTOLA_PRO_1 ||
          Boolean(statsPageUrl && topScorers.length)
        }
      />
    </>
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
    selectedMatchweek?: number;
    anchors?: readonly string[];
    statsExtras?: ReactNode;
    heading?: string;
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
  const isBotolaArchive = isBotola && finishedSeason;
  const { standings, rounds, currentRound, fixtures, competitionTeams } =
    await getCachedLeagueOverview(competition.id, seasonYear, finishedSeason);

  const competitionName = competitionHubDisplayName(
    competition.id,
    competition.name,
    locale,
    tMenu.has(entry.labelKey) ? tMenu(entry.labelKey) : null,
    competition.slug,
  );
  const seasonLabel = formatSeasonLabel(seasonYear);

  const labels = isBotola ? botolaPageContent(locale) : null;
  const exactRound = labels != null && requestedRound != null;
  const activeSection = exactRound ? 'fixtures' : section;
  const storedRound = rounds.find(({ roundNumber }) => roundNumber === requestedRound)?.round;
  const publishedRound = requestedRound != null && storedRound !== undefined;
  const roundTitle =
    requestedRound == null
      ? null
      : (botolaRoundStageLabel(competition.id, seasonYear, requestedRound, locale) ??
        (storedRound && matchweekNumber(storedRound) == null
          ? localizeRound(storedRound, locale)
          : tL('roundNumber', { n: requestedRound })));
  const roundIndex = exactRound
    ? rounds.findIndex((round) => round.roundNumber === requestedRound)
    : -1;
  const previousRound = roundIndex > 0 ? rounds[roundIndex - 1]?.roundNumber : undefined;
  const nextRound = roundIndex >= 0 ? rounds[roundIndex + 1]?.roundNumber : undefined;
  const regional = regionalLeagueContent(competition.id, locale, seasonLabel, section);
  const heading =
    roundTitle && publishedRound
      ? `${regional?.heading ?? competitionHeading(competitionName, seasonLabel)} · ${roundTitle}`
      : labels && section
        ? botolaSectionContent(locale, section, seasonLabel)?.heading
        : (view?.heading ?? regional?.heading);
  const editionHref = (year: number, tab?: CompetitionTab) =>
    competitionEditionPath(entry, locale, year, currentSeasonYear, tab ? `/${tab}` : '');
  const editionPath = editionHref(seasonYear);
  const fixturesPath = editionHref(seasonYear, 'fixtures');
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
      ? Object.fromEntries(availableSeasons.map(({ year }) => [year, editionHref(year, section)]))
      : undefined;
  const pageUrl = competitionAlternates(
    entry,
    locale,
    seasonYear,
    currentSeasonYear,
    section ? `/${section}` : requestedRound == null ? '' : `/round/${requestedRound}`,
  ).canonical;
  const pageHeading = heading ?? competitionHeading(competitionName, seasonLabel);
  const coverage = buildCompetitionCoverage({
    baseUrl: BASE_URL,
    locale,
    competitionId: competition.id,
    editionName: competitionHeading(competitionName, seasonLabel),
    seasonYear,
    editionHref: editionPath,
    round:
      publishedRound && roundTitle
        ? { key: requestedRound, name: roundTitle, href: pageUrl }
        : undefined,
  });
  const isRegionalLeague =
    competition.id === LEAGUE_IDS.ALGERIA_LIGUE_1 ||
    competition.id === LEAGUE_IDS.TUNISIA_LIGUE_1 ||
    competition.id === LEAGUE_IDS.BOTOLA_2;
  const roundPageHrefs =
    !isBotola && section === 'fixtures'
      ? Object.fromEntries(
          rounds.flatMap(({ roundNumber }) =>
            roundNumber == null
              ? []
              : [
                  [
                    roundNumber,
                    competitionEditionPath(
                      entry,
                      locale,
                      seasonYear,
                      currentSeasonYear,
                      `/round/${roundNumber}`,
                    ),
                  ],
                ],
          ),
        )
      : undefined;
  const statsPageUrl = section === 'stats' ? pageUrl : undefined;
  const renderCollapsedScorerRows =
    section === 'stats' &&
    !finishedSeason &&
    (isBotolaPilot || (isDomesticLeague(entry) && seasonYear === currentSeasonYear));
  // Only canonical round pages represent a specific round before user interaction.
  const fixtureList = publishedRound
    ? buildFixtureItemList(
        pageUrl,
        pageHeading,
        groupFixturesByDay(listedRoundFixtures(fixtures, requestedRound, storedRound)).flatMap(
          ({ fixtures: dayFixtures }) =>
            dayFixtures.map(
              (fixture) =>
                BASE_URL +
                matchHref(locale, {
                  id: fixture.id,
                  homeSlug: fixture.homeTeam?.slug,
                  awaySlug: fixture.awayTeam?.slug,
                }),
            ),
        ),
      )
    : null;
  const tableCaption = tL('tableCaption', { competition: competitionName, season: seasonLabel });
  let standingsList: ReturnType<typeof buildStandingsItemList> = null;
  if (section === 'standings' && (isBotola || uniqueGroups(standings).length <= 1)) {
    const source = standingsRowsForGroup(standings, undefined);
    const { rows } = standingsForSplit(source, fixtures, 'overall');
    // The overlay returns source rows only when no live or pending final is applied.
    const teamCount = isBotola || isRegionalLeague ? undefined : competitionTeams.length;
    if (
      rows === source &&
      (isBotolaArchive
        ? isConfirmedArchivedBotolaStandings(rows, fixtures, seasonYear, snapshotTime)
        : isConfirmedProviderStandings(
            rows,
            fixtures,
            competition.id,
            seasonYear,
            snapshotTime,
            teamCount,
          ) ||
          (finishedSeason &&
            isConfirmedArchivedLeagueStandings(
              rows,
              fixtures,
              competition.id,
              seasonYear,
              snapshotTime,
              competitionTeams.length,
            )))
    ) {
      standingsList = buildStandingsItemList(
        pageUrl,
        tableCaption,
        rows.flatMap(({ team }) =>
          team
            ? [
                {
                  name: getTeamDisplayName(team, locale),
                  url: BASE_URL + teamHref(locale, team),
                  entityId: clubTeamEntityId(BASE_URL, team),
                },
              ]
            : [],
        ),
      );
    }
  }
  const mainList = fixtureList ?? standingsList;
  const leagueEntity = buildFootballCompetitionEntity({
    entry,
    locale,
    name: competitionName,
    league: true,
    country: countryName
      ? { name: countryName, url: countryHref ? new URL(countryHref, BASE_URL).href : undefined }
      : undefined,
  });
  const homeCards = competitionHomeCards(
    homeCardLabels,
    fixtures,
    competition.id,
    seasonYear,
    seasonYear === currentSeasonYear,
    snapshotTime,
  );

  return (
    <>
      <div className={`mc ${mcFont.variable}`}>
        <div className="mc-mainarea">
          {(isBotolaPilot || competition.id === LEAGUE_IDS.BOTOLA_2 || roundTitle || section) && (
            <SeoBreadcrumb segments={breadcrumbs} emitJsonLd={false} compact wrap />
          )}
          <CompetitionPage
            key={pageUrl}
            locale={locale}
            competitionId={competition.id}
            competitionName={competitionName}
            heading={heading}
            botolaContent={
              labels
                ? {
                    identity: labels.identity,
                    teams: labels.teams,
                    programme: isBotolaPilot
                      ? { href: botolaSeasonOpenerPath(locale), label: labels.programme }
                      : undefined,
                    round: exactRound
                      ? {
                          previous:
                            previousRound == null
                              ? undefined
                              : botolaRoundPath(locale, previousRound, seasonYear),
                          next:
                            nextRound == null
                              ? undefined
                              : botolaRoundPath(locale, nextRound, seasonYear),
                        }
                      : undefined,
                  }
                : undefined
            }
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
            trackerHref={
              competition.id === LEAGUE_IDS.BOTOLA_PRO_1
                ? botolaTrackerPath(locale, seasonYear)
                : leagueTrackerHref(
                    competitionEditionPath(entry, locale, null, null, '/tracker'),
                    seasonYear,
                  )
            }
            calendar={
              !isBotolaPilot && hasCalendarFixtures(fixtures)
                ? {
                    href: competitionCalendarPath(entry, locale, seasonYear),
                    label: (await getTranslations({ locale, namespace: 'competitionCalendar' }))(
                      'label',
                    ),
                  }
                : undefined
            }
            sectionHrefs={{
              overview: editionPath,
              fixtures: exactRound
                ? `${fixturesPath}?${MATCHWEEK_QUERY_PARAM}=${requestedRound}`
                : fixturesPath,
              standings: editionHref(seasonYear, 'standings'),
              stats: editionHref(seasonYear, 'stats'),
            }}
            fixtures={fixtures}
            standings={standings}
            rounds={rounds}
            roundPageHrefs={roundPageHrefs}
            defaultRound={requestedRound ?? currentRound ?? 1}
            selectedMatchweek={view?.selectedMatchweek}
            initialTab={requestedRound == null ? 'overview' : 'fixtures'}
            section={activeSection}
            sectionAnchors={view?.anchors}
            clubs={clubs}
            tableCaption={tableCaption}
            fixturesHeading={
              activeSection === 'fixtures'
                ? exactRound
                  ? labels?.matchweekHeading
                  : labels?.fixturesHeading
                : undefined
            }
            standingsHeading={
              section === 'standings' && isRegionalLeague
                ? {
                    ar:
                      competition.id === LEAGUE_IDS.BOTOLA_2
                        ? 'جدول ترتيب أندية القسم الثاني'
                        : competition.id === LEAGUE_IDS.ALGERIA_LIGUE_1
                          ? 'جدول ترتيب الرابطة المحترفة الأولى'
                          : 'جدول ترتيب أندية الرابطة المحترفة الأولى',
                    fr: 'Tableau du classement',
                    en: 'League table',
                  }[locale]
                : undefined
            }
            homeCards={homeCards}
            stats={
              !activeSection || activeSection === 'stats' ? (
                <Suspense fallback={<div aria-busy="true" />}>
                  <LeagueStats
                    edition={edition}
                    statsPageUrl={statsPageUrl}
                    renderCollapsedScorerRows={renderCollapsedScorerRows}
                  />
                  {view?.statsExtras}
                </Suspense>
              ) : null
            }
            teamOfWeek={
              !activeSection ? (
                <Suspense fallback={<div aria-busy="true" />}>
                  <LeagueTeamOfWeek edition={edition} fixtures={fixtures} />
                </Suspense>
              ) : null
            }
          />
        </div>
      </div>
      <JsonLd
        graph={buildGraph(
          buildWebPage({
            url: pageUrl,
            name: pageHeading,
            locale,
            baseUrl: BASE_URL,
            type: activeSection && !mainList && !statsPageUrl ? 'WebPage' : 'CollectionPage',
            hasBreadcrumb: true,
            collectionId: coverage.collectionId,
            about: { '@id': leagueEntity['@id'] },
            mainEntityId:
              mainList?.['@id'] ??
              (!activeSection && !publishedRound ? coverage.season['@id'] : undefined),
          }),
          leagueEntity,
          coverage.season,
          coverage.round,
          mainList,
          buildBreadcrumbList(breadcrumbs, pageUrl, BASE_URL),
        )}
      />
    </>
  );
}
