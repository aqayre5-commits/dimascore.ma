import { CUP_TAB_HASHES } from '@/lib/competitions/cup-navigation';
import { competitionCalendarPath } from '@/lib/seo/competition-extra-sections';
import { hasCalendarFixtures } from '@/lib/seo/competition-calendar-policy';
import { countryDirectoryPath } from '@/lib/seo/country-directory-url';
import { cacheLife } from 'next/cache';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';
import { DomesticCupPage } from '@/components/league/template/DomesticCupPage';
import { DARK_LOGOS } from '@/lib/competitions/artwork';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { countryFlagSrc } from '@/lib/logos/flag-src';
import { AFCON_2027_LOGO, resolveCompetitionHeaderLogo } from '@/lib/constants/competition-logos';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildGraph,
  buildWebPage,
  buildBreadcrumbList,
  buildCompetitionCoverage,
  buildFixtureItemList,
  buildPlayerRankingItemList,
  buildStandingsItemList,
  playerEntityId,
  teamEntityId,
} from '@/lib/seo/jsonld';
import { buildFootballCompetitionEntity } from '@/lib/seo/competition-graph';
import {
  championsLeagueSectionCopy,
  isChampionsLeagueSection,
  type ChampionsLeagueSection,
} from '@/lib/seo/champions-league-sections';
import { hasChampionsLeagueSectionData } from '@/lib/seo/champions-league-section-data';
import { playerHref } from '@/lib/seo/person-paths';
import { isFinished } from '@/lib/match-status';
import { matchHref } from '@/lib/seo/match-slug';
import { BASE_URL } from '@/lib/constants/site';
import {
  canonicalCompetitionPath,
  competitionAlternates,
  competitionEditionPath,
} from '@/lib/seo/competition-canonical';
import { supportsCompetitionBracket } from '@/lib/seo/competition-rounds';
import {
  buildCompetitionHrefById,
  isDomesticCup,
  type MegaMenuEntry,
} from '@/lib/constants/competitions-mega-menu';
import { getDirectoryCountry } from '@/lib/directory/country';
import { db } from '@/lib/db/client';
import {
  getCompetitionById,
  getLeagueRounds,
  getLeagueFixtures,
  getResolvedTopScorers,
  getResolvedTopAssists,
  getCompetitionTeams,
  getLeagueStatsMeta,
} from '@/lib/db/queries/league';
import { getCompetitionCleanSheets } from '@/lib/db/queries/premier-league-clean-sheets';
import { getCupXIOverview } from '@/lib/db/queries/premier-league-matchweek';
import { getCachedCompetitionStandings } from '@/lib/competitions/cached-competition';
import { supportsCompetitionXI } from '@/lib/competitions/competition-xi-rounds';
import { isAfconU23QualifyingEdition } from '@/lib/competitions/afcon-u23-2027';
import { getCompetitionFormat } from '@/lib/competitions/formats';
import {
  buildCupRounds,
  defaultCupFixtureRound,
  findCupRound,
  leaguePhaseMatchday,
  LEAGUE_PHASE_SLUG,
} from '@/lib/competitions/domestic-ties';
import {
  PLAYER_RANKING_INITIAL_LIMIT,
  groupFixturesByDay,
} from '@/lib/competitions/template-model';
import { isBracketRound } from '@/lib/competitions/bracket';
import { verifiedFifaU20GroupStandings } from '@/lib/competitions/fifa-u20-group-standings';
import {
  competitionHomeCards,
  getCompetitionMatchCardLabels,
} from '@/lib/competitions/match-card-labels';
import {
  GROUP_STAGE_TEMPLATE_IDS,
  GROUPS_SLUG,
  SINGLE_YEAR_EDITION_IDS,
  buildGroups,
  editionYearLabel,
  groupFixtures,
  groupStageRoundSlug,
  isGroupRound,
} from '@/lib/competitions/group-stage';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { cacheCompetitionData } from '@/lib/competitions/cache-life';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { toSiteDateKey, INTL_LOCALE, SITE_TZ } from '@/lib/utils/date';
import { competitionHubDisplayName, competitionHeading } from '@/lib/competitions/display-name';
import { getLeagueCountryName } from '@/lib/constants/league-content';
import { teamLabel } from '@/lib/i18n/localized-names';
import { localizeRound } from '@/lib/i18n/feed-labels';
import { isConfirmedProviderStandings } from '@/lib/standings/provider-snapshot';
import { teamHref } from '@/lib/team/hub-paths';
import { getTeamDisplayName } from '@/lib/utils/team-name';
import { mcFont } from '@/components/match/centre/font';
import { SeoBreadcrumb, type BreadcrumbSegment } from '@/components/chrome/SeoBreadcrumb';
import { CompetitionUnavailable } from './CompetitionUnavailable';
import '@/components/match/centre/match-centre.css';

async function getCachedCupData(
  competitionId: number,
  seasonYear: number,
  locale: Locale,
  withStandings = false,
  finishedSeason = false,
  includeXi = true,
) {
  'use cache';
  cacheCompetitionData(finishedSeason);
  const fixturesRead = getLeagueFixtures(db, competitionId, seasonYear);
  const xiRead =
    includeXi &&
    !isAfconU23QualifyingEdition(competitionId, seasonYear) &&
    supportsCompetitionXI(competitionId, seasonYear)
      ? fixturesRead.then((fixtures) =>
          getCupXIOverview(db, competitionId, seasonYear, fixtures, locale),
        )
      : undefined;
  const [
    rounds,
    fixtures,
    topScorers,
    topAssists,
    cleanSheets,
    competitionTeams,
    statsMeta,
    standings,
    xi,
  ] = await Promise.all([
    getLeagueRounds(db, competitionId, seasonYear),
    fixturesRead,
    getResolvedTopScorers(db, competitionId, seasonYear, locale, 200),
    getResolvedTopAssists(db, competitionId, seasonYear, locale, 200),
    getCompetitionCleanSheets(db, competitionId, seasonYear, locale),
    getCompetitionTeams(db, competitionId, seasonYear),
    getLeagueStatsMeta(db, competitionId, seasonYear),
    withStandings
      ? getCachedCompetitionStandings(competitionId, seasonYear, finishedSeason)
      : Promise.resolve([]),
    xiRead,
  ]);
  return {
    rounds,
    fixtures,
    topScorers,
    topAssists,
    cleanSheets,
    competitionTeams,
    statsMeta,
    standings,
    xi,
  };
}

async function getSiteTime() {
  'use cache';
  cacheLife('minutes');
  return Date.now();
}

const CUP_SCORER_PILOT_EDITIONS = new Map([
  [LEAGUE_IDS.COUPE_DU_TRONE, 2025],
  [2, 2026], // UEFA Champions League
  [LEAGUE_IDS.WORLD_CUP, 2026],
  [922, 2025], // WAFCON 2026 uses provider season 2025.
]);

interface DomesticCupOptions {
  legacyGroupStage?: boolean;
  section?: ChampionsLeagueSection;
}

export async function renderDomesticCupPage(
  competition: NonNullable<Awaited<ReturnType<typeof getCompetitionById>>>,
  entry: MegaMenuEntry,
  locale: Locale,
  rawLocale: string,
  seasonParam?: string,
  initialRoundSlug?: string | null,
  bracket = false,
  options: DomesticCupOptions = {},
) {
  const requestedYear = seasonParam ? Number(seasonParam) : null;
  // Independent reads run together (was ten awaits in series across this renderer); only the cup
  // data below needs the resolved season year.
  const countryCode = competition.countryCode;
  const [tBc, tL, tMenu, tCup, tTournament, season, snapshotTime, homeCardLabels, country] =
    await Promise.all([
      getTranslations({ locale: rawLocale, namespace: 'breadcrumb' }),
      getTranslations({ locale: rawLocale, namespace: 'leaguePage' }),
      getTranslations({ locale: rawLocale, namespace: 'megaMenu' }),
      getTranslations({ locale: rawLocale, namespace: 'domesticCup' }),
      getTranslations({ locale: rawLocale, namespace: 'tournament' }),
      resolveCompetitionSeason(
        competition.id,
        requestedYear != null && Number.isFinite(requestedYear) ? requestedYear : null,
        GROUP_STAGE_TEMPLATE_IDS.has(competition.id),
      ),
      getSiteTime(),
      getCompetitionMatchCardLabels(rawLocale),
      isDomesticCup(entry) && countryCode ? getDirectoryCountry(countryCode, locale) : null,
    ]);
  const todayKey = toSiteDateKey(new Date(snapshotTime));
  const { seasonYear, seasons: availableSeasons, currentSeasonYear } = season;
  const qualifyingOnly = isAfconU23QualifyingEdition(competition.id, seasonYear);
  const { section } = options;

  const competitionName = qualifyingOnly
    ? tCup('afconU23QualifyingTitle')
    : competitionHubDisplayName(
        competition.id,
        competition.name,
        locale,
        tMenu.has(entry.labelKey) ? tMenu(entry.labelKey) : null,
        competition.slug,
      );
  const logoSrc = resolveCompetitionHeaderLogo(
    competition.id,
    competition.logoUrl,
    competition.logoStatus,
    seasonYear,
  );
  const invertLogo = DARK_LOGOS.has(competition.id) && logoSrc !== AFCON_2027_LOGO;
  const countryName = getLeagueCountryName(countryCode, locale) ?? country?.name ?? null;
  const countryHref = country ? countryDirectoryPath(locale, country.code) : undefined;
  const flag = countryFlagSrc(countryCode);
  const basePath = canonicalCompetitionPath(entry, locale);

  if (!seasonYear) {
    return (
      <CompetitionUnavailable
        locale={locale}
        competitionId={competition.id}
        name={competitionName}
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

  // UEFA league-phase cups (CL / EL / ECL) share this template and add the single league-phase table.
  const editionFormat = getCompetitionFormat(competition.id, seasonYear);
  // Group-stage tournaments (World Cup, AFCON, …) show group tables, best thirds and the draw.
  const groupMode =
    !qualifyingOnly &&
    (GROUP_STAGE_TEMPLATE_IDS.has(competition.id) ||
      (competition.id === 2 && editionFormat?.groups != null) ||
      (!!options.legacyGroupStage && editionFormat?.leaguePhase == null));
  const phaseFormat = groupMode || qualifyingOnly ? null : (editionFormat?.leaguePhase ?? null);
  const finishedSeason = currentSeasonYear != null && seasonYear < currentSeasonYear;
  const cupData = await getCachedCupData(
    competition.id,
    seasonYear,
    locale,
    phaseFormat != null || groupMode,
    finishedSeason,
    !section,
  );
  const {
    rounds,
    fixtures,
    topScorers,
    topAssists,
    cleanSheets,
    competitionTeams,
    statsMeta,
    standings,
    xi,
  } = cupData;
  const groupStandings =
    standings.length > 0
      ? standings
      : verifiedFifaU20GroupStandings(competition.id, seasonYear, fixtures);

  const renderCollapsedScorerRows =
    !bracket &&
    !initialRoundSlug &&
    seasonYear === currentSeasonYear &&
    CUP_SCORER_PILOT_EDITIONS.get(competition.id) === seasonYear &&
    topScorers.length > 0;
  const statsThroughLabel = statsMeta.throughAt
    ? new Intl.DateTimeFormat(INTL_LOCALE[locale], {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: SITE_TZ,
      }).format(new Date(statsMeta.throughAt))
    : null;

  const seasonLabel = SINGLE_YEAR_EDITION_IDS.has(competition.id)
    ? editionYearLabel(competition.id, seasonYear)
    : formatSeasonLabel(seasonYear);

  const editionPath = competitionEditionPath(entry, locale, seasonYear, currentSeasonYear);
  const roundOptions = initialRoundSlug
    ? buildCupRounds(competition.id, seasonYear, fixtures, rounds)
    : [];
  const storedRound = groupMode
    ? roundOptions.find(({ slug }) => groupStageRoundSlug(slug) === initialRoundSlug)
    : findCupRound(roundOptions, initialRoundSlug ?? null);
  const phaseMatchday = leaguePhaseMatchday(storedRound?.label ?? initialRoundSlug);
  const roundTitle = bracket
    ? qualifyingOnly
      ? tCup('qualifyingRounds')
      : tTournament('bracketPageTitle')
    : phaseMatchday != null
      ? `${tCup('leaguePhase')} · ${tCup('matchday', { n: phaseMatchday })}`
      : initialRoundSlug
        ? localizeRound(storedRound?.label ?? initialRoundSlug.replace(/-/g, ' '), locale)
        : null;
  const sectionCopy = section
    ? championsLeagueSectionCopy({
        competition: competitionName,
        seasonLabel,
        locale,
        section,
        hasLeaguePhase: phaseFormat != null,
      })
    : null;
  const sectionLabel = section ? tL(section === 'fixtures' ? 'viewFixtures' : 'stats') : null;
  const detailLabel = roundTitle ?? sectionLabel;
  const breadcrumbs: BreadcrumbSegment[] = [
    { label: tBc('football'), href: `/${rawLocale}` },
    ...(countryName
      ? [
          {
            label: countryName,
            href:
              countryHref ??
              (countryCode === 'MA' ? countryDirectoryPath(locale, 'MA') : undefined),
          },
        ]
      : []),
    { label: competitionName, href: detailLabel ? editionPath : undefined },
    ...(detailLabel ? [{ label: detailLabel }] : []),
  ];

  const hashes = CUP_TAB_HASHES[locale];
  const clubs = competitionTeams
    .map((team) => ({
      id: team.id,
      slug: team.slug,
      name: teamLabel(team, locale),
      logoUrl: team.logoUrl,
      logoStatus: team.logoStatus,
      code: team.code,
      primaryColor: team.primaryColor,
      secondaryColor: team.secondaryColor,
      countryCode: team.countryCode,
      isNational: team.isNational,
    }))
    .sort((first, second) => first.name.localeCompare(second.name, locale) || first.id - second.id);
  const bracketHref =
    qualifyingOnly || supportsCompetitionBracket(competition.id)
      ? competitionEditionPath(entry, locale, seasonYear, currentSeasonYear, '/bracket')
      : null;
  const suffix = section
    ? `/${section}`
    : bracket
      ? '/bracket'
      : initialRoundSlug
        ? `/round/${initialRoundSlug}`
        : '';
  const pageUrl = competitionAlternates(
    entry,
    locale,
    seasonYear,
    currentSeasonYear,
    suffix,
  ).canonical;
  const editionName = competitionHeading(competitionName, seasonLabel);
  const pageHeading =
    sectionCopy?.title ?? (roundTitle ? `${editionName} · ${roundTitle}` : editionName);
  const entity = buildFootballCompetitionEntity({
    entry,
    locale,
    name: competitionName,
    league: false,
  });
  const coverage = buildCompetitionCoverage({
    baseUrl: BASE_URL,
    locale,
    competitionId: competition.id,
    seasonYear,
    editionName,
    editionHref: editionPath,
    round:
      roundTitle && (bracket || initialRoundSlug)
        ? { key: bracket ? 'bracket' : initialRoundSlug!, name: roundTitle, href: pageUrl }
        : undefined,
  });
  // Describe only fixtures shown before interaction, using the same default round as the picker.
  const initialFixturesRound =
    section === 'fixtures'
      ? defaultCupFixtureRound(
          buildCupRounds(competition.id, seasonYear, fixtures, rounds).filter(
            (round) => round.fixtures.length > 0,
          ),
          new Date(todayKey + 'T12:00:00Z'),
          finishedSeason || fixtures.every((fixture) => isFinished(fixture.statusCode)),
        )
      : !bracket &&
          storedRound &&
          (groupMode
            ? isGroupRound(storedRound.label)
            : phaseFormat && !isBracketRound(storedRound.slug))
        ? storedRound
        : null;
  const fixtureList = initialFixturesRound
    ? buildFixtureItemList(
        pageUrl,
        pageHeading,
        groupFixturesByDay(initialFixturesRound.fixtures).flatMap(({ fixtures: dayFixtures }) =>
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
  const initialStatsMetric = topScorers.length ? 'scorers' : 'assists';
  const statsList =
    section === 'stats'
      ? buildPlayerRankingItemList(
          pageUrl,
          tL(initialStatsMetric === 'scorers' ? 'topScorers' : 'assists'),
          (initialStatsMetric === 'scorers' ? topScorers : topAssists)
            .slice(0, PLAYER_RANKING_INITIAL_LIMIT)
            .map((row) => ({
              name: row.playerName,
              url: BASE_URL + playerHref(locale, row.playerSlug),
              entityId: playerEntityId(BASE_URL, row.playerId),
            })),
          initialStatsMetric === 'scorers' ? 'top-scorers' : 'top-assists',
        )
      : null;
  const leaguePhaseTable =
    phaseFormat && initialRoundSlug === LEAGUE_PHASE_SLUG
      ? {
          rows: standings,
          fixtures,
          teamCount: phaseFormat.teams,
          name: tCup('leaguePhaseStandings'),
        }
      : null;
  const groups =
    groupMode && initialRoundSlug && !options.legacyGroupStage && editionFormat?.groups
      ? buildGroups(groupStandings)
      : [];
  const group =
    initialRoundSlug === GROUPS_SLUG
      ? groups[0]
      : groups.find(({ slug }) => slug === initialRoundSlug);
  const table =
    leaguePhaseTable ??
    (group && editionFormat?.groups
      ? {
          rows: group.rows,
          fixtures: groupFixtures(fixtures, group),
          teamCount: editionFormat.groups.size,
          name: localizeRound(group.label, locale),
        }
      : null);
  const standingsList =
    table &&
    isConfirmedProviderStandings(
      table.rows,
      table.fixtures,
      competition.id,
      seasonYear,
      snapshotTime,
      table.teamCount,
    )
      ? buildStandingsItemList(
          pageUrl,
          table.name,
          table.rows
            .toSorted((a, b) => a.rank - b.rank)
            .flatMap(({ team }) =>
              team
                ? [
                    {
                      name: getTeamDisplayName(team, locale),
                      url: new URL(teamHref(locale, team), BASE_URL).href,
                      entityId: teamEntityId(BASE_URL, team),
                    },
                  ]
                : [],
            ),
        )
      : null;
  const mainList = fixtureList ?? standingsList ?? statsList;
  const hasDedicatedSections =
    !bracket && !initialRoundSlug && isChampionsLeagueSection(competition.id, 'fixtures');
  const sectionLinks = hasDedicatedSections
    ? {
        fixtures: fixtures.length
          ? competitionEditionPath(entry, locale, seasonYear, currentSeasonYear, '/fixtures')
          : undefined,
        stats:
          topScorers.length || topAssists.length
            ? competitionEditionPath(entry, locale, seasonYear, currentSeasonYear, '/stats')
            : undefined,
      }
    : undefined;
  const seasonLinks = Object.fromEntries(
    await Promise.all(
      availableSeasons.map(async ({ year, fixtureCount }) => {
        const hasSection =
          section === 'fixtures'
            ? fixtureCount > 0
            : section === 'stats' &&
              (year === seasonYear ||
                (await hasChampionsLeagueSectionData(competition.id, year, section)));
        return [
          year,
          competitionEditionPath(
            entry,
            locale,
            year,
            currentSeasonYear,
            hasSection ? `/${section}` : bracket ? '/bracket' : '',
          ),
        ];
      }),
    ),
  );

  return (
    <>
      <JsonLd
        graph={buildGraph(
          buildWebPage({
            url: pageUrl,
            name: pageHeading,
            locale,
            baseUrl: BASE_URL,
            type: 'CollectionPage',
            hasBreadcrumb: true,
            collectionId: coverage.collectionId,
            about: { '@id': entity['@id'] },
            mainEntityId: mainList?.['@id'] ?? coverage.collectionId,
          }),
          entity,
          coverage.season,
          coverage.round,
          mainList,
          buildBreadcrumbList(breadcrumbs, pageUrl, BASE_URL),
        )}
      />
      <div className={`mc ${mcFont.variable}`}>
        <div className="mc-mainarea">
          {detailLabel && <SeoBreadcrumb segments={breadcrumbs} emitJsonLd={false} compact wrap />}
          <DomesticCupPage
            key={section ? `${seasonYear}:${section}` : undefined}
            locale={locale}
            competitionId={competition.id}
            competitionName={competitionName}
            heading={pageHeading}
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
            editionPath={editionPath}
            seasonLinks={seasonLinks}
            bracketHref={bracketHref}
            calendar={
              hasCalendarFixtures(fixtures)
                ? {
                    href: competitionCalendarPath(entry, locale, seasonYear),
                    label: (await getTranslations({ locale, namespace: 'competitionCalendar' }))(
                      'label',
                    ),
                  }
                : undefined
            }
            initialBracket={bracket}
            hashes={hashes}
            section={section}
            sectionLinks={sectionLinks}
            statsMetric={section === 'stats' ? initialStatsMetric : undefined}
            fixturesHeading={
              sectionCopy && 'heading' in sectionCopy ? sectionCopy.heading : undefined
            }
            fixtures={fixtures}
            rounds={rounds}
            topScorers={topScorers}
            topAssists={topAssists}
            cleanSheets={cleanSheets}
            clubs={clubs}
            todayKey={todayKey}
            homeCards={competitionHomeCards(
              homeCardLabels,
              fixtures,
              competition.id,
              seasonYear,
              seasonYear === currentSeasonYear,
              snapshotTime,
            )}
            statsPlayerCount={statsMeta.playerCount}
            statsThroughLabel={statsThroughLabel}
            renderCollapsedScorerRows={renderCollapsedScorerRows}
            xi={xi}
            initialRoundSlug={initialRoundSlug ?? null}
            leaguePhase={phaseFormat ? { standings, zones: phaseFormat.zones } : null}
            groupStage={groupMode ? { standings: groupStandings, format: editionFormat } : null}
            legacyStageTabs={!qualifyingOnly && options.legacyGroupStage}
            qualifyingOnly={qualifyingOnly}
            currentQualificationHref={
              competition.id === 953 ? buildCompetitionHrefById(1015, locale) : null
            }
          />
        </div>
      </div>
    </>
  );
}
