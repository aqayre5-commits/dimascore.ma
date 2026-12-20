import { competitionAlternates, competitionEditionPath } from '@/lib/seo/competition-canonical';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import Link from 'next/link';
import { cacheLife } from 'next/cache';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';
import { SeoBreadcrumb, type BreadcrumbSegment } from '@/components/chrome/SeoBreadcrumb';
import {
  getMetadataForCompetitionSeason,
  type CupMetadata,
  type GroupDefinition,
} from '@/lib/constants/tournament-metadata';
import { TEAM_IDS } from '@/lib/constants/canonical-ids';
import { getCupContent, getCupContentForSeason } from '@/lib/constants/cup-content';
import { CompetitionIdentity } from '@/components/league/template/CompetitionBits';
import { CompetitionXI } from '@/components/league/template/PremierLeagueMatchweek';
import { mcFont } from '@/components/match/centre/font';
import { DARK_LOGOS } from '@/lib/competitions/artwork';
import { resolveCompetitionHeaderLogo } from '@/lib/constants/competition-logos';
import { getLocalizedCountryName } from '@/lib/constants/country-names-i18n';
import { formatDateRange } from '@/lib/utils/date-range';
import { countryFlagSrc } from '@/lib/logos/flag-src';
import { supportsCompetitionXI } from '@/lib/competitions/competition-xi-rounds';
import '@/components/match/centre/match-centre.css';
import '@/components/league/competition-page.css';
import { CenterTabs } from '@/components/tournament/CenterTabs';
import { OverviewTab } from '@/components/tournament/OverviewTab';
import { StandingsTab } from '@/components/tournament/StandingsTab';
import { KnockoutTab } from '@/components/tournament/KnockoutTab';
import { GenericKnockoutList } from '@/components/tournament/GenericKnockoutList';
import { CupFixturesByRound } from '@/components/tournament/CupFixturesByRound';
import { DynamicKnockoutBracket } from '@/components/tournament/DynamicKnockoutBracket';
import { buildDynamicBracket } from '@/lib/constants/dynamic-bracket-builder';
import { WCFixturesTab } from '@/components/tournament/WCFixturesTab';
import { BestThirdTab } from '@/components/tournament/BestThirdTab';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildGraph,
  buildWebPage,
  buildBreadcrumbList,
  buildCompetitionCoverage,
} from '@/lib/seo/jsonld';
import { buildFootballCompetitionEntity } from '@/lib/seo/competition-graph';
import { BASE_URL } from '@/lib/constants/site';
import { computeBestThirdPlaced } from '@/lib/standings/best-third';
import type { TournamentPhase } from '@/components/tournament/StatusDescriptor';
import { db } from '@/lib/db/client';
import {
  getKnockoutFixtures,
  getStandings,
  type FixtureWithTeams,
  type StandingRow,
} from '@/lib/db/queries';
import { getLeagueFixtures, getAvailableSeasons } from '@/lib/db/queries/league';
import { getCupXIOverview } from '@/lib/db/queries/premier-league-matchweek';
import { LIVE_CODES_ARRAY } from '@/lib/match-status';
import { formatMatchDate } from '@/lib/utils/date';
import { teamLabel } from '@/lib/i18n/localized-names';
import { localizeRound } from '@/lib/i18n/feed-labels';

// Knockout bracket size by entry round — used to derive how many best-third teams advance.
const KNOCKOUT_SLOTS: Record<CupMetadata['knockoutStartsRound'], number> = {
  qf: 8,
  r16: 16,
  r32: 32,
};

/** Best-third qualifying places = knockout slots − direct (top-2 per group) qualifiers. */
function bestThirdQualifyingCount(m: CupMetadata): number {
  if (!m.groupsCount) return 0;
  return Math.max(0, KNOCKOUT_SLOTS[m.knockoutStartsRound] - m.groupsCount * 2);
}

const MOROCCO_TEAM_IDS: number[] = [TEAM_IDS.MOROCCO_MEN, TEAM_IDS.MOROCCO_WOMEN];

/**
 * Group definitions derived from standings — fallback for editions whose metadata `groups` array is
 * empty (e.g. AFCON) but which have full group standings in the DB. Labels come straight from the
 * (already normalized) standings; the Morocco group is flagged when it contains a Morocco team.
 * `teamCodes` is left empty — it's only used for pre-draw display, and here the standings already
 * carry the teams.
 */
function deriveGroupsFromStandings(standings: StandingRow[]): GroupDefinition[] {
  const labels = [...new Set(standings.map((s) => s.groupLabel).filter(Boolean))].sort();
  return labels.map((label) => ({
    label,
    teamCodes: [],
    isMoroccoGroup: standings.some(
      (s) => s.groupLabel === label && s.teamId != null && MOROCCO_TEAM_IDS.includes(s.teamId),
    ),
  }));
}

async function getCachedCupData(competitionId: number, seasonYear: number, locale: Locale) {
  'use cache';
  cacheLife('minutes');
  const fixtures = getLeagueFixtures(db, competitionId, seasonYear);
  const xiRead = supportsCompetitionXI(competitionId, seasonYear)
    ? fixtures.then((matches) => getCupXIOverview(db, competitionId, seasonYear, matches, locale))
    : undefined;
  const [standings, knockoutFixtures, allCupFixtures, availableSeasons, xi] = await Promise.all([
    getStandings(db, competitionId, seasonYear),
    getKnockoutFixtures(db, competitionId, seasonYear),
    fixtures,
    getAvailableSeasons(db, competitionId),
    xiRead,
  ]);
  return {
    standings,
    knockoutFixtures,
    allCupFixtures,
    availableSeasons,
    xi,
  };
}

// ── Status sets ──

// Terminal = FINISHED_CODES_ARRAY plus PST. PST (postponed) is treated as terminal here for
// tournament-phase derivation: a postponed fixture has no live state and won't advance the
// tournament, so phase computation needs to look past it. Don't import FINISHED_CODES_ARRAY
// directly here because the canonical set excludes PST.
const TERMINAL_STATUSES = new Set(['FT', 'AET', 'PEN', 'AWD', 'WO', 'CANC', 'ABD', 'PST']);
const LIVE_STATUSES = new Set<string>(LIVE_CODES_ARRAY);

function phaseFromRound(round: string | null): TournamentPhase['phase'] {
  if (!round) return 'group-stage';
  if (round.startsWith('Group')) return 'group-stage';
  if (round === 'Final') return 'final';
  return 'knockout';
}

export function computeTournamentPhase(
  metadata: CupMetadata,
  fixtures: FixtureWithTeams[],
  locale: Locale = 'fr',
): TournamentPhase {
  const now = new Date();
  const kickoff = new Date(metadata.kickoffDate);
  const daysUntil = Math.ceil((kickoff.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  // 1. No fixtures or tournament hasn't started
  if (fixtures.length === 0 || daysUntil > 0) {
    const kickoffFormatted = formatMatchDate(kickoff, locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return {
      phase: 'pre-tournament',
      daysUntilKickoff: Math.max(0, daysUntil),
      kickoffDateFormatted: kickoffFormatted,
      kickoffAt: kickoff.toISOString(),
    };
  }

  // 2. All fixtures terminal → post-tournament
  const allTerminal = fixtures.every((f) => TERMINAL_STATUSES.has(f.statusCode));
  if (allTerminal) {
    const finalMatch = fixtures.find((f) => f.round === 'Final');
    let winnerName = '';
    const titleNumber: number | null = null;
    if (finalMatch) {
      const homeWon = (finalMatch.homeScore ?? 0) > (finalMatch.awayScore ?? 0);
      const winner = homeWon ? finalMatch.homeTeam : finalMatch.awayTeam;
      winnerName = winner ? teamLabel(winner, locale) : '';
    }
    return { phase: 'post-tournament', winnerName, titleNumber };
  }

  // 3. Any live fixture → phase from that fixture's round
  const liveFixture = fixtures.find((f) => LIVE_STATUSES.has(f.statusCode));
  if (liveFixture) {
    const p = phaseFromRound(liveFixture.round);
    if (p === 'group-stage') {
      const groupFixtures = fixtures.filter((f) => f.round?.startsWith('Group'));
      const played = groupFixtures.filter((f) => TERMINAL_STATUSES.has(f.statusCode)).length;
      const total = groupFixtures.length;
      const currentRound = total > 0 ? Math.ceil(played / (total / 3) + 0.01) : 1;
      const todayLive = fixtures.filter((f) => LIVE_STATUSES.has(f.statusCode)).length;
      return {
        phase: 'group-stage',
        currentRound: Math.min(currentRound, 3),
        totalRounds: 3,
        matchesToday: todayLive,
      };
    }
    if (p === 'final') {
      return {
        phase: 'final',
        matchLabel: localizeRound(liveFixture.round ?? 'Final', locale),
        kickoffFormatted: '',
      };
    }
    return {
      phase: 'knockout',
      roundLabel: localizeRound(liveFixture.round, locale),
      isLive: true,
    };
  }

  // 4. Next upcoming fixture → phase from that fixture's round
  const upcoming = fixtures
    .filter((f) => !TERMINAL_STATUSES.has(f.statusCode) && !LIVE_STATUSES.has(f.statusCode))
    .sort((a, b) => a.kickoffAt.getTime() - b.kickoffAt.getTime());
  const nextFixture = upcoming[0];
  if (nextFixture) {
    const p = phaseFromRound(nextFixture.round);
    if (p === 'group-stage') {
      const groupFixtures = fixtures.filter((f) => f.round?.startsWith('Group'));
      const played = groupFixtures.filter((f) => TERMINAL_STATUSES.has(f.statusCode)).length;
      const total = groupFixtures.length;
      const currentRound = total > 0 ? Math.ceil(played / (total / 3) + 0.01) : 1;
      const todayUpcoming = upcoming.filter((f) => {
        const fDate = f.kickoffAt;
        return (
          fDate.getUTCFullYear() === now.getUTCFullYear() &&
          fDate.getUTCMonth() === now.getUTCMonth() &&
          fDate.getUTCDate() === now.getUTCDate()
        );
      }).length;
      return {
        phase: 'group-stage',
        currentRound: Math.min(currentRound, 3),
        totalRounds: 3,
        matchesToday: todayUpcoming,
      };
    }
    if (p === 'final') {
      const kickoffFormatted = formatMatchDate(nextFixture.kickoffAt, locale, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      return {
        phase: 'final',
        matchLabel: localizeRound(nextFixture.round ?? 'Final', locale),
        kickoffFormatted,
        kickoffAt: new Date(nextFixture.kickoffAt).toISOString(),
      };
    }
    return {
      phase: 'knockout',
      roundLabel: localizeRound(nextFixture.round, locale),
      isLive: false,
    };
  }

  // 5. Fallback: latest completed fixture
  const completed = fixtures
    .filter((f) => TERMINAL_STATUSES.has(f.statusCode))
    .sort((a, b) => b.kickoffAt.getTime() - a.kickoffAt.getTime());
  const latest = completed[0];
  if (latest) {
    const p = phaseFromRound(latest.round);
    if (p === 'group-stage') {
      return { phase: 'group-stage', currentRound: 3, totalRounds: 3, matchesToday: 0 };
    }
    return { phase: 'knockout', roundLabel: localizeRound(latest.round, locale), isLive: false };
  }

  // Should not reach here, but safe fallback
  return {
    phase: 'pre-tournament',
    daysUntilKickoff: 0,
    kickoffDateFormatted: '',
  };
}

// ── Cup page renderer ──

export async function renderCupPage(
  initialMetadata: CupMetadata,
  locale: Locale,
  rawLocale: string,
  rawTournament: string,
  seasonParam?: string,
  initialTab: 'overview' | 'fixtures' | 'knockout' = 'overview',
  roundSlug?: string,
) {
  const t = await getTranslations({ locale: rawLocale, namespace: 'breadcrumb' });
  const tTournament = await getTranslations({ locale: rawLocale, namespace: 'tournament' });
  const menu = await getTranslations({ locale: rawLocale, namespace: 'megaMenu' });

  let metadata = initialMetadata;
  const competitionId = metadata.competitionId;

  // Explicit edition routes can use their own editorial metadata.
  const requestedYear = seasonParam ? Number(seasonParam) : null;
  if (requestedYear && requestedYear !== metadata.editionYear) {
    const seasonMeta = getMetadataForCompetitionSeason(competitionId, requestedYear);
    if (seasonMeta?.type === 'cup') metadata = seasonMeta;
  }
  // Use requested year for data fetching even if no CupMetadata exists for it
  const seasonYear = requestedYear ?? metadata.editionYear;
  const cupContent =
    getCupContentForSeason(competitionId, seasonYear) ??
    (requestedYear ? undefined : getCupContent(competitionId));

  const { standings, knockoutFixtures, allCupFixtures, availableSeasons, xi } =
    await getCachedCupData(competitionId, seasonYear, locale);

  // AFCON (6) has fragmentary early editions (2021/2019/2015) — hide them from the edition selector,
  // keeping only the current edition and seasons with a full tournament's worth of fixtures (a
  // complete edition is ~52; the fragments are ≤12). AFCON-only; other competitions are unaffected.
  const MIN_AFCON_EDITION_FIXTURES = 24;
  const visibleSeasons =
    competitionId === 6
      ? availableSeasons.filter((s) => s.isCurrent || s.fixtureCount >= MIN_AFCON_EDITION_FIXTURES)
      : availableSeasons;

  const fallbackName =
    { 1: 'FIFA World Cup', 6: 'AFCON', 922: 'WAFCON' }[competitionId] ?? `Cup ${competitionId}`;
  const pageTitle = cupContent?.titles[locale] ?? `${fallbackName} ${seasonYear}`;
  const currentSeasonYear = visibleSeasons.find((season) => season.isCurrent)?.year;
  const entry = resolveCompetitionEntry(rawTournament);
  const basePath = entry
    ? competitionEditionPath(entry, locale, seasonYear, currentSeasonYear ?? null)
    : `/${locale}`;
  const roundKey = initialTab === 'knockout' ? 'bracket' : roundSlug;
  const suffix = initialTab === 'knockout' ? '/bracket' : roundSlug ? `/round/${roundSlug}` : '';
  const pageUrl = entry
    ? competitionAlternates(entry, locale, seasonYear, currentSeasonYear ?? null, suffix).canonical
    : new URL(basePath, BASE_URL).href;
  const roundName =
    roundKey == null
      ? null
      : initialTab === 'knockout'
        ? tTournament('bracketPageTitle')
        : localizeRound(roundKey.replace(/-/g, ' '), locale);
  const entity = entry
    ? buildFootballCompetitionEntity({
        entry,
        locale,
        name: menu.has(entry.labelKey) ? menu(entry.labelKey) : fallbackName,
        league: false,
      })
    : null;
  const coverage = entity
    ? buildCompetitionCoverage({
        baseUrl: BASE_URL,
        locale,
        competitionId,
        seasonYear,
        editionName: pageTitle,
        editionHref: basePath,
        round:
          roundKey && roundName ? { key: roundKey, name: roundName, href: pageUrl } : undefined,
      })
    : null;
  const hostNames = metadata.hostCountryCodes.map(
    (code) => getLocalizedCountryName(code, locale) ?? code,
  );
  const hosts = new Intl.ListFormat(locale, { style: 'short' }).format(hostNames);
  const dateRange = formatDateRange(metadata.kickoffDate, metadata.finalDate, locale);

  // Breadcrumbs
  const breadcrumbSegments: BreadcrumbSegment[] = [
    { label: t('football'), href: `/${rawLocale}` },
    { label: t('international') },
    { label: cupContent?.breadcrumbOrg ?? 'FIFA' },
    { label: pageTitle },
  ];

  const breadcrumb = <SeoBreadcrumb segments={breadcrumbSegments} compact emitJsonLd={false} />;

  // About card content

  // Tab data
  const defaultHashes = {
    overview: 'overview',
    standings: 'standings',
    bestThird: 'best-3rd',
    knockout: 'knockout',
  };
  const hashes = cupContent?.tabHashes[locale] ?? defaultHashes;
  const facts = cupContent?.facts[locale] ?? [];
  const historicalTeamNames = cupContent?.historicalTeamNames[locale] ?? {};

  // Best 3rd-placed teams (conditional on tournament format). Hidden until every team has played 2
  // group matches — before that the ranking is meaningless (most teams 0-0) and misleading.
  const groupStageReady = standings.length > 0 && standings.every((r) => (r.played ?? 0) >= 2);
  const bestThird =
    metadata.hasBestThirdPlace && groupStageReady ? computeBestThirdPlaced(standings) : null;

  // Standings are authoritative for which groups exist: derive from them whenever they carry group
  // data — this covers editions whose metadata.groups is empty (AFCON) OR stale/mismatched (e.g. a
  // historical edition that fell back to the current edition's metadata, like WC 2018 → WC_2026).
  // Only pre-draw, when there are no group standings yet, do we use the curated metadata.groups.
  const derivedGroups = deriveGroupsFromStandings(standings);
  const effectiveGroups = derivedGroups.length > 0 ? derivedGroups : metadata.groups;
  const metadataWithGroups: CupMetadata =
    effectiveGroups === metadata.groups ? metadata : { ...metadata, groups: effectiveGroups };
  const hasGroups = effectiveGroups.length > 0;

  // Build team → group mapping from standings for fixtures filtering
  const teamGroupMap: Record<number, string> = {};
  if (hasGroups) {
    for (const s of standings) {
      if (s.teamId != null) teamGroupMap[s.teamId] = s.groupLabel;
    }
  }

  // Dynamic bracket from DB (replaces static schedule when knockout data exists)
  const cupBracket =
    knockoutFixtures.length > 0 ? buildDynamicBracket(knockoutFixtures, locale) : null;

  const tabs = [
    {
      key: 'overview',
      hash: hashes.overview,
      labelKey: 'overview',
      icon: 'home',
      content: (
        <>
          {allCupFixtures.length > 0 ? (
            <OverviewTab
              fixtures={allCupFixtures}
              standings={standings}
              metadata={metadataWithGroups}
              locale={locale}
              facts={facts}
              historicalTeamNames={historicalTeamNames}
              standingsHash={hashes.standings}
            />
          ) : (
            <p className="pl-empty">{tTournament('noMatches')}</p>
          )}
          {xi !== undefined && (
            <CompetitionXI
              cup={xi}
              isCup
              competitionId={competitionId}
              seasonYear={seasonYear}
              fixtures={allCupFixtures}
              locale={locale}
            />
          )}
        </>
      ),
    },
    {
      key: 'fixtures',
      hash: 'fixtures',
      labelKey: 'fixtures',
      icon: 'calendar',
      content: hasGroups ? (
        <WCFixturesTab
          fixtures={allCupFixtures}
          locale={locale}
          groupLabels={effectiveGroups.map((g) => g.label)}
          teamGroupMap={teamGroupMap}
        />
      ) : (
        <CupFixturesByRound fixtures={allCupFixtures} locale={locale} />
      ),
    },
    {
      key: 'standings',
      hash: hashes.standings,
      labelKey: 'standings',
      icon: 'table',
      // Best 3rd-placed teams (WC/AFCON only — bestThird is null otherwise) render as a table
      // below the group standings instead of a separate tab, to declutter the tab bar.
      content: (
        <div className="space-y-6">
          <StandingsTab standings={standings} metadata={metadataWithGroups} locale={locale} />
          {bestThird && (
            <BestThirdTab
              rows={bestThird.rows}
              locale={locale}
              qualifiedCount={bestThirdQualifyingCount(metadata)}
              targetRoundKey={metadata.knockoutStartsRound === 'r32' ? 'roundOf32' : 'roundOf16'}
              hasTiesRequiringFallback={bestThird.hasTiesRequiringFallback}
            />
          )}
        </div>
      ),
    },
    {
      key: 'knockout',
      hash: hashes.knockout,
      labelKey: 'knockout',
      icon: 'swords',
      content:
        competitionId === 1 ? (
          <KnockoutTab
            locale={locale}
            bracketHref={`${basePath}/bracket`}
            matches={cupBracket?.matches}
            thirdPlaceMatch={cupBracket?.thirdPlaceMatch}
          />
        ) : cupBracket ? (
          <div className="space-y-4">
            {(competitionId === 6 || competitionId === 922) && (
              <Link
                href={`${basePath}/bracket?season=${seasonYear}`}
                className="inline-flex items-center gap-1 rounded-lg border border-accent-azure/30 bg-accent-azure/10 px-3 py-1.5 text-xs font-medium text-accent-azure transition-colors hover:bg-accent-azure/20"
              >
                {tTournament('viewFullBracket')} →
              </Link>
            )}
            <DynamicKnockoutBracket
              matches={cupBracket.matches}
              thirdPlaceMatch={cupBracket.thirdPlaceMatch}
              locale={locale}
              gridConfig={cupBracket.gridConfig}
              competitionId={competitionId}
            />
          </div>
        ) : (
          <GenericKnockoutList fixtures={knockoutFixtures} locale={locale} />
        ),
    },
  ];

  return (
    <>
      <div className={`mc ${mcFont.variable}`}>
        <div className="mc-mainarea">
          <div className="pl pl-page" data-pl-root>
            {breadcrumb}
            <CompetitionIdentity
              competitionId={competitionId}
              name={pageTitle}
              logoSrc={resolveCompetitionHeaderLogo(competitionId, null, null, seasonYear)}
              invertLogo={DARK_LOGOS.has(competitionId)}
              countryName={hosts || null}
              countryFlag={
                metadata.hostCountryCodes.length === 1
                  ? countryFlagSrc(metadata.hostCountryCodes[0])
                  : null
              }
              seasonYear={seasonYear}
              availableSeasons={visibleSeasons}
              currentSeasonYear={currentSeasonYear}
              locale={locale}
              basePath={basePath}
            />
            {dateRange && <p className="pl-empty">{dateRange}</p>}
            <CenterTabs tabs={tabs} competitionStyle initialTab={initialTab} />
            <JsonLd
              graph={buildGraph(
                buildWebPage({
                  url: pageUrl,
                  name: pageTitle,
                  locale,
                  baseUrl: BASE_URL,
                  hasBreadcrumb: true,
                  type: 'CollectionPage',
                  collectionId: coverage?.collectionId,
                  about: entity ? { '@id': entity['@id'] } : undefined,
                  mainEntityId: coverage?.collectionId,
                }),
                entity,
                coverage?.season,
                coverage?.round,
                buildBreadcrumbList(breadcrumbSegments, pageUrl, BASE_URL),
              )}
            />
          </div>
        </div>
      </div>
    </>
  );
}
