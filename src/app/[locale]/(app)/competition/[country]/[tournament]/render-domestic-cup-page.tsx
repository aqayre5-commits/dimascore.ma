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
import { buildGraph, buildWebPage, buildBreadcrumbList } from '@/lib/seo/jsonld';
import { BASE_URL } from '@/lib/constants/site';
import { canonicalCompetitionPath, competitionEditionPath } from '@/lib/seo/competition-canonical';
import { hasChampionsLeagueCalendarData } from '@/lib/seo/champions-league-calendar-data';
import {
  CHAMPIONS_LEAGUE_ID,
  championsLeagueLinkPath,
} from '@/lib/seo/champions-league-link-urls';
import { hasChampionsLeagueSectionData } from '@/lib/seo/champions-league-section-data';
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
import { getStandings } from '@/lib/db/queries';
import { supportsCompetitionXI } from '@/lib/competitions/competition-xi-rounds';
import { isAfconU23QualifyingEdition } from '@/lib/competitions/afcon-u23-2027';
import { getCompetitionFormat } from '@/lib/competitions/formats';
import { buildCupRounds } from '@/lib/competitions/domestic-ties';
import { verifiedFifaU20GroupStandings } from '@/lib/competitions/fifa-u20-group-standings';
import {
  competitionHomeCards,
  getCompetitionMatchCardLabels,
} from '@/lib/competitions/match-card-labels';
import {
  GROUP_STAGE_TEMPLATE_IDS,
  SINGLE_YEAR_EDITION_IDS,
  editionYearLabel,
  groupStageRoundSlug,
} from '@/lib/competitions/group-stage';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { cacheCompetitionData } from '@/lib/competitions/cache-life';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { toSiteDateKey, INTL_LOCALE, SITE_TZ } from '@/lib/utils/date';
import { competitionHubDisplayName, competitionHeading } from '@/lib/competitions/display-name';
import { getLeagueCountryName } from '@/lib/constants/league-content';
import { teamLabel } from '@/lib/i18n/localized-names';
import { localizeRound } from '@/lib/i18n/feed-labels';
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
) {
  'use cache';
  cacheCompetitionData(finishedSeason);
  const fixturesRead = getLeagueFixtures(db, competitionId, seasonYear);
  const xiRead =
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
    withStandings ? getStandings(db, competitionId, seasonYear) : Promise.resolve([]),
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

const CUP_TAB_HASHES: Record<
  Locale,
  { overview: string; fixtures: string; stages: string; stats: string; teams: string }
> = {
  fr: {
    overview: 'apercu',
    fixtures: 'matchs',
    stages: 'phases',
    stats: 'statistiques',
    teams: 'equipes',
  },
  en: {
    overview: 'overview',
    fixtures: 'fixtures',
    stages: 'stages',
    stats: 'stats',
    teams: 'teams',
  },
  ar: {
    overview: 'نظرة-عامة',
    fixtures: 'المباريات',
    stages: 'الأدوار',
    stats: 'الإحصائيات',
    teams: 'الفرق',
  },
};

const CUP_SCORER_PILOT_EDITIONS = new Map([
  [LEAGUE_IDS.COUPE_DU_TRONE, 2025],
  [2, 2026], // UEFA Champions League
  [LEAGUE_IDS.WORLD_CUP, 2026],
  [922, 2025], // WAFCON 2026 uses provider season 2025.
]);

interface DomesticCupOptions {
  legacyGroupStage?: boolean;
  section?: 'fixtures' | 'stats';
  heading?: string;
  sectionHeading?: string;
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
  const [tBc, tL, tMenu, tCup, season, snapshotTime, homeCardLabels, country] = await Promise.all([
    getTranslations({ locale: rawLocale, namespace: 'breadcrumb' }),
    getTranslations({ locale: rawLocale, namespace: 'leaguePage' }),
    getTranslations({ locale: rawLocale, namespace: 'megaMenu' }),
    getTranslations({ locale: rawLocale, namespace: 'domesticCup' }),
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
  const [cupData, championsLeagueCoverage] = await Promise.all([
    getCachedCupData(
      competition.id,
      seasonYear,
      locale,
      phaseFormat != null || groupMode,
      currentSeasonYear != null && seasonYear < currentSeasonYear,
    ),
    competition.id === CHAMPIONS_LEAGUE_ID
      ? Promise.all([
          hasChampionsLeagueCalendarData(seasonYear).catch(() => false),
          options.section === 'fixtures' ||
            hasChampionsLeagueSectionData(competition.id, seasonYear, 'fixtures').catch(() => false),
          options.section === 'stats' ||
            hasChampionsLeagueSectionData(competition.id, seasonYear, 'stats').catch(() => false),
        ])
      : undefined,
  ]);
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
  const storedRound = initialRoundSlug
    ? buildCupRounds(competition.id, seasonYear, [], rounds).find(
        ({ slug }) => (groupMode ? groupStageRoundSlug(slug) : slug) === initialRoundSlug,
      )
    : undefined;
  const roundTitle = initialRoundSlug
    ? localizeRound(storedRound?.label ?? initialRoundSlug.replace(/-/g, ' '), locale)
    : null;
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
    { label: competitionName, href: roundTitle ? editionPath : undefined },
    ...(roundTitle ? [{ label: roundTitle }] : []),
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
    qualifyingOnly || supportsCompetitionBracket(competition.id) ? `${editionPath}/bracket` : null;
  const [calendarAvailable, fixturesAvailable, statsAvailable] = championsLeagueCoverage ?? [];
  const sectionHrefs = championsLeagueCoverage
    ? {
        fixtures: fixturesAvailable
          ? championsLeagueLinkPath(locale, seasonYear, currentSeasonYear, 'fixtures')
          : undefined,
        stats: statsAvailable
          ? championsLeagueLinkPath(locale, seasonYear, currentSeasonYear, 'stats')
          : undefined,
      }
    : undefined;
  const calendarLink = calendarAvailable
    ? {
        href: championsLeagueLinkPath(locale, seasonYear, currentSeasonYear, 'calendar'),
        label: (await getTranslations({ locale, namespace: 'championsLeagueCalendar' }))('link'),
      }
    : undefined;
  const suffix = bracket ? '/bracket' : initialRoundSlug ? `/round/${initialRoundSlug}` : '';
  const sectionHref = options.section ? sectionHrefs?.[options.section] : undefined;
  const pageUrl = BASE_URL + (sectionHref ?? editionPath + suffix);
  const seasonLinks = Object.fromEntries(
    availableSeasons.map(({ year }) => [
      year,
      `${competitionEditionPath(entry, locale, year, currentSeasonYear)}${bracket ? '/bracket' : ''}`,
    ]),
  );

  return (
    <>
      <JsonLd
        graph={buildGraph(
          buildWebPage({
            url: pageUrl,
            name: options.heading ?? competitionHeading(competitionName, seasonLabel),
            locale,
            baseUrl: BASE_URL,
            type: 'CollectionPage',
            hasBreadcrumb: true,
          }),
          buildBreadcrumbList(breadcrumbs, pageUrl, BASE_URL),
        )}
      />
      <div className={`mc ${mcFont.variable}`}>
        <div className="mc-mainarea">
          {roundTitle && <SeoBreadcrumb segments={breadcrumbs} emitJsonLd={false} compact wrap />}
          <DomesticCupPage
            locale={locale}
            competitionId={competition.id}
            competitionName={competitionName}
            heading={options.heading}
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
            section={options.section}
            sectionHeading={options.sectionHeading}
            sectionHrefs={sectionHrefs}
            calendarLink={calendarLink}
            bracketHref={bracketHref}
            initialBracket={bracket}
            hashes={hashes}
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
