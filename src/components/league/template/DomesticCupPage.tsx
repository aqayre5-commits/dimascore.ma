'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { IntentLink } from '@/components/shared/IntentLink';
import type { ChampionsLeagueSection } from '@/lib/seo/champions-league-sections';
import { mcFont } from '@/components/match/centre/font';
import type { FixtureWithTeams } from '@/lib/db/queries';
import type { TopPlayerRow, RoundInfo } from '@/lib/db/queries/league';
import type { PremierLeagueCleanSheets } from '@/lib/db/queries/premier-league-clean-sheets';
import type { CupXIOverview } from '@/lib/db/queries/premier-league-matchweek';
import type { Locale } from '@/lib/i18n/config';
import { localizeRound } from '@/lib/i18n/feed-labels';
import { formatDateLabel } from '@/lib/utils/date';
import { useViewerTimeZone } from '@/components/shared/LocalTime';
import { isFinished } from '@/lib/match-status';
import { KNOCKOUT_ROUND_NAMES } from '@/lib/ingestion/round';
import { afconU23QualifyingRoundLabel } from '@/lib/competitions/afcon-u23-2027';
import {
  uniqueDayKeys,
  defaultDayKey,
  fixtureDayKey,
  groupFixturesByDay,
  filterFixtures,
  type FixtureFilter,
} from '@/lib/competitions/template-model';
import {
  buildCupRounds,
  defaultCupRound,
  defaultCupFixtureRound,
  findCupRound,
  fixtureLegLabel,
  leaguePhaseMatchday,
  LEAGUE_PHASE_SLUG,
  KNOCKOUT_PLAYOFFS_SLUG,
  type CupRound,
} from '@/lib/competitions/domestic-ties';
import type { StandingRow } from '@/lib/db/queries';
import type { ZoneBand } from '@/lib/competitions/formats';
import { LeaguePhaseTable, LeaguePhaseRules } from './LeaguePhase';
import {
  ClubDirectory,
  CompetitionIdentity,
  type CompetitionClub,
  type CompetitionHomeCards,
  CompetitionMatchRow,
  CompetitionFixtureFilters,
  HomeFeaturedMatch,
  PeriodSelect,
  StatsBoard,
  UpcomingRail,
  mapScorers,
  mapAssists,
  usePatchedFixtures,
  useCompetitionOverview,
} from './CompetitionBits';
import { DrawWindow, TieCard } from './CupDraw';
import { CompetitionXI } from './PremierLeagueMatchweek';
import { StagePicker } from './StagePicker';
import { GroupSummary, TournamentStages, type GroupStageInput } from './TournamentStages';
import {
  GROUPS_SLUG,
  groupStageRoundSlug,
  isGroupRound,
  KNOCKOUT_OPEN_SLUG,
} from '@/lib/competitions/group-stage';
import { formatRoundRange } from '@/lib/competitions/round-range';
import {
  BRACKET_LABELS,
  BRACKET_ROUND_SLUGS,
  isBracketRound,
  layoutRounds,
  uefaBracketRounds,
} from '@/lib/competitions/bracket';
import '../competition-page.css';
import { localizeFootballSuffix } from '@/lib/seo/botola-public-routes';
import '../cup-page.css';
import '@/components/home/home-page.css';

export interface CupTabHashes {
  overview: string;
  fixtures: string;
  stages: string;
  stats: string;
  teams: string;
}

export interface DomesticCupPageProps {
  locale: Locale;
  competitionId: number;
  competitionName: string;
  heading?: string;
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
  editionPath: string;
  seasonLinks: Record<number, string>;
  bracketHref?: string | null;
  calendar?: { href: string; label: string };
  initialBracket?: boolean;
  hashes: CupTabHashes;
  section?: ChampionsLeagueSection;
  sectionLinks?: Partial<Record<ChampionsLeagueSection, string>>;
  fixturesHeading?: string;
  statsMetric?: 'scorers' | 'assists';
  fixtures: FixtureWithTeams[];
  rounds: RoundInfo[];
  topScorers: TopPlayerRow[];
  topAssists: TopPlayerRow[];
  cleanSheets?: PremierLeagueCleanSheets;
  clubs: CompetitionClub[];
  todayKey: string;
  homeCards: CompetitionHomeCards;
  statsPlayerCount?: number;
  statsThroughLabel?: string | null;
  renderCollapsedScorerRows: boolean;
  xi?: CupXIOverview | null;
  initialRoundSlug?: string | null;
  /** UEFA single-table league phase (CL / EL / ECL). Absent for domestic cups. */
  leaguePhase?: { standings: StandingRow[]; zones: ZoneBand[] } | null;
  /** Group-stage tournaments (World Cup, AFCON, EURO, CAF club cups, qualifiers): tables + draw. */
  groupStage?: GroupStageInput | null;
  legacyStageTabs?: boolean;
  qualifyingOnly?: boolean;
  currentQualificationHref?: string | null;
}

type LegacyStageTab = 'standings' | 'knockout';
type TabKey = keyof CupTabHashes | LegacyStageTab;

function hashToKey(
  tabHashes: Readonly<Partial<Record<string, TabKey>>>,
  hash: string,
): TabKey | null {
  try {
    hash = decodeURIComponent(hash); // Arabic tab hashes arrive percent-encoded
  } catch {
    /* keep the raw hash */
  }
  return Object.hasOwn(tabHashes, hash) ? (tabHashes[hash] ?? null) : null;
}

function initScript(tabHashes: Readonly<Partial<Record<string, TabKey>>>): string {
  return `(function(){try{var r=document.currentScript.parentElement;var h=decodeURIComponent(location.hash.slice(1));var a=${JSON.stringify(
    tabHashes,
  )};if(Object.hasOwn(a,h))r.setAttribute('data-tab',a[h]);}catch(e){}})();`;
}

export function DomesticCupPage({
  locale,
  competitionId,
  competitionName,
  heading,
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
  editionPath,
  seasonLinks,
  bracketHref,
  calendar,
  initialBracket = false,
  hashes,
  section,
  sectionLinks,
  fixturesHeading,
  statsMetric,
  fixtures,
  rounds: roundInfos,
  topScorers,
  topAssists,
  cleanSheets,
  clubs,
  todayKey,
  homeCards,
  statsPlayerCount = 0,
  statsThroughLabel = null,
  renderCollapsedScorerRows,
  xi,
  initialRoundSlug = null,
  leaguePhase = null,
  groupStage = null,
  legacyStageTabs = false,
  qualifyingOnly = false,
  currentQualificationHref = null,
}: DomesticCupPageProps) {
  const t = useTranslations('leaguePage');
  const tCup = useTranslations('domesticCup');
  const tTournament = useTranslations('tournament');
  const teamsLabel = useTranslations('chrome')('teams');
  const calendarLink = calendar && (
    <div className="pl-context-links">
      <Link href={calendar.href} className="pl-context-link" prefetch={false}>
        {calendar.label}
      </Link>
    </div>
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const patched = usePatchedFixtures(fixtures);
  const timeZone = useViewerTimeZone();
  const now = useMemo(() => new Date(todayKey + 'T12:00:00Z'), [todayKey]);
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

  const cupRounds = useMemo(
    () => buildCupRounds(competitionId, seasonYear, patched, roundInfos),
    [competitionId, seasonYear, patched, roundInfos],
  );

  const seasonOver = useMemo(
    () =>
      (currentSeasonYear != null && seasonYear < currentSeasonYear) ||
      (patched.length > 0 && patched.every((f) => isFinished(f.statusCode))),
    [currentSeasonYear, seasonYear, patched],
  );
  const startRound = useMemo(
    () =>
      defaultCupFixtureRound(
        section === 'fixtures' ? cupRounds.filter((round) => round.fixtures.length > 0) : cupRounds,
        now,
        seasonOver,
      ),
    [cupRounds, now, seasonOver, section],
  );

  const initialIsPhase = !!leaguePhase && initialRoundSlug === LEAGUE_PHASE_SLUG;
  const initialIsKnockout = !!leaguePhase && !!initialRoundSlug && isBracketRound(initialRoundSlug);
  const initialRound = groupStage
    ? cupRounds.find((round) => groupStageRoundSlug(round.slug) === initialRoundSlug)
    : findCupRound(cupRounds, initialRoundSlug);
  const [roundSlug, setRoundSlug] = useState(() => {
    if (initialIsPhase) return startRound?.slug ?? '';
    // A knockout slug opens its own round in Fixtures too, even before it has fixtures.
    return initialRound?.slug ?? initialRoundSlug ?? startRound?.slug ?? '';
  });
  const bracketHasFixtures = useMemo(
    () => cupRounds.some((r) => isBracketRound(r.slug) && r.fixtures.length > 0),
    [cupRounds],
  );
  // The knockout stage to open when none was asked for: the live/next round, else the start of the path.
  const defaultKnockoutSlug = useMemo(() => {
    if (seasonOver) return KNOCKOUT_PLAYOFFS_SLUG;
    const withFixtures = cupRounds.filter((r) => isBracketRound(r.slug) && r.fixtures.length > 0);
    return defaultCupRound(withFixtures, now)?.slug ?? KNOCKOUT_PLAYOFFS_SLUG;
  }, [cupRounds, now, seasonOver]);
  // Stages view for the UEFA cups: the league-phase table, or one knockout stage (a window of rounds).
  const [stageSlug, setStageSlug] = useState<string>(() => {
    if (!leaguePhase) return '';
    if (initialIsPhase) return LEAGUE_PHASE_SLUG;
    if (initialIsKnockout) return initialRoundSlug as string;
    if (initialBracket) {
      const played = cupRounds.find((r) => isBracketRound(r.slug) && r.fixtures.length > 0);
      return seasonOver ? (played?.slug ?? defaultKnockoutSlug) : defaultKnockoutSlug;
    }
    return seasonOver || bracketHasFixtures ? defaultKnockoutSlug : LEAGUE_PHASE_SLUG;
  });
  const knockoutSlotAsked = !!leaguePhase && isBracketRound(roundSlug);
  const activeRound: CupRound | undefined =
    findCupRound(cupRounds, roundSlug) ?? (knockoutSlotAsked ? undefined : startRound);
  const hasLegacyStandings =
    legacyStageTabs && ((groupStage ?? leaguePhase)?.standings.length ?? 0) > 0;
  const hasTable = ((groupStage ?? leaguePhase)?.standings.length ?? 0) > 0;
  const showStats =
    !qualifyingOnly ||
    topScorers.length > 0 ||
    topAssists.length > 0 ||
    (cleanSheets?.leaders.length ?? 0) > 0;
  const hasLegacyKnockout =
    legacyStageTabs &&
    fixtures.some(
      (f) => f.round != null && (KNOCKOUT_ROUND_NAMES as readonly string[]).includes(f.round),
    );
  const defaultStagesTab = hasLegacyStandings
    ? 'standings'
    : hasLegacyKnockout
      ? 'knockout'
      : 'stages';
  const tabHashes = useMemo<Partial<Record<string, TabKey>>>(
    () => ({
      [hashes.overview]: 'overview',
      [hashes.fixtures]: 'fixtures',
      [hashes.stages]: defaultStagesTab,
      [hashes.stats]: showStats ? 'stats' : 'fixtures',
      [hashes.teams]: 'teams',
      overview: 'overview',
      fixtures: 'fixtures',
      stages: defaultStagesTab,
      stats: showStats ? 'stats' : 'fixtures',
      teams: 'teams',
      matches: 'fixtures',
      standings: hasTable ? 'standings' : defaultStagesTab,
      knockout: hasLegacyKnockout ? 'knockout' : defaultStagesTab,
    }),
    [defaultStagesTab, hashes, hasLegacyKnockout, hasTable, showStats],
  );

  const [tab, setTab] = useState<TabKey>(() => {
    if (section) return section;
    if (initialBracket) return hasLegacyKnockout ? 'knockout' : defaultStagesTab;
    if (!initialRoundSlug) return 'overview';
    // Group-stage tournaments: a group matchday opens Fixtures; groups and the draw open Stages.
    if (groupStage) {
      if (initialRound && isGroupRound(initialRound.label)) return 'fixtures';
      return initialRound && hasLegacyKnockout ? 'knockout' : defaultStagesTab;
    }
    if (!leaguePhase || initialIsPhase || initialIsKnockout) return defaultStagesTab;
    // League-phase matchdays and qualifying rounds open Fixtures.
    return 'fixtures';
  });
  const [legacyStage, setLegacyStage] = useState<string | null>(null);
  const [day, setDay] = useState(() => defaultDayKey(patched, now));
  const days = useMemo(() => uniqueDayKeys(patched, timeZone), [patched, timeZone]);
  const selectedDay = days.includes(day)
    ? day
    : defaultDayKey(patched, timeZone ? now : new Date(), timeZone);
  const dayFixtures = useMemo(
    () => patched.filter((f) => fixtureDayKey(f, timeZone) === selectedDay),
    [patched, selectedDay, timeZone],
  );

  const [filter, setFilter] = useState<FixtureFilter>('all');
  // Chronological within the selected round, including finished seasons (First leg before Second leg).
  const weekGroups = useMemo(
    () =>
      groupFixturesByDay(
        filterFixtures(activeRound?.fixtures ?? [], filter, new Date(cardTime)),
        timeZone,
      ),
    [activeRound, filter, cardTime, timeZone],
  );

  function hrefFor(slug: string): string {
    const hash =
      section === 'fixtures'
        ? `#${hashes.fixtures}`
        : typeof window !== 'undefined'
          ? window.location.hash
          : '';
    const urlSlug = groupStage ? groupStageRoundSlug(slug) : slug;
    return `${editionPath}${localizeFootballSuffix(locale, `/round/${urlSlug}`)}${hash}`;
  }

  function roundLabel(r: { label: string; earlier?: boolean }): string {
    if (r.earlier) return tCup('earlierRounds');
    const label = qualifyingOnly ? afconU23QualifyingRoundLabel(r.label) : r.label;
    const md = leaguePhaseMatchday(label);
    if (md != null) return tCup('matchday', { n: md });
    return localizeRound(label, locale) || label;
  }
  // Fixtures round menu: every round in date order with its date span, as in the reference.
  // The UEFA cups also list the knockout stages that have no fixtures yet, so each is reachable.
  const fixtureOptions = (() => {
    const visibleRounds = qualifyingOnly
      ? cupRounds.filter((round) => round.ties.length > 0)
      : cupRounds;
    const options = visibleRounds.map((r) => ({
      slug: r.slug,
      label: roundLabel(r),
      detail: formatRoundRange(
        r.fixtures.map((f) => fixtureDayKey(f, timeZone)),
        locale,
      ),
    }));
    if (!leaguePhase) return options;
    const rest = options.filter((o) => !isBracketRound(o.slug));
    const stages = BRACKET_ROUND_SLUGS.map(
      (slug) =>
        options.find((o) => o.slug === slug) ?? {
          slug,
          label: localizeRound(BRACKET_LABELS[slug], locale) || BRACKET_LABELS[slug],
          detail: '',
        },
    );
    return [...rest, ...stages];
  })();
  const playoffZone = leaguePhase?.zones.find((z) => z.key === 'playoff');
  const playoffTies = playoffZone
    ? Math.max(1, Math.round((playoffZone.to - playoffZone.from + 1) / 2))
    : 8;
  const bracketRounds = useMemo(
    () =>
      qualifyingOnly
        ? []
        : leaguePhase
          ? uefaBracketRounds(
              cupRounds,
              (slug, r) =>
                r
                  ? roundLabel(r)
                  : localizeRound(BRACKET_LABELS[slug], locale) || BRACKET_LABELS[slug],
              playoffTies,
            )
          : layoutRounds(cupRounds.map((r) => ({ ...r, label: roundLabel(r) }))),
    // roundLabel depends only on locale and the translator
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cupRounds, leaguePhase, playoffTies, locale, qualifyingOnly],
  );
  const stageIsPhase = !!leaguePhase && (tab === 'standings' || stageSlug === LEAGUE_PHASE_SLUG);
  // Stage in the draw: the picked knockout stage; domestic cups follow the active round.
  const drawSlug = !leaguePhase
    ? (activeRound?.slug ?? '')
    : isBracketRound(stageSlug)
      ? stageSlug
      : defaultKnockoutSlug;
  useEffect(() => {
    if (section) return;
    function apply() {
      const hash = window.location.hash.slice(1);
      const key = hashToKey(tabHashes, hash);
      setLegacyStage(
        hash === 'knockout' ? KNOCKOUT_OPEN_SLUG : hash === 'standings' ? GROUPS_SLUG : null,
      );
      if (key) {
        setTab(key);
        rootRef.current?.setAttribute('data-tab', key);
      }
    }
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, [section, tabHashes]);

  const select = useCallback(
    (key: TabKey) => {
      setTab(key);
      setLegacyStage(null);
      rootRef.current?.setAttribute('data-tab', key);
      const hash = key === 'standings' || key === 'knockout' ? key : hashes[key];
      if (window.location.hash.slice(1) !== hash) {
        window.history.replaceState(null, '', `#${hash}`);
      }
    },
    [hashes],
  );

  const visibleTabs: { key: TabKey; hash: string; label: string }[] = [
    { key: 'overview', hash: hashes.overview, label: t('overviewTab') },
    { key: 'fixtures', hash: hashes.fixtures, label: t('viewFixtures') },
    ...(hasTable
      ? [
          {
            key: 'standings' as const,
            hash: 'standings',
            label: hasLegacyStandings ? tTournament('standings') : t('tableTab'),
          },
        ]
      : []),
    ...(!legacyStageTabs
      ? [
          {
            key: 'stages' as const,
            hash: hashes.stages,
            label: tCup(qualifyingOnly ? 'qualifyingRounds' : 'stagesTab'),
          },
        ]
      : [
          ...(hasLegacyKnockout
            ? [{ key: 'knockout' as const, hash: 'knockout', label: tTournament('knockout') }]
            : []),
        ]),
    ...(showStats ? [{ key: 'stats' as const, hash: hashes.stats, label: t('stats') }] : []),
    ...(clubs.length > 0 ? [{ key: 'teams' as const, hash: hashes.teams, label: teamsLabel }] : []),
  ];

  function onTabKey(e: KeyboardEvent, index: number) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const right = locale === 'ar' ? -1 : 1;
    const offset = e.key === 'ArrowRight' ? right : -right;
    const next = (index + offset + visibleTabs.length) % visibleTabs.length;
    const link =
      e.currentTarget.parentElement?.querySelectorAll<HTMLAnchorElement>('.pl-tab')[next];
    if (link?.getAttribute('href')?.startsWith('#')) select(visibleTabs[next].key);
    link?.focus();
  }

  const tieLabels = {
    fullTime: tCup('fullTime'),
    matchCentre: tCup('matchCentre'),
    live: t('live'),
    leg1: tCup('leg1'),
    leg2: tCup('leg2'),
    agg: tCup('agg'),
    aggTitle: tCup('aggregate'),
    previous: tCup('previousStage'),
    next: tCup('nextStage'),
    rounds: tCup('rounds'),
    tbd: tCup('tbd'),
    versus: tCup('versus'),
  };

  const stageOptions = [
    ...(leaguePhase ? [{ slug: LEAGUE_PHASE_SLUG, label: tCup('leaguePhase') }] : []),
    ...bracketRounds.filter((r) => !r.earlier).map((r) => ({ slug: r.slug, label: r.label })),
  ];
  function selectStage(slug: string) {
    if (leaguePhase) setStageSlug(slug);
    else setRoundSlug(slug);
    window.history.replaceState(null, '', hrefFor(slug));
  }
  function selectRound(slug: string) {
    setRoundSlug(slug);
    window.history.replaceState(null, '', hrefFor(slug));
  }
  const roundPicker = (
    <StagePicker
      label={tCup('round')}
      current={activeRound?.slug ?? roundSlug}
      options={fixtureOptions}
      hrefFor={hrefFor}
      onSelect={section === 'fixtures' ? undefined : selectRound}
    />
  );
  const stagePicker = (
    <StagePicker
      label={tCup('stage')}
      current={leaguePhase ? stageSlug || drawSlug : drawSlug}
      options={stageOptions}
      hrefFor={hrefFor}
      onSelect={selectStage}
    />
  );
  const stageView = tab === 'standings' || tab === 'knockout' ? tab : undefined;
  const groupStageSlug =
    stageView === 'standings'
      ? GROUPS_SLUG
      : stageView === 'knockout'
        ? KNOCKOUT_OPEN_SLUG
        : (legacyStage ?? (initialBracket ? KNOCKOUT_OPEN_SLUG : initialRoundSlug));

  const phaseTable = leaguePhase ? (
    <LeaguePhaseTable
      standings={leaguePhase.standings}
      zones={leaguePhase.zones}
      locale={locale}
      caption={tCup('leaguePhaseStandings')}
    />
  ) : null;
  const phaseSummary = groupStage ? (
    <GroupSummary input={groupStage} rounds={cupRounds} locale={locale} hrefFor={hrefFor} />
  ) : leaguePhase ? (
    <section className="pl-summary">
      <div className="pl-head">
        <h2>{tCup('leaguePhaseStandings')}</h2>
      </div>
      <LeaguePhaseTable
        standings={leaguePhase.standings}
        zones={leaguePhase.zones}
        locale={locale}
        caption={tCup('leaguePhaseStandings')}
        rowLimit={6}
      />
    </section>
  ) : null;
  const phaseRules = leaguePhase ? (
    <LeaguePhaseRules zones={leaguePhase.zones} title={tCup('whatNext')} />
  ) : null;

  // Side card on the league-phase view: the first two play-off ties, with a link to the stage.
  const playoffsRound = bracketRounds.find((r) => r.slug === KNOCKOUT_PLAYOFFS_SLUG);
  const playoffTiesPreview = (playoffsRound?.ties ?? [])
    .filter((ti): ti is NonNullable<typeof ti> => ti != null)
    .slice(0, 2);
  const koCard =
    leaguePhase && playoffsRound && playoffTiesPreview.length > 0 ? (
      <section>
        <div className="pl-head">
          <h2>{playoffsRound.label}</h2>
          <a
            className="link"
            href={hrefFor(KNOCKOUT_PLAYOFFS_SLUG)}
            onClick={(e) => {
              e.preventDefault();
              selectStage(KNOCKOUT_PLAYOFFS_SLUG);
            }}
          >
            {tCup('stagesTab')}{' '}
            <svg className="ic forward" aria-hidden="true" viewBox="0 0 24 24">
              <path d="M3 12h17m-6-6 6 6-6 6" />
            </svg>
          </a>
        </div>
        <div className="cup-ties">
          {playoffTiesPreview.map((ti) => (
            <TieCard key={ti.key} tie={ti} locale={locale} labels={tieLabels} />
          ))}
        </div>
      </section>
    ) : null;

  const whenRail = rightRail.length ? (
    <UpcomingRail
      fixtures={rightRail}
      heading={railKind === 'results' ? t('results') : homeCards.comingUp}
      locale={locale}
      competitionName={competitionName}
      competitionId={competitionId}
      homeLayout
      now={cardTime}
    />
  ) : null;

  return (
    <div
      className={`pl pl-page cup-page ${mcFont.variable} pl-home-cards`}
      data-pl-root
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

      <div ref={rootRef} className="pl-panels" data-tab={tab} data-pl-tabs suppressHydrationWarning>
        {!section && <script dangerouslySetInnerHTML={{ __html: initScript(tabHashes) }} />}
        <nav className="pl-tabs" aria-label={competitionName}>
          {visibleTabs.map((item, i) => {
            const href =
              (item.key === 'fixtures' || item.key === 'stats' ? sectionLinks?.[item.key] : null) ??
              (section ? `${editionPath}#${item.hash}` : null);
            const props = {
              className: 'pl-tab',
              'data-pl-tab': item.key,
              'aria-current': tab === item.key ? ('page' as const) : undefined,
              onKeyDown: (e: KeyboardEvent<HTMLAnchorElement>) => onTabKey(e, i),
            };
            return href ? (
              <IntentLink key={item.key} href={href} {...props}>
                {item.label}
              </IntentLink>
            ) : (
              <a
                key={item.key}
                href={`#${item.hash}`}
                {...props}
                onClick={(e) => {
                  e.preventDefault();
                  select(item.key);
                }}
              >
                {item.label}
              </a>
            );
          })}
        </nav>
        {qualifyingOnly && <p className="cup-note">{tCup('afconU23QualifyingNotice')}</p>}
        {currentQualificationHref && (
          <p className="cup-note">
            <a className="link" href={currentQualificationHref}>
              {tCup('afconU23CurrentQualifiers')}
            </a>
          </p>
        )}

        {!section && (
          <div data-pl-panel="overview" className={xi?.view ? 'pl-matchweek-panel' : undefined}>
            <div className="pl-layout pl-overview">
              <section className="pl-feature">
                {featured ? (
                  <HomeFeaturedMatch
                    fixture={featured}
                    locale={locale}
                    competitionName={competitionName}
                    roundLabel={featured.round ? roundLabel({ label: featured.round }) : null}
                    labels={homeCards}
                    now={cardTime}
                    homeLayout
                  />
                ) : (
                  <p className="pl-empty">{t('noFixturesAvailable')}</p>
                )}
              </section>
              {whenRail}
              <div className="pl-main">
                <section className="pl-schedule">
                  <div className="pl-head">
                    <h2 id="cup-day-heading">{t('fixtures')}</h2>
                    {days.length > 0 && (
                      <PeriodSelect
                        labelledBy="cup-day-heading"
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
                    dayFixtures.map((f) => {
                      const parent = cupRounds.find((r) => r.fixtures.some((x) => x.id === f.id));
                      const tie = parent?.ties.find((ti) => ti.fixtures.some((x) => x.id === f.id));
                      const leg = tie ? fixtureLegLabel(tie, f) : null;
                      return (
                        <div key={f.id}>
                          {leg ? (
                            <p className="ghead cup-day-head">
                              <strong>{parent ? roundLabel(parent) : ''}</strong>
                              <span className="cup-leg-label">
                                {' · '}
                                {leg === 'first'
                                  ? tCup('firstLeg')
                                  : leg === 'second'
                                    ? tCup('secondLeg')
                                    : tCup('replay')}
                              </span>
                            </p>
                          ) : null}
                          <CompetitionMatchRow fixture={f} locale={locale} />
                        </div>
                      );
                    })
                  )}
                  {calendarLink}
                </section>
              </div>
              {(phaseSummary || xi !== undefined) && (
                <div className="pl-side">
                  {phaseSummary}
                  {xi !== undefined && (
                    <CompetitionXI
                      key={`${competitionId}-${seasonYear}-${xi?.selected ?? ''}`}
                      cup={xi}
                      isCup
                      refreshCurrentCup={seasonYear === currentSeasonYear && tab === 'overview'}
                      competitionId={competitionId}
                      seasonYear={seasonYear}
                      fixtures={fixtures}
                      locale={locale}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {(!section || section === 'fixtures') && (
          <div data-pl-panel="fixtures">
            <div className="pl-mobile-top">{whenRail}</div>
            <div className="pl-layout">
              <div className="pl-main">
                {fixturesHeading && (
                  <div className="pl-head">
                    <h2>{fixturesHeading}</h2>
                  </div>
                )}
                <div className="ds-fixture-toolbar cup-controls">
                  <CompetitionFixtureFilters value={filter} onChange={setFilter} />
                  {roundPicker}
                </div>
                {weekGroups.length === 0 ? (
                  <p className="pl-empty">{t('noFixtures')}</p>
                ) : (
                  weekGroups.map((g) => {
                    const sample = g.fixtures[0];
                    const parent = cupRounds.find((r) =>
                      r.fixtures.some((x) => x.id === sample?.id),
                    );
                    const tie = parent?.ties.find((ti) =>
                      ti.fixtures.some((x) => x.id === sample?.id),
                    );
                    const leg = tie && sample ? fixtureLegLabel(tie, sample) : null;
                    const sameLeg = g.fixtures.every((f) => {
                      const t2 = parent?.ties.find((ti) => ti.fixtures.some((x) => x.id === f.id));
                      return t2 && sample ? fixtureLegLabel(t2, f) === leg : !leg;
                    });
                    return (
                      <div key={g.key} className="cup-date-group">
                        <h3 className="ghead cup-day-head">
                          <strong>{formatDateLabel(g.key, locale, '', timeZone)}</strong>
                          {sameLeg && leg ? (
                            <span className="cup-leg-label">
                              {' · '}
                              {leg === 'first'
                                ? tCup('firstLeg')
                                : leg === 'second'
                                  ? tCup('secondLeg')
                                  : tCup('replay')}
                            </span>
                          ) : null}
                        </h3>
                        {g.fixtures.map((f) => (
                          <CompetitionMatchRow key={f.id} fixture={f} locale={locale} />
                        ))}
                      </div>
                    );
                  })
                )}
                <div className="pl-mobile-top">{phaseSummary}</div>
                {calendarLink}
              </div>
              <aside className="pl-side pl-aux-desktop">
                {whenRail}
                {phaseSummary}
              </aside>
            </div>
          </div>
        )}

        {!section && (
          <div data-pl-panel="stages">
            <div className="pl-mobile-top">{whenRail}</div>
            {bracketHref && !initialBracket && tab !== 'standings' && (
              <div className="pl-head">
                <a className="link" href={bracketHref}>
                  {qualifyingOnly ? tCup('viewQualifyingRounds') : tTournament('viewFullBracket')}
                </a>
              </div>
            )}
            {groupStage ? (
              <div className="pl-layout cup-grid">
                <TournamentStages
                  key={groupStageSlug}
                  input={groupStage}
                  rounds={cupRounds}
                  fixtures={patched}
                  locale={locale}
                  initialSlug={groupStageSlug}
                  view={stageView}
                  hrefFor={hrefFor}
                  whenRail={whenRail}
                  labels={tieLabels}
                />
              </div>
            ) : (
              <div className="pl-layout cup-grid">
                <div className="pl-main">
                  {leaguePhase && stageIsPhase ? (
                    <>
                      <section>
                        <div className="cup-controls">{stagePicker}</div>
                        {phaseTable}
                      </section>
                      <div className="pl-mobile-top">
                        {phaseRules}
                        {koCard}
                      </div>
                    </>
                  ) : qualifyingOnly ? (
                    <section aria-label={tCup('qualifyingRounds')}>
                      <div className="cup-controls">{roundPicker}</div>
                      {activeRound?.slug === '2nd-qualifying-round' && (
                        <p className="cup-note">{tCup('afconU23AwardedNotice')}</p>
                      )}
                      {activeRound?.slug === '3rd-qualifying-round' && (
                        <p className="cup-note">{tCup('afconU23MarchNotice')}</p>
                      )}
                      {activeRound?.ties.length ? (
                        <div className="cup-ties">
                          {activeRound.ties.map((tie) => (
                            <TieCard key={tie.key} tie={tie} locale={locale} labels={tieLabels} />
                          ))}
                        </div>
                      ) : (
                        <p className="pl-empty">{t('noFixtures')}</p>
                      )}
                    </section>
                  ) : bracketRounds.length === 0 ? (
                    <p className="pl-empty">{t('comingSoon')}</p>
                  ) : (
                    <DrawWindow
                      rounds={bracketRounds}
                      currentSlug={drawSlug}
                      locale={locale}
                      hrefFor={hrefFor}
                      onSelect={selectStage}
                      picker={stagePicker}
                      labels={tieLabels}
                    />
                  )}
                </div>
                <aside className="pl-side pl-aux-desktop">
                  {whenRail}
                  {stageIsPhase ? (
                    <>
                      {phaseRules}
                      {koCard}
                    </>
                  ) : null}
                </aside>
              </div>
            )}
          </div>
        )}

        {(!section || section === 'stats') && showStats && (
          <div data-pl-panel="stats">
            <div className="pl-mobile-top">{whenRail}</div>
            <div className="pl-layout">
              <div className="pl-main pl-stats-boards">
                <StatsBoard
                  scorers={mapScorers(topScorers)}
                  assists={mapAssists(topAssists)}
                  cleanSheets={cleanSheets}
                  locale={locale}
                  playerCount={statsPlayerCount}
                  throughLabel={statsThroughLabel}
                  renderCollapsedScorerRows={renderCollapsedScorerRows}
                  linkClubs={section === 'stats'}
                  showMetricHeading={section === 'stats'}
                  initialMetric={statsMetric}
                />
              </div>
              <aside className="pl-side pl-aux-desktop">{whenRail}</aside>
            </div>
          </div>
        )}
        {!section && clubs.length > 0 && (
          <div data-pl-panel="teams">
            <ClubDirectory teams={clubs} locale={locale} label={teamsLabel} />
          </div>
        )}
      </div>
    </div>
  );
}
