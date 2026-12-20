import { cache, Suspense } from 'react';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { locales } from '@/lib/i18n/config';
import { getCachedCompetition } from '@/lib/competitions/cached-competition';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { competitionHeading, competitionHubDisplayName } from '@/lib/competitions/display-name';
import { DARK_LOGOS } from '@/lib/competitions/artwork';
import { countryFlagSrc } from '@/lib/logos/flag-src';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { botolaRoundPath } from '@/lib/seo/botola-round-urls';
import { botolaTrackerPath } from '@/lib/seo/botola-tracker-paths';
import { PREMIER_LEAGUE_ID } from '@/lib/competitions/premier-league-featured';
import { resolveCompetitionHeaderLogo } from '@/lib/constants/competition-logos';
import { getLeagueCountryName } from '@/lib/constants/league-content';
import { LEAGUE_TAB_HASHES, leagueTrackerHref } from '@/lib/competitions/league-navigation';
import {
  getStandingsTrackerEdition,
  getStandingsTrackerSeasons,
} from '@/lib/competitions/standings-tracker-data';
import { supportsLeagueStandingsTracker } from '@/lib/competitions/standings-tracker-policy';
import { canonicalCompetitionPath, competitionEditionPath } from '@/lib/seo/competition-canonical';
import { countryDirectoryPath } from '@/lib/seo/country-directory-url';
import { isDomesticLeague } from '@/lib/constants/competitions-mega-menu';
import { getDirectoryCountry } from '@/lib/directory/country';
import { CompetitionIdentity } from '@/components/league/template/CompetitionBits';
import { LeagueNavigation } from '@/components/league/template/LeagueNavigation';
import { StandingsTracker } from '@/components/league/tracker/StandingsTracker';
import type { BotolaTrackerV3Config } from './BotolaTrackerV3';
import { resolveTrackerComparison, type TrackerComparisonQuery } from './botola-tracker-comparison';
import { mcFont } from '@/components/match/centre/font';
import { BASE_URL } from '@/lib/constants/site';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildCompetitionCoverage, buildGraph, buildWebPage } from '@/lib/seo/jsonld';
import { buildFootballCompetitionEntity } from '@/lib/seo/competition-graph';
import { buildTrackerMeta } from '@/lib/seo/hub-metadata';
import '@/components/match/centre/match-centre.css';
import '@/components/league/competition-page.css';

export type TrackerSearchParams = Promise<TrackerComparisonQuery & { season?: string | string[] }>;
type TrackerParams = Promise<{ locale: string; tournament: string }>;

export function trackerRequestedSeason(season: string | string[] | undefined): number | null {
  return typeof season === 'string' && /^\d{4}$/.test(season) ? Number(season) : null;
}

export const resolveTrackerSelection = cache(async (id: number, requestedYear: number | null) => {
  const [trackerYears, season] = await Promise.all([
    getStandingsTrackerSeasons(id),
    resolveCompetitionSeason(id),
  ]);
  const hasLeaguePage = (year: number) => season.seasons.some((item) => item.year === year);
  const defaultYear =
    id === PREMIER_LEAGUE_ID
      ? (trackerYears[0] ?? season.seasonYear)
      : (season.seasonYear ?? trackerYears[0] ?? null);
  const year =
    requestedYear != null && (trackerYears.includes(requestedYear) || hasLeaguePage(requestedYear))
      ? requestedYear
      : defaultYear;
  return { trackerYears, season, year, hasLeaguePage };
});

type TrackerProps = {
  params: TrackerParams;
  searchParams: TrackerSearchParams;
  localizedBotola?: boolean;
};

async function TrackerContent({ params, searchParams, localizedBotola }: TrackerProps) {
  const { locale, tournament } = await params;
  if (!hasLocale(locales, locale)) notFound();
  setRequestLocale(locale);
  const entry = resolveCompetitionEntry(tournament);
  if (!entry || !supportsLeagueStandingsTracker(entry.competitionId)) notFound();
  const id = entry.competitionId;
  const chartQuery = await searchParams;
  const competitionRequest = getCachedCompetition(id);
  const [competition, selection, menu, country, trackerCopy] = await Promise.all([
    competitionRequest,
    resolveTrackerSelection(id, trackerRequestedSeason(chartQuery.season)),
    getTranslations({ locale, namespace: 'megaMenu' }),
    isDomesticLeague(entry)
      ? competitionRequest.then((result) =>
          result?.countryCode ? getDirectoryCountry(result.countryCode, locale) : null,
        )
      : null,
    localizedBotola ? getTranslations({ locale, namespace: 'standingsTracker' }) : null,
  ]);
  const { trackerYears, season, year, hasLeaguePage } = selection;

  const name = competition
    ? competitionHubDisplayName(
        id,
        competition.name,
        locale,
        menu.has(entry.labelKey) ? menu(entry.labelKey) : null,
        competition.slug,
      )
    : menu(entry.labelKey);
  const basePath = canonicalCompetitionPath(entry, locale);
  const logo = competition
    ? resolveCompetitionHeaderLogo(id, competition.logoUrl, competition.logoStatus)
    : resolveCompetitionHeaderLogo(id, null, null);
  const edition =
    year != null && trackerYears.includes(year)
      ? await getStandingsTrackerEdition(id, year, locale)
      : null;
  const availableSeasons = [...new Set(year == null ? trackerYears : [...trackerYears, year])].map(
    (editionYear) => ({
      year: editionYear,
      isCurrent: editionYear === season.currentSeasonYear,
    }),
  );
  const trackerHref = (selectedYear: number | null) =>
    localizedBotola
      ? botolaTrackerPath(locale, selectedYear)
      : leagueTrackerHref(
          competitionEditionPath(entry, locale, null, null, '/tracker'),
          selectedYear,
        );
  const seasonLinks = Object.fromEntries(
    availableSeasons.map(({ year }) => [year, trackerHref(year)]),
  );
  const leagueYear = year != null && hasLeaguePage(year) ? year : null;
  const leagueHref = competitionEditionPath(entry, locale, leagueYear, season.currentSeasonYear);
  const hashes = LEAGUE_TAB_HASHES[locale];
  const sectionHrefs = isDomesticLeague(entry)
    ? {
        overview: leagueHref,
        fixtures: competitionEditionPath(
          entry,
          locale,
          leagueYear,
          season.currentSeasonYear,
          '/fixtures',
        ),
        standings: competitionEditionPath(
          entry,
          locale,
          leagueYear,
          season.currentSeasonYear,
          '/standings',
        ),
        stats: competitionEditionPath(
          entry,
          locale,
          leagueYear,
          season.currentSeasonYear,
          '/stats',
        ),
      }
    : undefined;
  const chartSeason = localizedBotola && year != null ? formatSeasonLabel(year) : undefined;
  const botolaV3: BotolaTrackerV3Config | undefined =
    chartSeason && year != null && edition?.weeks.length
      ? {
          locale,
          season: chartSeason,
          seasonStart: year,
          initial: resolveTrackerComparison(edition, chartQuery),
          sourceHref: trackerHref(year),
          roundHrefs: Object.fromEntries(
            edition.weeks
              .filter(({ number }) => edition.roundPageNumbers?.includes(number))
              .map(({ number }) => [number, botolaRoundPath(locale, number, year)]),
          ),
        }
      : undefined;
  const heading =
    trackerCopy && chartSeason
      ? trackerCopy('botolaSeasonTitle', { season: chartSeason })
      : year != null
        ? buildTrackerMeta({ competition: name, seasonLabel: formatSeasonLabel(year), locale })
            .title
        : undefined;
  const countryName =
    getLeagueCountryName(competition?.countryCode ?? null, locale) ?? country?.name ?? null;
  const countryHref = country ? countryDirectoryPath(locale, country.code) : undefined;
  const leagueEntity = buildFootballCompetitionEntity({
    entry,
    locale,
    name,
    league: true,
    country: countryName
      ? { name: countryName, url: countryHref ? new URL(countryHref, BASE_URL).href : undefined }
      : undefined,
  });
  const coverage =
    leagueYear != null && edition?.weeks.length
      ? buildCompetitionCoverage({
          baseUrl: BASE_URL,
          locale,
          competitionId: id,
          seasonYear: leagueYear,
          editionName: competitionHeading(name, formatSeasonLabel(leagueYear)),
          editionHref: leagueHref,
        })
      : null;

  return (
    <div className={`mc ${mcFont.variable}`}>
      <div className="mc-mainarea">
        <div
          className="pl pl-page"
          data-pl-root
          data-premier-league={id === PREMIER_LEAGUE_ID || undefined}
        >
          <CompetitionIdentity
            competitionId={id}
            name={name}
            heading={heading}
            logoSrc={logo}
            invertLogo={DARK_LOGOS.has(id)}
            countryName={countryName}
            countryHref={countryHref}
            countryFlag={countryFlagSrc(competition?.countryCode)}
            seasonYear={year ?? 0}
            availableSeasons={availableSeasons}
            currentSeasonYear={season.currentSeasonYear}
            locale={locale}
            basePath={basePath}
            seasonLinks={seasonLinks}
          />
          <div className="pl-panels" data-tab="tracker">
            <LeagueNavigation
              locale={locale}
              name={name}
              active="tracker"
              includeTeams
              hashes={hashes}
              leagueHref={leagueHref}
              trackerHref={trackerHref(year)}
              sectionHrefs={sectionHrefs}
            />
            <StandingsTracker
              key={`${id}:${year}`}
              edition={edition}
              chartSeason={chartSeason}
              botolaV3={botolaV3}
              regularPhaseOnly={id === 233 && (year === 2024 || year === 2025)}
              tableHref={sectionHrefs?.standings ?? `${leagueHref}#${hashes.standings}`}
            />
          </div>
        </div>
      </div>
      {heading && edition?.weeks.length ? (
        <JsonLd
          graph={buildGraph(
            buildWebPage({
              url: new URL(trackerHref(year), BASE_URL).href,
              name: heading,
              locale,
              baseUrl: BASE_URL,
              type: 'CollectionPage',
              collectionId: coverage?.collectionId,
              about: { '@id': leagueEntity['@id'] },
              relatedLink: new URL(
                sectionHrefs?.standings ?? `${leagueHref}#${hashes.standings}`,
                BASE_URL,
              ).href,
            }),
            leagueEntity,
            coverage?.season,
          )}
        />
      ) : null}
    </div>
  );
}

export function CompetitionTrackerPage(props: TrackerProps) {
  return (
    <Suspense fallback={<div className="mc" aria-busy="true" />}>
      <TrackerContent {...props} />
    </Suspense>
  );
}
