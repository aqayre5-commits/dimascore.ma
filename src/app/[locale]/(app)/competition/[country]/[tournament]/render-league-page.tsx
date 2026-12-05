import { cacheLife } from 'next/cache';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';
import { CompetitionPage } from '@/components/league/template/CompetitionPage';
import { DARK_LOGOS } from '@/lib/competitions/artwork';
import { countryFlagSrc } from '@/lib/logos/flag-src';
import { resolveCompetitionHeaderLogo } from '@/lib/constants/competition-logos';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildGraph, buildWebPage, buildBreadcrumbList } from '@/lib/seo/jsonld';
import { BASE_URL } from '@/lib/constants/site';
import { type MegaMenuEntry } from '@/lib/constants/competitions-mega-menu';
import { db } from '@/lib/db/client';
import { getStandings } from '@/lib/db/queries';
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
import { teamLabel } from '@/lib/i18n/localized-names';
import { mcFont } from '@/components/match/centre/font';
import type { BreadcrumbSegment } from '@/components/chrome/SeoBreadcrumb';
import { CompetitionUnavailable } from './CompetitionUnavailable';
import '@/components/match/centre/match-centre.css';

async function getCachedLeagueData(
  competitionId: number,
  seasonYear: number,
  locale: Locale,
  finishedSeason: boolean,
) {
  'use cache';
  cacheCompetitionData(finishedSeason);
  const fixturesRead = getLeagueFixtures(db, competitionId, seasonYear);
  const currentRoundRead = getCurrentRound(db, competitionId, seasonYear);
  const matchweekRead = Promise.all([fixturesRead, currentRoundRead]).then(
    ([fixtures, currentRound]) =>
      getLeagueXIOverview(db, competitionId, seasonYear, fixtures, currentRound, locale),
  );
  const [
    standings,
    rounds,
    currentRound,
    fixtures,
    topScorers,
    topAssists,
    cleanSheets,
    competitionTeams,
    statsMeta,
    xi,
  ] = await Promise.all([
    getStandings(db, competitionId, seasonYear),
    getLeagueRounds(db, competitionId, seasonYear),
    currentRoundRead,
    fixturesRead,
    getResolvedTopScorers(db, competitionId, seasonYear, locale, 200),
    getResolvedTopAssists(db, competitionId, seasonYear, locale, 200),
    getCompetitionCleanSheets(db, competitionId, seasonYear, locale),
    getCompetitionTeams(db, competitionId, seasonYear),
    getLeagueStatsMeta(db, competitionId, seasonYear),
    matchweekRead,
  ]);
  return {
    standings,
    rounds,
    currentRound,
    fixtures,
    topScorers,
    topAssists,
    cleanSheets,
    competitionTeams,
    statsMeta,
    xi,
  };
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
  rawCountry: string,
  rawTournament: string,
  seasonParam?: string,
  roundSlug?: string,
) {
  const requestedYear = seasonParam ? Number(seasonParam) : null;
  const roundMatch = /^(?:round-|matchday-)?(\d+)$/.exec(roundSlug ?? '');
  const requestedRound = roundMatch ? Number(roundMatch[1]) : null;
  // Independent reads (translation bundles, season snapshot and today key) run together; only the
  // league data below needs the resolved season year. This used to be six awaits in series.
  const [tBc, tL, tMenu, season, snapshotTime, homeCardLabels] = await Promise.all([
    getTranslations({ locale: rawLocale, namespace: 'breadcrumb' }),
    getTranslations({ locale: rawLocale, namespace: 'leaguePage' }),
    getTranslations({ locale: rawLocale, namespace: 'megaMenu' }),
    resolveCompetitionSeason(
      competition.id,
      requestedYear != null && Number.isFinite(requestedYear) ? requestedYear : null,
    ),
    getSiteTime(),
    getCompetitionMatchCardLabels(rawLocale),
  ]);
  const { seasonYear, seasons: availableSeasons, currentSeasonYear } = season;
  const logoSrc = resolveCompetitionHeaderLogo(
    competition.id,
    competition.logoUrl,
    competition.logoStatus,
  );
  const invertLogo = DARK_LOGOS.has(competition.id);
  const flag = countryFlagSrc(competition.countryCode);
  const countryName = getLeagueCountryName(competition.countryCode, locale);
  const basePath = `/${rawLocale}/competition/${rawCountry}/${rawTournament}`;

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
        countryFlag={flag}
      />
    );
  }

  const {
    standings,
    rounds,
    currentRound,
    fixtures,
    topScorers,
    topAssists,
    cleanSheets,
    competitionTeams,
    statsMeta,
    xi,
  } = await getCachedLeagueData(
    competition.id,
    seasonYear,
    locale,
    currentSeasonYear != null && seasonYear < currentSeasonYear,
  );
  const statsThroughLabel = statsMeta.throughAt
    ? new Intl.DateTimeFormat(INTL_LOCALE[locale], {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: SITE_TZ,
      }).format(new Date(statsMeta.throughAt))
    : null;

  const competitionName = competitionHubDisplayName(
    competition.id,
    competition.name,
    locale,
    tMenu.has(entry.labelKey) ? tMenu(entry.labelKey) : null,
    competition.slug,
  );
  const seasonLabel = formatSeasonLabel(seasonYear);

  // Kept in JSON-LD only (the visible old-page breadcrumb is gone). Morocco still
  // has a linked country crumb in the graph so the landing URL is not dropped from structured data.
  const breadcrumbs: BreadcrumbSegment[] = [
    { label: tBc('football'), href: `/${rawLocale}` },
    ...(countryName
      ? [
          competition.countryCode === 'MA'
            ? { label: countryName, href: `/${rawLocale}/edition/maroc` }
            : { label: countryName },
        ]
      : []),
    { label: competitionName },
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
  const pageUrl = `${BASE_URL}/${locale}/competition/${rawCountry}/${rawTournament}`;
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
      <JsonLd
        graph={buildGraph(
          buildWebPage({
            url: pageUrl,
            name: competitionHeading(competitionName, seasonLabel),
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
          <CompetitionPage
            locale={locale}
            competitionId={competition.id}
            competitionName={competitionName}
            logoSrc={logoSrc}
            invertLogo={invertLogo}
            countryName={countryName}
            countryFlag={flag}
            seasonYear={seasonYear}
            seasonLabel={seasonLabel}
            availableSeasons={availableSeasons}
            currentSeasonYear={currentSeasonYear}
            basePath={basePath}
            hashes={hashes}
            trackerHref={leagueTrackerHref(basePath, seasonYear)}
            fixtures={fixtures}
            standings={standings}
            rounds={rounds}
            defaultRound={requestedRound ?? currentRound ?? 1}
            initialTab={requestedRound == null ? 'overview' : 'fixtures'}
            topScorers={topScorers}
            topAssists={topAssists}
            cleanSheets={cleanSheets}
            clubs={clubs}
            tableCaption={tL('tableCaption', {
              competition: competitionName,
              season: seasonLabel,
            })}
            homeCards={homeCards}
            statsPlayerCount={statsMeta.playerCount}
            statsThroughLabel={statsThroughLabel}
            matchweek={xi?.week}
            xiPeriods={xi?.periods}
          />
        </div>
      </div>
    </>
  );
}
