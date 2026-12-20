import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import { locales, defaultLocale, type Locale } from '@/lib/i18n/config';
import { SeoBreadcrumb, type BreadcrumbSegment } from '@/components/chrome/SeoBreadcrumb';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildGraph,
  buildWebPage,
  buildPerson,
  buildBreadcrumbList,
  clubTeamEntityId,
  playerEntityId,
} from '@/lib/seo/jsonld';
import { PlayerPageHeader } from '@/components/player/PlayerPageHeader';
import { PlayerInfoCard, PlayerRecentForm } from '@/components/player/PlayerInfoCard';
import { PlayerSeasonStats, PlayerStatSummary } from '@/components/player/PlayerSeasonStats';
import { PlayerRecentMatches } from '@/components/player/PlayerRecentMatches';
import { orderedPlayerStats, playerSeasonHighlight } from '@/components/player/player-stat-labels';
import { verifiedPlayerProfile } from '@/lib/player/profile-facts';
import { linkPlayerCompetitionStats } from '@/lib/player/competition-stats-links';
import { PlayerCareerTable } from '@/components/player/PlayerCareerTable';
import { PlayerTransfers } from '@/components/player/PlayerTransfers';
import { PlayerTrophies } from '@/components/player/PlayerTrophies';
import { UpcomingCard } from '@/components/league/template/CompetitionBits';
import { mcFont } from '@/components/match/centre/font';

import { CenterTabs } from '@/components/tournament/CenterTabs';
import { PlayerMediaSection } from '@/components/player/PlayerMediaSection';
import { db } from '@/lib/db/client';
import { getMatchState } from '@/lib/match-status';
import {
  getPlayerBySlug,
  getPlayerSeasonStats,
  getPlayerTransfers,
  getPlayerTrophies,
  getPlayerRecentMatches,
  type PlayerDetail,
} from '@/lib/db/queries/player';
import { getPlayerNationalTeams } from '@/lib/db/queries/player-national-teams';
import { hydrateFixtures } from '@/lib/db/queries-hydrate';
import { getTeamWindowRows } from '@/lib/db/queries/team-page';
import { getCachedCompetition } from '@/lib/competitions/cached-competition';
import { competitionDisplayName } from '@/lib/competitions/display-name';
import { getCurrentBotolaClubIds } from '@/lib/competitions/botola-clubs';
import { resolveBotolaEditionLink } from '@/lib/competitions/botola-edition-links';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { IntentLink } from '@/components/shared/IntentLink';
import { findEntryByCompetitionId } from '@/lib/constants/competitions-mega-menu';
import { getLocalizedCountryName } from '@/lib/constants/country-names-i18n';
import { getDirectoryCountry } from '@/lib/directory/country';
import { BASE_URL } from '@/lib/constants/site';
import { buildBotolaPlayerMeta, buildCoveredPlayerMeta } from '@/lib/seo/hub-metadata';
import { buildPlayerMetaForPilot } from '@/lib/seo/player-title-pilot';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';
import { isPlayerIndexable } from '@/lib/seo/indexable';
import { playerProfileName, teamLabel } from '@/lib/i18n/localized-names';
import { playerHref } from '@/lib/seo/person-paths';
import { countryDirectoryPath } from '@/lib/seo/country-directory-url';
import { clubCountryCode } from '@/lib/team/club-countries';
import { teamHref } from '@/lib/team/hub-paths';
import { PLAYER_TAB_HASHES } from '@/lib/i18n/locale-switch-path';
import { isUnderage } from '@/lib/utils/age';
import '@/components/match/centre/match-centre.css';
import '@/components/league/competition-page.css';
import '@/components/home/home-page.css';
import '@/components/player/player-page.css';

interface PageProps {
  params: Promise<{ locale: string; slug: string[] }>;
}

const baseUrl = BASE_URL;

function visiblePlayerSeasonYear(now: Date): number {
  return now.getFullYear() - (now.getMonth() < 7 ? 1 : 0);
}

const getVisiblePlayerSeasonStats = cache(async (playerId: number) => {
  const now = new Date();
  const maxSeasonYear = visiblePlayerSeasonYear(now);
  const stats = await getPlayerSeasonStats(db, playerId);
  return stats.filter(
    (stat) =>
      stat.seasonYear <= maxSeasonYear ||
      (stat.seasonStartDate != null && new Date(stat.seasonStartDate) <= now),
  );
});

async function hasCurrentBotolaClub(club: PlayerDetail['currentClub']): Promise<boolean> {
  if (!club) return false;
  const country = clubCountryCode(club.id, club.countryCode);
  return (
    (country == null || country === 'MA') && (await getCurrentBotolaClubIds()).includes(club.id)
  );
}

// ── Metadata ──

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, slug: rawSlug } = await params;
  const typedLocale = locale as Locale;
  const playerSlug = rawSlug.map(decodeURIComponent).pop() ?? '';
  const player = await getPlayerBySlug(db, playerSlug);

  // Unknown player → noindex. Middleware returns the real 404 (or 503 if the DB is down) before
  // this runs; the body still notFound()s so a request that skips middleware gets the 404 UI.
  if (!player) return { title: 'Player | DimaScore', robots: { index: false, follow: false } };

  // Prefer the FULL name (firstname + lastname) for the SEO title where available; fall back to the
  // short display name (Phase 16 · Task H). Matches the JSON-LD/breadcrumb name below.
  const name = playerProfileName(player, typedLocale, playerSlug);
  // Index policy (src/lib/seo/indexable.ts): Moroccan nationals, or a current team + current/
  // previous-season stats. Runs the same SQL as the sitemap, so page and sitemap agree.
  const [indexable, botolaPlayer, seasonStats] = await Promise.all([
    isPlayerIndexable(db, player.id, player.slug),
    hasCurrentBotolaClub(player.currentClub),
    getVisiblePlayerSeasonStats(player.id),
  ]);
  const club = player.currentClub ? teamLabel(player.currentClub, typedLocale) : undefined;
  const botolaMeta =
    botolaPlayer && club
      ? buildBotolaPlayerMeta({
          player: name,
          club,
          locale: typedLocale,
          hasSeasonStats: seasonStats.length > 0,
        })
      : null;
  const { title, description } =
    botolaMeta ??
    (await buildPlayerMetaForPilot(
      {
        playerId: player.id,
        indexable,
        player: name,
        locale: typedLocale,
        club,
        position: player.position,
      },
      buildCoveredPlayerMeta({
        player: name,
        club,
        locale: typedLocale,
        hasSeasonStats: seasonStats.length > 0,
      }),
    ));
  // Canonical uses the resolved stored slug (not the requested one) so a soft-rendered variant
  // still declares the true URL — the SEO consolidation signal, alongside the self-heal redirect.
  const pageUrl = `${baseUrl}${playerHref(locale, player.slug)}`;

  const languages: Record<string, string> = {};
  for (const loc of locales) {
    languages[loc] = `${baseUrl}${playerHref(loc, player.slug)}`;
  }
  languages['x-default'] = `${baseUrl}${playerHref(defaultLocale, player.slug)}`;

  return {
    title: `${title} | DimaScore`,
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

export default async function PlayerPage({ params }: PageProps) {
  const { locale, slug: rawSlug } = await params;
  const typedLocale = locale as Locale;
  const playerSlug = rawSlug.map(decodeURIComponent).pop() ?? '';

  const player = await getPlayerBySlug(db, playerSlug);
  if (!player) notFound();
  // Canonical URL uses the stored slug; 301 any stale/variant name-part (resolution was by ID).
  if (player.slug !== playerSlug) {
    permanentRedirect(playerHref(locale, player.slug));
  }

  const playerName = playerProfileName(player, typedLocale, playerSlug);
  const club = player.currentClub;
  const now = new Date();
  const currentYear = now.getFullYear();
  const maxSeasonYear = visiblePlayerSeasonYear(now);
  const goalkeeper = player.position === 'Goalkeeper';

  const [
    clubRows,
    seasonStats,
    transfers,
    trophies,
    recentMatches,
    nationalTeams,
    directoryCountry,
    tBc,
    tPlayer,
    tLeague,
    tTeam,
    tMenu,
  ] = await Promise.all([
    club ? getTeamWindowRows(db, club.id, currentYear - 1) : [],
    getVisiblePlayerSeasonStats(player.id),
    getPlayerTransfers(db, player.id),
    getPlayerTrophies(db, player.id),
    getPlayerRecentMatches(db, player.id),
    getPlayerNationalTeams(player.id),
    player.nationalityCode
      ? getDirectoryCountry(player.nationalityCode, typedLocale).catch(() => null)
      : null,
    getTranslations({ locale, namespace: 'breadcrumb' }),
    getTranslations({ locale, namespace: 'playerPage' }),
    getTranslations({ locale, namespace: 'leaguePage' }),
    getTranslations({ locale, namespace: 'teamHub' }),
    getTranslations({ locale, namespace: 'megaMenu' }),
  ]);

  const ordered = orderedPlayerStats(seasonStats, club?.id);
  const profile = verifiedPlayerProfile(player, maxSeasonYear);

  const availableFixtures = clubRows.filter(
    (row) => row.homeTeamId != null && row.awayTeamId != null,
  );
  const liveFixture = availableFixtures.find(
    (row) => getMatchState(row.statusCode, row.kickoffAt, now) === 'live',
  );
  const scheduledFixture = availableFixtures.find(
    (row) => getMatchState(row.statusCode, row.kickoffAt, now) === 'upcoming',
  );
  const fixture = liveFixture ?? scheduledFixture;
  const botolaYears = [
    ...ordered
      .filter((stat) => stat.competitionId === LEAGUE_IDS.BOTOLA_PRO_1 && !stat.teamIsNational)
      .map((stat) => stat.seasonYear),
    ...recentMatches
      .filter((match) => match.competitionId === LEAGUE_IDS.BOTOLA_PRO_1)
      .map((match) => match.seasonYear),
  ];
  const clubBotolaYears = availableFixtures
    .filter((match) => match.competitionId === LEAGUE_IDS.BOTOLA_PRO_1)
    .map((match) => match.seasonYear);
  const [featuredFixtures, competition, linkedStats, botolaEdition] = await Promise.all([
    fixture ? hydrateFixtures(db, [fixture]) : [],
    fixture?.competitionId != null ? getCachedCompetition(fixture.competitionId) : null,
    linkPlayerCompetitionStats(ordered, typedLocale),
    resolveBotolaEditionLink(typedLocale, '/stats', botolaYears, clubBotolaYears),
  ]);
  const statsSummary = playerSeasonHighlight(linkedStats, club?.id);
  const botolaStatsLink =
    botolaEdition && botolaEdition.href !== statsSummary?.competitionHref ? (
      <IntentLink className="player-section-link" href={botolaEdition.href}>
        {tPlayer.rich('competitionStatsLink', {
          competition: tMenu('botolaPro'),
          season: formatSeasonLabel(botolaEdition.year),
          seasonLabel: (label) => <bdi>{label}</bdi>,
        })}
      </IntentLink>
    ) : null;
  const featured = featuredFixtures[0];
  const entry = competition ? findEntryByCompetitionId(competition.id) : null;
  const competitionName = competitionDisplayName(
    competition?.name,
    typedLocale,
    entry && tMenu.has(entry.labelKey) ? tMenu(entry.labelKey) : null,
  );

  const lastRatings = recentMatches
    .flatMap(({ rating }) => (rating != null && rating > 0 ? [rating] : []))
    .slice(0, 5)
    .reverse();

  const nationality = getLocalizedCountryName(player.nationalityCode, locale);
  const nationalityHref = directoryCountry
    ? countryDirectoryPath(typedLocale, directoryCountry.code)
    : undefined;
  const breadcrumbs: BreadcrumbSegment[] = [
    { label: tBc('football'), href: `/${locale}` },
    ...(nationality ? [{ label: nationality, href: nationalityHref }] : []),
    { label: playerName },
  ];
  const pageUrl = `${baseUrl}${playerHref(typedLocale, player.slug)}`;
  const entityId = playerEntityId(baseUrl, player.id);
  const clubId = clubTeamEntityId(baseUrl, club);
  const clubName = club ? teamLabel(club, typedLocale) : null;
  const affiliation =
    club && clubId && clubName
      ? { '@id': clubId, url: `${baseUrl}${teamHref(typedLocale, club)}`, name: clubName }
      : null;
  const publicPhoto = isUnderage(player.birthDate) ? null : player.photoUrl;
  const hashes = PLAYER_TAB_HASHES[typedLocale];
  const legacyHashes = Object.values(PLAYER_TAB_HASHES);
  const tabs = [
    {
      key: 'overview',
      hash: 'overview',
      labelKey: 'overview',
      content: (
        <>
          {!statsSummary && recentMatches.length === 0 && (
            <p className="player-empty">{tPlayer('noSeasonData')}</p>
          )}
          {(statsSummary || botolaStatsLink) && (
            <section className="player-section">
              <div className="player-section-heading">
                <h2>{tPlayer(statsSummary ? 'latestAvailableStats' : 'seasonOverview')}</h2>
                {statsSummary ? (
                  <a className="player-section-link" href={`#${encodeURIComponent(hashes.season)}`}>
                    {tLeague('allStats')}
                  </a>
                ) : (
                  botolaStatsLink
                )}
              </div>
              {statsSummary && (
                <>
                  <PlayerStatSummary
                    stat={statsSummary}
                    locale={typedLocale}
                    goalkeeper={goalkeeper}
                    compact
                  />
                  {botolaStatsLink && (
                    <div className="player-section-heading">{botolaStatsLink}</div>
                  )}
                </>
              )}
            </section>
          )}
          {recentMatches.length > 0 && (
            <section className="player-section">
              <div className="player-section-heading">
                <h2>{tPlayer('recentAppearances')}</h2>
                <a className="player-section-link" href="#matches">
                  {tTeam('allMatches')}
                </a>
              </div>
              <PlayerRecentMatches
                matches={recentMatches.slice(0, 2)}
                locale={typedLocale}
                compact
              />
            </section>
          )}
        </>
      ),
    },
    {
      key: 'matches',
      hash: 'matches',
      labelKey: 'matches',
      content: (
        <>
          <section className="player-section">
            <h2>{tPlayer('recordedAppearances')}</h2>
            <PlayerRecentMatches matches={recentMatches} locale={typedLocale} />
          </section>
          <PlayerRecentForm lastRatings={lastRatings} />
        </>
      ),
    },
    {
      key: 'season',
      hash: hashes.season,
      hashAliases: ['stats', ...legacyHashes.map((labels) => labels.season)],
      labelKey: 'stats',
      content: (
        <PlayerSeasonStats
          stats={linkedStats}
          locale={typedLocale}
          goalkeeper={goalkeeper}
          currentTeamId={club?.id}
        />
      ),
    },
    {
      key: 'career',
      hash: hashes.career,
      hashAliases: legacyHashes.flatMap((labels) => [labels.career, labels.trophies]),
      labelKey: 'career',
      content: (
        <>
          <PlayerCareerTable stats={linkedStats} locale={typedLocale} />
          <PlayerTransfers transfers={transfers} locale={typedLocale} />
          <PlayerTrophies trophies={trophies} />
        </>
      ),
    },
  ];

  return (
    <div className={`mc ${mcFont.variable}`}>
      <div className="mc-mainarea">
        <div className="pl pl-page player-page pl-home-cards">
          <SeoBreadcrumb segments={breadcrumbs} compact emitJsonLd={false} />
          <JsonLd
            graph={buildGraph(
              buildWebPage({
                url: pageUrl,
                name: playerName,
                locale: typedLocale,
                baseUrl,
                hasBreadcrumb: true,
                primaryImage: publicPhoto,
                mainEntityId: entityId,
              }),
              buildPerson({
                url: pageUrl,
                name: playerName,
                entityId,
                nationality,
                image: publicPhoto,
                affiliation,
              }),
              buildBreadcrumbList(breadcrumbs, pageUrl, baseUrl),
            )}
          />
          <PlayerPageHeader
            player={player}
            locale={typedLocale}
            profile={profile}
            countryHref={nationalityHref}
          />
          <div className="pl-layout player-layout">
            <div className="player-content">
              <CenterTabs tabs={tabs} competitionStyle />
            </div>
            <aside className="pl-side player-rail" aria-label={tPlayer('playerInfo')}>
              {featured && (
                <section className="player-section">
                  <h2>{tPlayer(liveFixture ? 'liveClubMatch' : 'nextClubMatch')}</h2>
                  <div className="pl-coming">
                    <div className="upgrid">
                      <UpcomingCard
                        fixture={featured}
                        locale={typedLocale}
                        kind={competitionName}
                        homeLayout
                      />
                    </div>
                  </div>
                </section>
              )}
              <PlayerInfoCard
                player={player}
                locale={typedLocale}
                profile={profile}
                nationalTeams={nationalTeams}
              />
            </aside>
          </div>
          <PlayerMediaSection playerId={player.id} locale={typedLocale} />
        </div>
      </div>
    </div>
  );
}
