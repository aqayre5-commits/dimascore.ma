'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Tv } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { TeamMark } from '@/components/shared/TeamMark';
import { IntentLink } from '@/components/shared/IntentLink';
import { useFollows } from '@/hooks/useFollows';
import { useLiveFixtures } from '@/hooks/useLiveFixtures';
import { useMounted } from '@/hooks/useMounted';
import { competitionDisplayName } from '@/lib/competitions/display-name';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { findEntryByCompetitionId } from '@/lib/constants/competitions-mega-menu';
import type {
  HomeFeaturedMatch as FeaturedItem,
  HomeFeaturedSnapshot,
} from '@/lib/home/editorial-types';
import { isLive } from '@/lib/match-status';
import type { HomePlayerStatsSnapshot } from '@/lib/home/player-stats';
import type { StandingRow } from '@/lib/db/queries';
import type { Locale } from '@/lib/i18n/config';
import {
  CompetitionMatchRow,
  HomeFeaturedMatch,
  type HomeFeaturedLabels,
  StandingsTable,
  UpcomingCard,
} from '@/components/league/template/CompetitionBits';
import { StagePicker } from '@/components/league/template/StagePicker';
import { homeDateHref } from '@/lib/home/date-routes';
import { tvScheduleHref } from '@/lib/tv-schedule/paths';
import { HomePlayerStats, type HomePlayerStatsLabels } from './HomePlayerStats';
import {
  filterHome,
  groupByCompetition,
  homeDayKey,
  pickStandingsLeague,
  rankFrom,
  type HomeFilter,
  type HomeFixture,
} from '@/lib/home/model';
import '@/components/league/competition-page.css';
import '@/components/league/cup-page.css';
import './home-page.css';

export interface HomeCompetitionMeta {
  name: string;
  /** Competition page; null when it has none (e.g. Friendlies). */
  href: string | null;
  country: string | null;
  logo: string | null;
  priority: number;
}

export interface HomeStandingsOption {
  id: number;
  season: number;
  label: string;
  href: string;
  logo: string | null;
  rows: StandingRow[];
}

export interface HomeLabels extends HomeFeaturedLabels {
  heading: string;
  featuredMatch: string;
  comingUp: string;
  todaysMatches: string;
  chooseDay: string;
  all: string;
  live: string;
  upcoming: string;
  finished: string;
  liveStandings: string;
  chooseLeague: string;
  playerStats: HomePlayerStatsLabels;
  yesterday: string;
  noMatchesDay: string;
  noMatchesFilter: string;
  showAll: string;
}

export interface HomePageProps {
  locale: Locale;
  todayKey: string;
  selectedDay: string;
  datedView?: boolean;
  /** Snapshot time of the server data, used until the client clock takes over. */
  now: number;
  dayKeys: string[];
  fixtures: HomeFixture[];
  competitions: Record<number, HomeCompetitionMeta>;
  editorialOrder: number[];
  standings: HomeStandingsOption[];
  initialTopScorers?: HomePlayerStatsSnapshot;
  featured: HomeFeaturedSnapshot | null;
  labels: HomeLabels;
}

const INTL: Record<Locale, string> = { en: 'en-GB', fr: 'fr-FR', ar: 'ar-MA' };

function shortDate(key: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL[locale], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${key}T12:00:00Z`));
}

export function HomePage({
  locale,
  todayKey,
  selectedDay,
  datedView = false,
  now: snapshot,
  dayKeys,
  fixtures,
  competitions,
  editorialOrder,
  standings,
  initialTopScorers,
  featured,
  labels,
}: HomePageProps) {
  const { followedComps } = useFollows();
  const tMenu = useTranslations('megaMenu');
  const tTopbar = useTranslations('topbar');
  const mounted = useMounted();
  const livePatches = useLiveFixtures();
  // The app shell can fill the query cache before Home hydrates. Keep its first render
  // on the server snapshot, then apply the latest live fixtures and featured selection.
  const patches = mounted ? livePatches : null;
  const [nowMs, setNowMs] = useState(snapshot);
  const [filter, setFilter] = useState<HomeFilter>('all');
  const [leagueChoice, setLeagueChoice] = useState<number | null>(null);

  const { data: selection } = useQuery<HomeFeaturedSnapshot>({
    queryKey: ['home-featured-morocco'],
    enabled: !datedView,
    initialData: featured ?? undefined,
    staleTime: (query) =>
      Math.max(0, (query.state.data?.refreshAt ?? 0) - query.state.dataUpdatedAt),
    initialDataUpdatedAt: featured?.observedAt,
    refetchInterval: (query) => {
      const untilRefresh = (query.state.data?.refreshAt ?? 0) - Date.now();
      if (untilRefresh <= 0) return 5_000;
      return Math.max(1_000, Math.min(60_000, untilRefresh));
    },
    refetchOnWindowFocus: 'always',
    refetchIntervalInBackground: false,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/v1/home/featured', { signal });
      if (!response.ok) throw new Error(`Homepage ranking unavailable (${response.status})`);
      return response.json();
    },
  });

  const liveSelection =
    mounted && selection && selection.observedAt >= (featured?.observedAt ?? 0)
      ? selection
      : featured;
  const newestSelection = datedView ? null : liveSelection;

  function featuredCompetitionName(item: FeaturedItem): string {
    const competition = item.competition;
    const key = findEntryByCompetitionId(competition.id)?.labelKey;
    return competitionDisplayName(
      competition.name,
      locale,
      key && tMenu.has(key) ? tMenu(key) : null,
      competition.slug,
    );
  }

  useEffect(() => {
    const start = window.setTimeout(() => setNowMs(Date.now()), 0);
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(id);
    };
  }, []);

  const now = useMemo(() => new Date(nowMs), [nowMs]);
  const rank = useMemo(() => rankFrom(editorialOrder), [editorialOrder]);
  const priority = (id: number) => competitions[id]?.priority ?? 100;

  const patched = useMemo(() => {
    if (!patches?.size) return fixtures;
    return fixtures.map((f) => {
      const p = patches.get(f.id);
      if (!p || (p.liveRevision ?? 0) < (f.liveRevision ?? 0)) return f;
      return {
        ...f,
        ...p,
        competitionId: f.competitionId,
        seasonYear: f.seasonYear,
        awaitingUpdate: p.awaitingUpdate ?? (p.statusCode === f.statusCode && f.awaitingUpdate),
      };
    });
  }, [fixtures, patches]);

  const dayFixtures = useMemo(
    () => patched.filter((f) => homeDayKey(f) === selectedDay),
    [patched, selectedDay],
  );
  const heroItem = newestSelection?.hero;
  const coming = newestSelection?.upcoming ?? [];
  let hero: HomeFixture | null = heroItem
    ? { ...heroItem.fixture, kickoffAt: new Date(heroItem.fixture.kickoffAt) }
    : null;
  if (hero && isLive(hero.statusCode)) {
    const patch = patches?.get(hero.id);
    // The score may update within the live slot. Kick-off and full-time move slots together
    // only when the edition publishes its next selection.
    if (
      patch &&
      isLive(patch.statusCode) &&
      (patch.liveRevision ?? 0) >= (hero.liveRevision ?? 0)
    ) {
      hero = { ...hero, ...patch, competitionId: hero.competitionId, seasonYear: hero.seasonYear };
    }
  }
  const groups = useMemo(
    () => groupByCompetition(filterHome(dayFixtures, filter, now), followedComps, rank, priority),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dayFixtures, filter, now, followedComps, rank, competitions],
  );

  const dayWord = (key: string) =>
    key === todayKey
      ? labels.today
      : dayKeys.indexOf(key) === dayKeys.indexOf(todayKey) - 1
        ? labels.yesterday
        : dayKeys.indexOf(key) === dayKeys.indexOf(todayKey) + 1
          ? labels.tomorrow
          : shortDate(key, locale);
  const standingIds = standings.map((s) => s.id);
  const leagueId = leagueChoice ?? pickStandingsLeague(standingIds, dayFixtures, now);
  const league = standings.find((s) => s.id === leagueId) ?? standings[0];
  const statsLeague =
    leagueChoice == null
      ? (standings.find((s) => s.id === LEAGUE_IDS.BOTOLA_PRO_1) ?? league)
      : league;
  const leagueFixtures = useMemo(
    () => (league ? patched.filter((f) => f.competitionId === league.id) : []),
    [patched, league],
  );

  const filters: HomeFilter[] = ['all', 'live', 'upcoming', 'finished'];
  const filterLabel: Record<HomeFilter, string> = {
    all: labels.all,
    live: labels.live,
    upcoming: labels.upcoming,
    finished: labels.finished,
  };

  const FixtureHeading = datedView || locale === 'fr' ? 'h1' : 'h2';
  const fixtureHeading = FixtureHeading === 'h1' ? labels.heading : labels.todaysMatches;

  return (
    <div className="pl ds-home">
      {FixtureHeading === 'h2' && <h1 className="ds-home-vh">{labels.heading}</h1>}
      <div
        className={
          datedView
            ? 'overall dated-matches'
            : `overall ${hero ? 'has-feature' : 'no-feature'} ${coming.length ? 'has-coming' : 'no-coming'}`
        }
      >
        {hero && heroItem ? (
          <section className="feature" aria-label={labels.featuredMatch}>
            <HomeFeaturedMatch
              fixture={hero}
              competitionName={featuredCompetitionName(heroItem)}
              locale={locale}
              labels={labels}
              now={nowMs}
              homeLayout
            />
          </section>
        ) : null}
        {coming.length > 0 ? (
          <section className="soon" aria-label={labels.comingUp}>
            <div className="upgrid">
              {coming.map((item) => (
                <UpcomingCard
                  key={item.fixture.id}
                  fixture={{ ...item.fixture, kickoffAt: new Date(item.fixture.kickoffAt) }}
                  locale={locale}
                  kind={featuredCompetitionName(item)}
                  now={nowMs}
                  homeLayout
                />
              ))}
            </div>
          </section>
        ) : null}
        <section className="matches" aria-labelledby="home-matches-title">
          <div className="sectionhead">
            <FixtureHeading id="home-matches-title">{fixtureHeading}</FixtureHeading>
            <div className="home-matches-actions">
              <StagePicker
                label={labels.chooseDay}
                current={selectedDay}
                options={dayKeys.map((k) => ({
                  slug: k,
                  label: shortDate(k, locale),
                  detail: dayWord(k),
                }))}
                hrefFor={(k) => (k === todayKey ? `/${locale}` : homeDateHref(locale, k))}
              />
              <Link
                href={tvScheduleHref(locale, { date: selectedDay })}
                prefetch={false}
                className="tv-schedule-context-link"
              >
                <Tv size={15} aria-hidden="true" />
                {tTopbar('tvSchedule')}
              </Link>
            </div>
          </div>
          <div className="tabs" role="group" aria-label={fixtureHeading}>
            {filters.map((key) => (
              <button
                key={key}
                type="button"
                className="tab"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {filterLabel[key]}
              </button>
            ))}
          </div>
          {dayFixtures.length === 0 ? (
            <p className="empty">{labels.noMatchesDay}</p>
          ) : groups.length === 0 ? (
            <p className="empty">
              {labels.noMatchesFilter}{' '}
              <button type="button" className="link" onClick={() => setFilter('all')}>
                {labels.showAll}
              </button>
            </p>
          ) : (
            groups.map((g) => {
              const comp = competitions[g.competitionId];
              return (
                <section key={g.competitionId} className="leaguegroup">
                  <div className="ghead">
                    {comp?.href ? (
                      <IntentLink href={comp.href}>
                        <strong>{comp.name}</strong>
                      </IntentLink>
                    ) : (
                      <strong>{comp?.name}</strong>
                    )}
                    {comp?.country ? <span>· {comp.country}</span> : null}
                  </div>
                  {g.fixtures.map((f) => (
                    <CompetitionMatchRow key={f.id} fixture={f} locale={locale} minute={f.minute} />
                  ))}
                </section>
              );
            })
          )}
        </section>
        {league ? (
          <div className="standings">
            <section aria-labelledby="home-standings-title">
              <h2 id="home-standings-title">{labels.liveStandings}</h2>
              <div className="stand-controls">
                <StagePicker
                  label={labels.chooseLeague}
                  current={String(league.id)}
                  options={standings.map((s) => ({
                    slug: String(s.id),
                    label: s.label,
                    icon: (
                      <TeamMark
                        compact
                        className="mark"
                        src={s.logo}
                        name={s.label}
                        variant="competition"
                      />
                    ),
                  }))}
                  hrefFor={(slug) => standings.find((s) => String(s.id) === slug)?.href ?? '#'}
                  onSelect={(slug) => setLeagueChoice(Number(slug))}
                />
              </div>
              <StandingsTable
                key={`${league.id}-${league.season}`}
                standings={league.rows}
                fixtures={leagueFixtures}
                locale={locale}
                split="overall"
                caption={`${labels.liveStandings} · ${league.label}`}
                plain
              />
            </section>
            <HomePlayerStats
              competitionId={statsLeague.id}
              competitionName={statsLeague.label}
              season={statsLeague.season}
              locale={locale}
              labels={labels.playerStats}
              initialTopScorers={initialTopScorers}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
