'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Tv } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { mcFont } from '@/components/match/centre/font';
import type { FixtureWithTeams, StandingRow } from '@/lib/db/queries';
import type { LeaguePlayerStatsSource, RoundInfo, TopPlayerRow } from '@/lib/db/queries/league';
import type { PremierLeagueCleanSheets } from '@/lib/db/queries/premier-league-clean-sheets';
import type { Locale } from '@/lib/i18n/config';
import type { CompetitionTabHashes } from '@/lib/competitions/league-navigation';
import type { CompetitionTab } from '@/lib/seo/competition-tab-redirects';
import { tvScheduleHref } from '@/lib/tv-schedule/paths';
import {
  MATCHWEEK_QUERY_PARAM,
  parseMatchweekQueryValue,
} from '@/lib/competitions/matchweek-query';
import { LeagueNavigation } from './LeagueNavigation';
import { LeagueMatchweekPicker } from './LeagueMatchweekPicker';
import { localizeRound } from '@/lib/i18n/feed-labels';
import { botolaPageContent, botolaRoundStageLabel } from '@/lib/competitions/botola-page-content';
import { botolaRoundPath } from '@/lib/seo/botola-round-urls';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { PREMIER_LEAGUE_ID } from '@/lib/competitions/premier-league-featured';
import { formatDateLabel } from '@/lib/utils/date';
import { useViewerTimeZone } from '@/components/shared/LocalTime';
import {
  uniqueDayKeys,
  defaultDayKey,
  buildMatchweekOptions,
  listedRoundFixtures,
  groupFixturesByDay,
  fixtureDayKey,
  type TableSplit,
} from '@/lib/competitions/template-model';
import {
  CompetitionIdentity,
  HomeFeaturedMatch,
  type CompetitionHomeCards,
  UpcomingRail,
  CompetitionMatchRow,
  StandingsTable,
  StatsBoard,
  ClubDirectory,
  type CompetitionClub,
  PeriodSelect,
  mapScorers,
  mapAssists,
  usePatchedFixtures,
  useCompetitionOverview,
} from './CompetitionBits';
import '../competition-page.css';
import '@/components/home/home-page.css';

export type { CompetitionHomeCards } from './CompetitionBits';

export function LeagueStatsPanel({
  topScorers,
  topAssists,
  ...stats
}: {
  topScorers: TopPlayerRow[];
  topAssists: TopPlayerRow[];
  cleanSheets: PremierLeagueCleanSheets;
  locale: Locale;
  playerCount: number;
  throughLabel: string | null;
  showMetricHeading?: boolean;
  leaderSources?: Record<'goals' | 'assists', LeaguePlayerStatsSource | null>;
  renderCollapsedScorerRows?: boolean;
  linkClubs?: boolean;
}) {
  return (
    <StatsBoard {...stats} scorers={mapScorers(topScorers)} assists={mapAssists(topAssists)} />
  );
}

export interface CompetitionPageProps {
  locale: Locale;
  competitionId: number;
  competitionName: string;
  heading?: string;
  botolaContent?: {
    identity: string;
    teams: string;
    programme?: { href: string; label: string };
  };
  calendarLink?: { href: string; label: string };
  roundNavigation?: { previous?: string; next?: string };
  logoSrc: string | null;
  invertLogo: boolean;
  countryName: string | null;
  countryHref?: string;
  countryFlag: string | null;
  seasonYear: number;
  seasonLabel: string;
  availableSeasons: { year: number; isCurrent: boolean }[];
  currentSeasonYear?: number | null;
  basePath: string;
  seasonLinks?: Readonly<Record<number, string>>;
  hashes: CompetitionTabHashes;
  trackerHref?: string;
  fixtures: FixtureWithTeams[];
  standings: StandingRow[];
  rounds: RoundInfo[];
  roundPageHrefs?: Readonly<Record<number, string>>;
  defaultRound: number;
  selectedMatchweek?: number;
  sectionHrefs?: Partial<Record<TabKey, string>>;
  initialTab?: 'overview' | 'fixtures';
  section?: CompetitionTab;
  sectionAnchors?: readonly string[];
  clubs: CompetitionClub[];
  tableCaption?: string;
  fixturesHeading?: string;
  standingsHeading?: string;
  homeCards: CompetitionHomeCards;
  stats: ReactNode;
  teamOfWeek: ReactNode;
}

const TAB_KEYS = ['overview', 'fixtures', 'standings', 'stats', 'teams'] as const;
type TabKey = (typeof TAB_KEYS)[number];

function hashToKey(hashes: CompetitionTabHashes, hash: string): TabKey | null {
  try {
    hash = decodeURIComponent(hash);
  } catch {
    return null;
  }

  const entries: [TabKey, string][] = [
    ['overview', hashes.overview],
    ['fixtures', hashes.fixtures],
    ['standings', hashes.standings],
    ['stats', hashes.stats],
    ['teams', hashes.teams],
  ];
  if (TAB_KEYS.includes(hash as TabKey)) return hash as TabKey;
  const found = entries.find(([, h]) => h === hash);
  return found ? found[0] : null;
}

function initScript(hashes: CompetitionTabHashes): string {
  const map: Record<string, TabKey> = {
    [hashes.overview]: 'overview',
    [hashes.fixtures]: 'fixtures',
    [hashes.standings]: 'standings',
    [hashes.stats]: 'stats',
    [hashes.teams]: 'teams',
    overview: 'overview',
    fixtures: 'fixtures',
    standings: 'standings',
    stats: 'stats',
    teams: 'teams',
  };
  return `(function(){try{var r=document.currentScript.parentElement;var h=decodeURIComponent(location.hash.slice(1));var a=${JSON.stringify(
    map,
  )};if(Object.hasOwn(a,h))r.setAttribute('data-tab',a[h]);}catch(e){}})();`;
}

export function CompetitionPage({
  locale,
  competitionId,
  competitionName,
  heading,
  botolaContent,
  calendarLink,
  roundNavigation,
  logoSrc,
  invertLogo,
  countryName,
  countryHref,
  countryFlag,
  seasonYear,
  seasonLabel,
  availableSeasons,
  currentSeasonYear,
  basePath,
  seasonLinks,
  hashes,
  trackerHref,
  fixtures,
  standings,
  rounds,
  roundPageHrefs,
  defaultRound,
  selectedMatchweek,
  sectionHrefs,
  initialTab = 'overview',
  section,
  sectionAnchors = [],
  clubs,
  tableCaption,
  fixturesHeading,
  standingsHeading,
  homeCards,
  stats,
  teamOfWeek,
}: CompetitionPageProps) {
  const t = useTranslations('leaguePage');
  const tTopbar = useTranslations('topbar');
  const isBotolaPro = competitionId === LEAGUE_IDS.BOTOLA_PRO_1;
  const isBotolaLeague = isBotolaPro || competitionId === LEAGUE_IDS.BOTOLA_2;
  const tTracker = useTranslations('standingsTracker');
  const teamsLabel = useTranslations('chrome')('teams');
  const rootRef = useRef<HTMLDivElement>(null);
  const patched = usePatchedFixtures(fixtures);
  const timeZone = useViewerTimeZone();
  const [tab, setTab] = useState<TabKey>(initialTab);
  const isPremierLeague = competitionId === PREMIER_LEAGUE_ID;

  const {
    hero: featured,
    rail: rightRail,
    railKind,
    now: cardTime,
  } = useCompetitionOverview(
    patched,
    competitionId,
    seasonYear,
    seasonYear === currentSeasonYear,
    homeCards,
  );
  const now = useMemo(() => new Date(cardTime), [cardTime]);

  const days = useMemo(() => uniqueDayKeys(patched, timeZone), [patched, timeZone]);
  const [day, setDay] = useState(() => defaultDayKey(patched, now));
  const selectedDay = days.includes(day)
    ? day
    : defaultDayKey(patched, timeZone ? now : new Date(), timeZone);
  const usesMatchweekNavigation = section === 'fixtures' && !roundNavigation;
  const [round, setRound] = useState(selectedMatchweek ?? defaultRound);
  const [split, setSplit] = useState<TableSplit>('overall');

  const matchweeks = useMemo(
    () =>
      buildMatchweekOptions(patched, rounds, locale, (n, label) => {
        if (isBotolaLeague) {
          return locale === 'en'
            ? tTracker('shortMatchweek', { number: n })
            : t('roundNumber', { n });
        }
        return localizeRound(label, locale) || t('roundNumber', { n });
      }),
    [patched, rounds, locale, t, tTracker, isBotolaLeague],
  );
  const currentWeek =
    matchweeks.find((w) => w.roundNumber === round) ??
    (usesMatchweekNavigation
      ? matchweeks.find((w) => w.roundNumber === defaultRound)
      : undefined) ??
    (roundNavigation ? undefined : matchweeks[0]);
  const fixtureRound = usesMatchweekNavigation ? (currentWeek?.roundNumber ?? defaultRound) : round;
  const tvMatchweek =
    currentWeek && currentWeek.roundNumber > 0 ? currentWeek.roundNumber : undefined;
  const FixtureDateHeading = (roundNavigation || roundPageHrefs) && !fixturesHeading ? 'h2' : 'h3';
  const roundPageHref =
    usesMatchweekNavigation && tvMatchweek != null
      ? competitionId === LEAGUE_IDS.BOTOLA_PRO_1
        ? botolaRoundPath(locale, tvMatchweek, seasonYear)
        : roundPageHrefs?.[tvMatchweek]
      : undefined;
  const roundPageLink =
    roundPageHref && tvMatchweek != null
      ? {
          href: roundPageHref,
          label: botolaPageContent(locale).roundPage,
          round:
            botolaRoundStageLabel(competitionId, seasonYear, tvMatchweek, locale) ??
            t('roundNumber', { n: tvMatchweek }),
        }
      : null;

  const dayFixtures = useMemo(
    () => patched.filter((f) => fixtureDayKey(f, timeZone) === selectedDay),
    [patched, selectedDay, timeZone],
  );
  const weekFixtures = useMemo(() => {
    const ids = new Set(currentWeek?.fixtureIds ?? []);
    return ids.size > 0
      ? patched.filter((f) => ids.has(f.id))
      : listedRoundFixtures(patched, fixtureRound);
  }, [patched, currentWeek, fixtureRound]);
  const weekGroups = useMemo(
    () => groupFixturesByDay(weekFixtures, timeZone),
    [weekFixtures, timeZone],
  );

  useEffect(() => {
    if (section) return;
    function apply() {
      const hash = window.location.hash.slice(1);
      const key = hashToKey(hashes, hash) ?? (isBotolaPro && hash === '' ? 'overview' : null);
      if (key) {
        setTab(key);
        rootRef.current?.setAttribute('data-tab', key);
      }
    }
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, [hashes, isBotolaPro, section]);

  useEffect(() => {
    if (!usesMatchweekNavigation) return;
    function restoreMatchweek() {
      const values = new URLSearchParams(window.location.search).getAll(MATCHWEEK_QUERY_PARAM);
      const selected = parseMatchweekQueryValue(values.length === 1 ? values[0] : undefined);
      setRound(selected ?? defaultRound);
    }
    window.addEventListener('popstate', restoreMatchweek);
    restoreMatchweek();
    return () => window.removeEventListener('popstate', restoreMatchweek);
  }, [defaultRound, usesMatchweekNavigation]);

  function selectMatchweek(roundNumber: number) {
    const url = new URL(window.location.href);
    url.searchParams.set(MATCHWEEK_QUERY_PARAM, String(roundNumber));
    window.history.pushState(null, '', url);
    setRound(roundNumber);
  }

  const select = useCallback(
    (key: TabKey) => {
      setTab(key);
      rootRef.current?.setAttribute('data-tab', key);
      const url = new URL(window.location.href);
      const previousHash = url.hash;
      url.hash = isBotolaPro && key === 'overview' ? '' : hashes[key];
      if (url.hash !== previousHash) {
        window.history.replaceState(null, '', url);
      }
    },
    [hashes, isBotolaPro],
  );

  const showProvisionalNote = !isPremierLeague;
  const programme = botolaContent?.programme ?? calendarLink;
  const programmeLink = programme && (
    <Link href={programme.href} className="pl-context-link" prefetch={false}>
      {programme.label}
    </Link>
  );
  const viewFixtures = botolaContent && sectionHrefs?.fixtures && dayFixtures.length > 0 && (
    <Link href={sectionHrefs.fixtures} className="pl-context-link" prefetch={false}>
      {t('viewFixtures')}
    </Link>
  );
  const rail = (
    <UpcomingRail
      fixtures={rightRail}
      locale={locale}
      heading={railKind === 'results' ? t('results') : homeCards.comingUp}
      competitionName={competitionName}
      competitionId={competitionId}
      homeLayout
      now={cardTime}
    />
  );

  return (
    <div
      className={`pl pl-page ${mcFont.variable} pl-home-cards`}
      data-pl-root
      data-premier-league={isPremierLeague || undefined}
      data-season={seasonLabel}
    >
      <CompetitionIdentity
        competitionId={competitionId}
        name={competitionName}
        heading={heading}
        logoSrc={logoSrc}
        invertLogo={invertLogo}
        countryName={countryName}
        countryHref={countryHref}
        countryFlag={countryFlag}
        seasonYear={seasonYear}
        availableSeasons={availableSeasons}
        currentSeasonYear={currentSeasonYear}
        locale={locale}
        basePath={basePath}
        seasonLinks={seasonLinks}
      />

      <div
        ref={rootRef}
        className="pl-panels"
        data-tab={section ?? tab}
        data-pl-tabs
        suppressHydrationWarning
      >
        {!section && <script dangerouslySetInnerHTML={{ __html: initScript(hashes) }} />}
        <LeagueNavigation
          locale={locale}
          name={competitionName}
          hashes={hashes}
          active={section ?? tab}
          includeTeams={clubs.length > 0 || isPremierLeague}
          trackerHref={trackerHref}
          sectionHrefs={sectionHrefs}
          selectOverviewInPlace={isBotolaPro && !section}
          leagueHref={section ? sectionHrefs?.overview : undefined}
          onSelect={section ? undefined : select}
        />

        {!section && (
          <div data-pl-panel="overview" className="pl-league-overview">
            <div className="pl-layout pl-overview">
              <section className="pl-feature">
                {featured ? (
                  <HomeFeaturedMatch
                    fixture={featured}
                    locale={locale}
                    competitionName={competitionName}
                    labels={homeCards}
                    now={cardTime}
                    homeLayout
                  />
                ) : (
                  <p className="pl-empty">{t('noFixturesAvailable')}</p>
                )}
              </section>
              {rail}
              <div className="pl-main">
                <section className="pl-schedule">
                  <div className="pl-head">
                    <h2 id="pl-day-heading">{t('fixtures')}</h2>
                    {days.length > 0 && (
                      <PeriodSelect
                        labelledBy="pl-day-heading"
                        value={selectedDay}
                        onChange={setDay}
                        display={formatDateLabel(selectedDay, locale, '', timeZone)}
                      >
                        {days.map((d) => (
                          <option key={d} value={d}>
                            {formatDateLabel(d, locale, '', timeZone)}
                          </option>
                        ))}
                      </PeriodSelect>
                    )}
                  </div>
                  {dayFixtures.length === 0 ? (
                    <p className="pl-empty">{t('noFixturesOnDay')}</p>
                  ) : (
                    dayFixtures.map((f) => (
                      <CompetitionMatchRow
                        key={f.id}
                        fixture={f}
                        locale={locale}
                        minute={f.minute}
                      />
                    ))
                  )}
                  {(viewFixtures || programmeLink) && (
                    <div className="pl-context-links">
                      {viewFixtures}
                      {programmeLink}
                    </div>
                  )}
                </section>
              </div>
              <div className="pl-side">
                <section className="pl-summary">
                  <div className="pl-head">
                    <h2>{t('standings')}</h2>
                  </div>
                  {standings.length > 0 ? (
                    <StandingsTable
                      standings={standings}
                      fixtures={patched}
                      locale={locale}
                      split="overall"
                      caption={tableCaption}
                      showProvisionalNote={showProvisionalNote}
                      plain
                      rowLimit={6}
                    />
                  ) : (
                    <p className="pl-empty">{t('comingSoon')}</p>
                  )}
                  {botolaContent && sectionHrefs?.standings && standings.length > 0 && (
                    <Link
                      href={sectionHrefs.standings}
                      className="pl-context-link"
                      prefetch={false}
                    >
                      {t('viewStandings')}
                    </Link>
                  )}
                </section>
                {teamOfWeek}
              </div>
            </div>
            {botolaContent && <p className="pl-botola-intro">{botolaContent.identity}</p>}
          </div>
        )}

        {(!section || section === 'fixtures') && (
          <div data-pl-panel="fixtures">
            {sectionAnchors.map((anchor) => (
              <span id={anchor} key={anchor} aria-hidden />
            ))}
            <div className="pl-mobile-top">{rail}</div>
            <div className="pl-layout">
              <div className="pl-main">
                {roundNavigation ? (
                  <nav className="pl-round-context" aria-label={t('round')}>
                    {roundNavigation.previous && (
                      <Link href={roundNavigation.previous} prefetch={false}>
                        {t('prevRound')}
                      </Link>
                    )}
                    {roundNavigation.next && (
                      <Link href={roundNavigation.next} prefetch={false}>
                        {t('nextRound')}
                      </Link>
                    )}
                  </nav>
                ) : usesMatchweekNavigation ? (
                  <div className="pl-fixture-tv-toolbar">
                    {currentWeek && (
                      <LeagueMatchweekPicker
                        competitionId={competitionId}
                        seasonYear={seasonYear}
                        weeks={matchweeks}
                        current={currentWeek}
                        onChange={selectMatchweek}
                      />
                    )}
                    {roundPageLink && (
                      <Link
                        href={roundPageLink.href}
                        prefetch={false}
                        className="pl-matchweek-round-link"
                        aria-label={`${roundPageLink.label} · ${roundPageLink.round}`}
                      >
                        {roundPageLink.label}
                      </Link>
                    )}
                    <Link
                      href={tvScheduleHref(locale, {
                        competition: competitionId,
                        season: tvMatchweek === undefined ? undefined : seasonYear,
                        matchweek: tvMatchweek,
                      })}
                      prefetch={false}
                      className="tv-schedule-context-link"
                    >
                      <Tv size={15} aria-hidden="true" />
                      {tTopbar('tvSchedule')}
                    </Link>
                  </div>
                ) : (
                  currentWeek && (
                    <div
                      className={
                        isBotolaLeague
                          ? 'ds-period-row ds-fixture-toolbar--round-label'
                          : 'ds-period-row'
                      }
                    >
                      <PeriodSelect
                        value={String(currentWeek.roundNumber)}
                        onChange={(v) => setRound(Number(v))}
                        display={
                          isBotolaLeague
                            ? currentWeek.openLabel
                            : currentWeek.rangeLabel || currentWeek.openLabel
                        }
                      >
                        {matchweeks.map((w) => (
                          <option key={w.roundNumber} value={w.roundNumber}>
                            {w.openLabel}
                          </option>
                        ))}
                      </PeriodSelect>
                    </div>
                  )
                )}
                {fixturesHeading && (
                  <div className="pl-head">
                    <h2>{fixturesHeading}</h2>
                  </div>
                )}
                {weekGroups.length === 0 ? (
                  <p className="pl-empty">{t('noFixtures')}</p>
                ) : (
                  weekGroups.map((g) => (
                    <div key={g.key}>
                      <FixtureDateHeading className="ghead">
                        {formatDateLabel(g.key, locale, '', timeZone)}
                      </FixtureDateHeading>
                      {g.fixtures.map((f) => (
                        <CompetitionMatchRow
                          key={f.id}
                          fixture={f}
                          locale={locale}
                          minute={f.minute}
                        />
                      ))}
                    </div>
                  ))
                )}
                {section === 'fixtures' && programmeLink}
              </div>
              <aside className="pl-side pl-aux-desktop">{rail}</aside>
            </div>
          </div>
        )}

        {(!section || section === 'standings') && (
          <div data-pl-panel="standings">
            {sectionAnchors.map((anchor) => (
              <span id={anchor} key={anchor} aria-hidden />
            ))}
            <div className="pl-mobile-top">{rail}</div>
            <div className="pl-layout">
              <div className="pl-main">
                {standingsHeading && standings.length > 0 && (
                  <div className="pl-head">
                    <h2>{standingsHeading}</h2>
                  </div>
                )}
                <div className="pl-controls" role="group" aria-label={t('standings')}>
                  {(['overall', 'home', 'away'] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={split === key}
                      onClick={() => setSplit(key)}
                    >
                      {t(key === 'overall' ? 'overall' : key)}
                    </button>
                  ))}
                </div>
                {standings.length > 0 ? (
                  <div
                    className={isBotolaLeague ? 'pl-standings-scroll' : undefined}
                    role={isBotolaLeague ? 'region' : undefined}
                    aria-label={isBotolaLeague ? tableCaption : undefined}
                    tabIndex={isBotolaLeague ? 0 : undefined}
                  >
                    <StandingsTable
                      standings={standings}
                      fixtures={patched}
                      locale={locale}
                      split={split}
                      caption={tableCaption}
                      detailed={isBotolaLeague}
                      showProvisionalNote={showProvisionalNote}
                    />
                  </div>
                ) : (
                  <p className="pl-empty">{t('comingSoon')}</p>
                )}
                {botolaContent && trackerHref && standings.length > 0 && (
                  <Link href={trackerHref} className="pl-context-link" prefetch={false}>
                    {tTracker('title')}
                  </Link>
                )}
              </div>
              <aside className="pl-side pl-aux-desktop">{rail}</aside>
            </div>
          </div>
        )}

        {(!section || section === 'stats') && (
          <div data-pl-panel="stats">
            <div className="pl-mobile-top">{rail}</div>
            <div className="pl-layout">
              <div className="pl-main pl-stats-boards">{stats}</div>
              <aside className="pl-side pl-aux-desktop">{rail}</aside>
            </div>
          </div>
        )}

        {!section && (
          <div
            id={isBotolaPro ? hashes.teams : undefined}
            data-pl-panel="teams"
          >
            {botolaContent && (
              <div className="pl-head">
                <h2>{botolaContent.teams}</h2>
              </div>
            )}
            <ClubDirectory teams={clubs} locale={locale} label={teamsLabel} />
          </div>
        )}
      </div>
    </div>
  );
}
