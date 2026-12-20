'use client';

import { playerHref } from '@/lib/seo/person-paths';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { mcFont } from '@/components/match/centre/font';
import type { Locale } from '@/lib/i18n/config';
import { LEGACY_HASHES, legacyHashTab, teamHref, type HubTab } from '@/lib/team/hub-paths';
import {
  filterTeamMatches,
  resolveTeamMatchFilters,
  teamMatchFilterHref,
  type TeamMatchFilters,
} from '@/lib/team/match-filters';
import { TeamMark } from '@/components/shared/TeamMark';
import { IntentLink } from '@/components/shared/IntentLink';
import { LocalTime, useViewerTimeZone } from '@/components/shared/LocalTime';
import { kickoffDayKey } from '@/lib/utils/local-time';
import { getTeamDisplayName } from '@/lib/utils/team-name';
import { useLiveFixtures } from '@/hooks/useLiveFixtures';
import { useMounted } from '@/hooks/useMounted';
import { useRenderNow } from '@/hooks/useRenderNow';
import { overlayLiveStandings } from '@/lib/standings/overlay-live';
import { getMatchState } from '@/lib/match-status';
import { useFollows } from '@/hooks/useFollows';
import {
  SHORT_MATCH_DATE_OPTIONS,
  formatDateLabel,
  formatSeason,
  toSiteDateKey,
} from '@/lib/utils/date';
import {
  CompetitionMatchRow,
  HomeFeaturedMatch,
  PeriodSelect,
  UpcomingRail,
  usePatchedFixtures,
} from '@/components/league/template/CompetitionBits';
import type { HubFixture, TeamHubData } from '@/lib/team/load-team-hub';
import {
  SQUAD_POSITIONS,
  TALLY_METRICS,
  rankTallies,
  teamMatchView,
  type SquadPosition,
  type TallyMetric,
} from '@/lib/team/page-model';
import '@/components/league/competition-page.css';
import '@/components/home/home-page.css';
import './team-hub.css';

type TabKey = HubTab | 'table';
type Status = 'allStatus' | 'upcoming' | 'results';

/** Hash links of the earlier single-URL page, kept working (and mapped to the tab paths). */
const keyFromHash = legacyHashTab;

/** Earlier URL with a #hash: pick the tab before paint (the effect below then maps it to the path). */
const HASH_INIT = `(function(){try{var r=document.currentScript.parentElement;var h=decodeURIComponent(location.hash.slice(1));var m=${JSON.stringify(LEGACY_HASHES)};var k=m[h];if(k)r.setAttribute('data-tab',k);}catch(e){}})();`;

function ArrowIcon() {
  return (
    <svg className="ic forward" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path
        d="M3 8h9.5M8.5 4l4 4-4 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronIcon({ dir = 'down' }: { dir?: 'down' | 'right' }) {
  return (
    <svg
      className={`ic${dir === 'right' ? ' forward' : ''}`}
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        d={dir === 'down' ? 'M4 6l4 4 4-4' : 'M6 4l4 4-4 4'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M12 3.6l2.1 5.3 5.6.4-4.3 3.6 1.3 5.4L12 15.7 7.3 18.3l1.3-5.4-4.3-3.6 5.6-.4z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const fmtNumber = (n: number, locale: Locale) =>
  n.toLocaleString(locale === 'ar' ? 'ar-MA' : locale);
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

function Section({
  title,
  action,
  children,
  className = '',
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`nt-section ${className}`}>
      <div className="pl-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function TeamHub({
  data,
  locale,
  initialTab = 'overview',
  initialMatchFilters,
  tabPaths = null,
  countryLink,
  identityAlt,
}: {
  data: TeamHubData;
  locale: Locale;
  /** The tab the URL names; rendered on the server so a copied tab URL opens on it. */
  initialTab?: HubTab;
  initialMatchFilters?: TeamMatchFilters;
  /** Localised path of each populated tab. Null on the earlier `/equipe` URL (hash links only). */
  tabPaths?: Partial<Record<HubTab, string>> | null;
  countryLink?: { href: string; label: string };
  identityAlt?: string;
}) {
  const t = useTranslations('teamHub');
  const tLeague = useTranslations('leaguePage');
  const tMatch = useTranslations('matchDetail');
  const tHomepage = useTranslations('homepage');
  const controlsId = useId();
  const liveFixtures = usePatchedFixtures(data.fixtures);
  const livePatches = useLiveFixtures();
  const mounted = useMounted();
  const { team } = data;
  const national = team.isNational;
  const rootRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [matchFilters, setMatchFilters] = useState<TeamMatchFilters>(initialMatchFilters ?? {});
  const [status, setStatus] = useState<Status>('allStatus');
  const [position, setPosition] = useState<string>('allPositions');
  const [moveFilter, setMoveFilter] = useState<string>('both');
  const { followedTeams, toggleTeam } = useFollows();
  const following = followedTeams.has(team.id);

  const tabHref = useCallback(
    (key: TabKey) =>
      tabPaths && key !== 'table' ? (tabPaths[key] ?? tabPaths.overview ?? '#') : `#${key}`,
    [tabPaths],
  );

  const select = useCallback(
    (key: TabKey, filters: TeamMatchFilters = {}) => {
      setTab(key);
      rootRef.current?.setAttribute('data-tab', key);
      if (key === 'matches' && !national) {
        setMatchFilters(filters);
        setStatus('allStatus');
      }
      const href =
        key === 'matches' && tabPaths?.matches
          ? teamMatchFilterHref(tabPaths.matches, filters)
          : tabHref(key);
      if (tabPaths && key !== 'table') {
        if (window.location.pathname + window.location.search !== href)
          window.history.pushState(null, '', href);
      } else if (window.location.hash.slice(1) !== key) {
        window.history.replaceState(null, '', href);
      }
      if (key === 'matches' && filters.competition !== undefined) {
        window.scrollTo({ top: 0 });
      } else {
        rootRef.current?.scrollIntoView({ block: 'nearest' });
      }
    },
    [national, tabHref, tabPaths],
  );

  useEffect(() => {
    function restoreMatchFilters(tab: TabKey) {
      if (tab !== 'matches' || data.team.isNational) return;
      setMatchFilters(
        resolveTeamMatchFilters(data.fixtures, new URLSearchParams(window.location.search)),
      );
      setStatus('allStatus');
    }
    // Earlier links (#squad, #effectif, #التشكيلة …) pick the tab; on the path routes they are
    // then rewritten to the tab's own path.
    function fromHash() {
      const raw = keyFromHash(window.location.hash);
      if (!raw) return;
      const p = data.populated;
      const known =
        raw === 'overview' ||
        (raw === 'table'
          ? Boolean(data.standings && !data.team.isNational)
          : raw === 'transfers'
            ? p.transfers && !data.team.isNational
            : p[raw]);
      const key: TabKey = known ? raw : 'overview';
      setTab(key);
      restoreMatchFilters(key);
      rootRef.current?.setAttribute('data-tab', key);
      if (tabPaths && key !== 'table') {
        const path = tabPaths[key] ?? tabPaths.overview;
        if (path) window.history.replaceState(null, '', path + window.location.search);
      }
    }
    // Back/forward between tab paths.
    function fromPath() {
      if (!tabPaths) return;
      const here = decodeURIComponent(window.location.pathname);
      const hit = (Object.entries(tabPaths) as [HubTab, string][]).find(
        ([, v]) => decodeURIComponent(v) === here,
      );
      if (hit) {
        setTab(hit[0]);
        restoreMatchFilters(hit[0]);
        rootRef.current?.setAttribute('data-tab', hit[0]);
      }
    }
    fromHash();
    window.addEventListener('hashchange', fromHash);
    window.addEventListener('popstate', fromPath);
    return () => {
      window.removeEventListener('hashchange', fromHash);
      window.removeEventListener('popstate', fromPath);
    };
  }, [tabPaths, data.populated, data.standings, data.team.isNational, data.fixtures]);

  const navigateTab = (event: MouseEvent<HTMLAnchorElement>, key: TabKey) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    select(key);
  };

  const tabLink = (key: TabKey, label: string) => (
    <a href={tabHref(key)} className="link" onClick={(event) => navigateTab(event, key)}>
      {label}
      <ArrowIcon />
    </a>
  );

  const now = useRenderNow(data.renderNow);
  const { featured, recent, live, upcoming, results, other } = useMemo(
    () => teamMatchView(liveFixtures, team.id, now),
    [liveFixtures, team.id, now],
  );
  const compName = (id: number | null) => data.competitions.find((c) => c.id === id)?.name ?? '';
  const teamPlayerHref = (slug: string | null | undefined) =>
    slug ? playerHref(locale, slug) : null;
  const timeZone = useViewerTimeZone();
  const featuredScorers =
    featured && featured.id === data.latestScorers?.fixtureId && !featured.awaitingUpdate
      ? data.latestScorers
      : null;
  const venue = featured?.venue?.name;
  const nextCards = (filters: TeamMatchFilters = {}) => {
    const nextList = filterTeamMatches(upcoming, filters).slice(0, 3);
    return (
      <UpcomingRail
        fixtures={nextList}
        locale={locale}
        heading={t('next')}
        kinds={Object.fromEntries(
          nextList.map((fixture) => [
            fixture.id,
            compName(fixture.competitionId) || fixture.competitionName,
          ]),
        )}
        homeLayout
        now={now}
      />
    );
  };

  const listGames = (list: HubFixture[]) => {
    let last = '';
    return list.map((f) => {
      const label = `${kickoffDayKey(new Date(f.kickoffAt), timeZone)} · ${compName(f.competitionId) || f.competitionName}`;
      const head =
        label !== last ? (
          <h3 className="nt-datehead">
            <LocalTime
              date={f.kickoffAt}
              locale={locale}
              format="date"
              dateOptions={SHORT_MATCH_DATE_OPTIONS}
            />
            {' · '}
            {compName(f.competitionId) || f.competitionName}
          </h3>
        ) : null;
      last = label;
      return (
        <div key={f.id} className="nt-gamegroup">
          {head}
          <CompetitionMatchRow fixture={f} locale={locale} minute={f.minute} />
        </div>
      );
    });
  };

  const table = (labels: string[], rows: ReactNode, caption: string, cls = '') => (
    <div className="nt-table-frame">
      <table className={`pl-ranking nt-table ${cls}`}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {labels.map((l, i) => (
              <th key={i} scope="col">
                {l}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );

  const facts = (rows: [string, ReactNode][]) => (
    <dl className="nt-facts nt-frame">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );

  const standingTable = (full: boolean) => {
    const s = data.standings;
    if (!s) return null;
    const headers = full
      ? [
          '#',
          t(national ? 'teamNameNational' : 'teamName'),
          t('P'),
          t('W'),
          t('D'),
          t('L'),
          t('GF'),
          t('GA'),
          t('GD'),
          t('Pts'),
        ]
      : ['#', t(national ? 'teamNameNational' : 'teamName'), t('P'), t('GD'), t('Pts')];
    const provisional = mounted
      ? overlayLiveStandings(
          s.rows,
          [...livePatches.values()].filter(
            (f) => f.competitionId === s.competitionId && f.seasonYear === s.seasonYear,
          ),
        ).rows
      : s.rows;
    const rows = provisional.map((r, index) => (
      <tr
        key={`${r.groupLabel}-${r.teamId}`}
        className={r.teamId === team.id ? 'nt-current-team' : undefined}
      >
        <td>{fmtNumber(index + 1, locale)}</td>
        <th scope="row">
          <span className="nt-teamcell">
            <TeamMark
              className="nt-row-mark"
              src={r.team?.logoUrl}
              status={r.team?.logoStatus}
              teamId={r.teamId}
              isNational={r.team?.isNational ?? national}
              countryCode={r.team?.countryCode}
              name={r.team?.name}
              code={r.team?.code}
              size={21}
            />
            {r.team?.slug ? (
              <IntentLink href={teamHref(locale, r.team)}>
                <bdi>{r.teamId === team.id ? team.name : getTeamDisplayName(r.team, locale)}</bdi>
              </IntentLink>
            ) : (
              <bdi>{getTeamDisplayName(r.team ?? null, locale)}</bdi>
            )}
          </span>
        </th>
        {(full
          ? [r.played, r.won ?? 0, r.drawn ?? 0, r.lost ?? 0, r.goalsFor ?? 0, r.goalsAgainst ?? 0]
          : [r.played]
        ).map((v, i) => (
          <td key={i}>{fmtNumber(v, locale)}</td>
        ))}
        <td>
          <bdi>{signed(r.goalDiff ?? 0)}</bdi>
        </td>
        <td>
          <b>{fmtNumber(r.points, locale)}</b>
        </td>
      </tr>
    ));
    return (
      <div className={full ? 'ars-full-table' : 'ars-table'}>
        {provisional.some((row) => row.provisional) && <p>{tLeague('provisionalStandings')}</p>}
        {table(headers, rows, t('table', { competition: s.competitionName }), 'nt-standings')}
      </div>
    );
  };

  const details = () => {
    const rows: [string, ReactNode][] = [];
    if (data.details.coach) {
      rows.push([
        t(national ? 'coachNational' : 'coach'),
        data.details.coachHref ? (
          <IntentLink key="c" href={data.details.coachHref} className="nt-person-link">
            <bdi>{data.details.coach}</bdi>
          </IntentLink>
        ) : (
          <bdi key="c">{data.details.coach}</bdi>
        ),
      ]);
    }
    if (data.details.captain) {
      const href = teamPlayerHref(data.details.captain.slug);
      rows.push([
        t('captain'),
        href ? (
          <IntentLink key="cap" href={href} className="nt-person-link">
            <bdi>{data.details.captain.name}</bdi>
          </IntentLink>
        ) : (
          <bdi key="cap">{data.details.captain.name}</bdi>
        ),
      ]);
    }
    if (!national && data.details.venue)
      rows.push([t('homeground'), <bdi key="v">{data.details.venue}</bdi>]);
    if (!national && data.details.founded)
      rows.push([t('founded'), <bdi key="f">{data.details.founded}</bdi>]);
    return rows.length ? (
      <Section title={t(national ? 'detailsNational' : 'details')}>{facts(rows)}</Section>
    ) : null;
  };

  const progress = () =>
    data.progress.length ? (
      <Section title={t('progress')}>
        <div className="nt-frame ars-progress">
          {data.progress.map((p) => {
            const filters = { competition: p.competitionId, season: data.seasonYear };
            const matchesPath = tabPaths?.matches;
            if (!matchesPath) {
              return (
                <div className="ars-stage" key={p.competitionId}>
                  <b>{p.name}</b>
                  <span>{p.value}</span>
                </div>
              );
            }
            const action = t('competitionMatchesLink', { club: team.name, competition: p.name });
            return (
              <a
                key={p.competitionId}
                href={teamMatchFilterHref(matchesPath, filters)}
                className="ars-stage"
                aria-label={p.value ? `${action} · ${p.value}` : action}
                onClick={(event) => {
                  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  select('matches', filters);
                }}
              >
                <b>{p.name}</b>
                <span>{p.value}</span>
                <ChevronIcon dir="right" />
              </a>
            );
          })}
        </div>
      </Section>
    ) : null;

  const standingsCard = () => {
    const standings = data.standings;
    if (!standings) return null;
    if (national) {
      return (
        <Section
          title={t('groupStandings')}
          action={<small className="nt-meta">{standings.competitionName}</small>}
        >
          {standingTable(false)}
        </Section>
      );
    }

    const title = t('table', { competition: standings.competitionName });
    const heading = standings.editionStandingsHref ? (
      <IntentLink href={standings.editionStandingsHref} className="nt-standings-title-link">
        {title}
      </IntentLink>
    ) : (
      title
    );
    return (
      <Section title={heading} action={tabLink('table', t('fullTable'))}>
        {standingTable(false)}
      </Section>
    );
  };

  const rankTable = (compKey: number | 'all', metric: TallyMetric, limit: number) => {
    const entries = rankTallies(data.tallies, compKey, metric);
    const rows = (limit ? entries.slice(0, limit) : entries).map((e, index) => {
      const href = teamPlayerHref(e.playerId != null ? data.playerSlugs[String(e.playerId)] : null);
      const body = (
        <>
          <TeamMark
            className="nt-row-mark"
            src={team.logoUrl}
            status={team.logoStatus}
            isNational={national}
            countryCode={team.countryCode}
            name={team.name}
            code={team.code}
            size={20}
          />
          <bdi>{e.name}</bdi>
        </>
      );
      return (
        <tr key={e.key}>
          <td>{fmtNumber(index + 1, locale)}</td>
          <th scope="row">
            {href ? (
              <IntentLink href={href} className="nt-person-link">
                {body}
              </IntentLink>
            ) : (
              <span className="nt-person-link">{body}</span>
            )}
          </th>
          <td>
            <b>{fmtNumber(e.value, locale)}</b>
          </td>
        </tr>
      );
    });
    return {
      total: entries.length,
      node: entries.length ? (
        table(['#', t('player'), t(metric)], rows, `${t(metric)}`, 'nt-ranking')
      ) : (
        <p className="nt-meta">{t('noData')}</p>
      ),
    };
  };

  const side = (filters?: TeamMatchFilters) => (
    <aside className="nt-side">
      {nextCards(filters)}
      {national ? standingsCard() : progress()}
      {details()}
    </aside>
  );
  const withSide = (main: ReactNode, filters?: TeamMatchFilters) => (
    <div className="nt-layout">
      <div className="nt-main">{main}</div>
      {side(filters)}
    </div>
  );

  // ── Tabs ──
  const scorers = rankTable('all', 'goals', 10);
  const overview = (
    <div className="nt-overview">
      {featured && (
        <div className="pl-feature nt-feature">
          <HomeFeaturedMatch
            fixture={featured}
            competitionName={compName(featured.competitionId) || featured.competitionName}
            locale={locale}
            labels={{
              matchCentre: t('matchCentre'),
              today: tHomepage('today'),
              tomorrow: tHomepage('tomorrow'),
              liveTag: tMatch('live'),
              halfTime: tMatch('halfTime'),
              fullTime: tMatch('fullTime'),
            }}
            now={now}
            homeLayout
            bottomContent={
              featuredScorers?.home.length || featuredScorers?.away.length || venue ? (
                <div className="nt-feature-details">
                  {featuredScorers?.home.length || featuredScorers?.away.length ? (
                    <div className="nt-feature-scorers">
                      <bdi>{featuredScorers.home.join(' · ')}</bdi>
                      <bdi>{featuredScorers.away.join(' · ')}</bdi>
                    </div>
                  ) : null}
                  {venue && <bdi className="nt-feature-venue">{venue}</bdi>}
                </div>
              ) : null
            }
          />
        </div>
      )}
      {nextCards()}
      <div className="nt-main">
        {recent.length > 0 && (
          <Section title={t('recent')} action={tabLink('matches', t('allMatches'))}>
            {listGames(recent)}
          </Section>
        )}
        {scorers.total > 0 && (
          <Section title={t('scorers')} action={tabLink('stats', t('allStats'))}>
            {scorers.node}
          </Section>
        )}
        {!national && progress()}
      </div>
      <aside className="nt-side">
        {standingsCard()}
        {details()}
      </aside>
    </div>
  );

  // Matches
  const compKeys = ['all', ...data.competitions.map((c) => String(c.id))];
  const comp = matchFilters.competition?.toString() ?? 'all';
  const selectCompetition = (value: string) => {
    const season = matchFilters.season?.toString();
    const filters = resolveTeamMatchFilters(data.fixtures, { competition: value, season });
    // A competition with no fixtures in this edition opens its available club matches.
    const next =
      filters.competition === undefined
        ? resolveTeamMatchFilters(data.fixtures, { competition: value })
        : filters;
    setMatchFilters(next);
    if (!national && tabPaths?.matches)
      window.history.replaceState(null, '', teamMatchFilterHref(tabPaths.matches, next));
  };
  const compLabel = (k: string) => (k === 'all' ? t('all') : compName(Number(k)));
  const matchSections = [
    { key: 'live', title: tMatch('live'), fixtures: live },
    { key: 'upcoming', title: t('upcoming'), fixtures: upcoming },
    { key: 'results', title: t('results'), fixtures: results },
    { key: 'other', title: tLeague('fixtures'), fixtures: other },
  ].filter(({ key }) => status === 'allStatus' || status === key);
  const filteredSections = matchSections.map((section) => ({
    ...section,
    fixtures: filterTeamMatches(section.fixtures, matchFilters),
  }));
  const matchesPanel = withSide(
    <>
      <div className="nt-tools">
        <div className="nt-filtertabs" role="group" aria-label={t('matches')}>
          {(['allStatus', 'upcoming', 'results'] as const).map((filter) => (
            <button
              key={filter}
              type="button"
              className="nt-chip"
              aria-pressed={filter === status}
              onClick={() => setStatus(filter)}
            >
              {t(filter)}
            </button>
          ))}
        </div>
        <span className="sr-only" id={`${controlsId}-matches`}>
          {t('filter')}
        </span>
        <PeriodSelect
          labelledBy={`${controlsId}-matches`}
          value={comp}
          onChange={selectCompetition}
          display={compLabel(comp)}
        >
          {compKeys.map((k) => (
            <option key={k} value={k}>
              {compLabel(k)}
            </option>
          ))}
        </PeriodSelect>
      </div>
      {filteredSections.map(({ key, title, fixtures: list }) =>
        list.length ? (
          status === 'allStatus' ? (
            <Section key={key} title={title}>
              {listGames(list)}
            </Section>
          ) : (
            <div key={key} className="nt-fixture-list">
              {listGames(list)}
            </div>
          )
        ) : status !== 'allStatus' ? (
          <div key={key} className="nt-empty nt-frame">
            <p>{t(key === 'results' ? 'noResults' : 'noUpcoming')}</p>
          </div>
        ) : null,
      )}
    </>,
    matchFilters,
  );

  // Squad
  const apps = useMemo(
    () => new Map(rankTallies(data.tallies, 'all', 'apps').map((e) => [e.key, e.value])),
    [data.tallies],
  );
  // Match-sheet coverage: with none, a count would be a made-up 0, so the cell shows a dash.
  const covered = data.stats.coveredIds.length;
  const totalInScope = data.stats.fixtureIds.length;
  const appsCell = (id: number) =>
    covered === 0 ? '\u2014' : fmtNumber(apps.get(String(id)) ?? 0, locale);
  const shown = SQUAD_POSITIONS.filter((p) => position === 'allPositions' || p === position);
  const posLabel = (k: string) => t(k as SquadPosition | 'allPositions');
  const squadPanel = withSide(
    <>
      <div className="nt-tools">
        {national ? (
          <div>
            <b>{data.squadCaption ?? t('squadNational')}</b>
            <span className="nt-meta nt-block">
              {fmtNumber(data.squad.length, locale)} {t('players')}
            </span>
          </div>
        ) : (
          <span className="nt-meta">
            {t('squadList')} · {fmtNumber(data.squad.length, locale)}
          </span>
        )}
        <span className="sr-only" id={`${controlsId}-position`}>
          {t('position')}
        </span>
        <PeriodSelect
          labelledBy={`${controlsId}-position`}
          value={position}
          onChange={setPosition}
          display={posLabel(position)}
        >
          {['allPositions', ...SQUAD_POSITIONS].map((k) => (
            <option key={k} value={k}>
              {posLabel(k)}
            </option>
          ))}
        </PeriodSelect>
      </div>
      {data.squad.length > 0 && (
        <p className="nt-note" id="nt-apps-note">
          {t(national ? 'appsNoteNational' : 'appsNoteClub', {
            seasons: data.stats.seasonLabel,
            covered: fmtNumber(covered, locale),
            total: fmtNumber(totalInScope, locale),
          })}
        </p>
      )}
      {data.squad.length === 0 ? (
        <p className="nt-empty nt-frame">{t('noData')}</p>
      ) : (
        shown.map((pos) => {
          const list = data.squad
            .filter((p) => p.position === pos)
            .sort((a, b) => (a.number ?? 999) - (b.number ?? 999));
          if (!list.length) return null;
          const rows = list.map((p) => {
            const third = national ? (p.club?.name ?? '') : (p.nationality ?? '');
            const captain = data.details.captain?.slug === p.slug;
            return (
              <tr key={p.id}>
                <td className="nt-num">{p.number != null ? fmtNumber(p.number, locale) : ''}</td>
                <th scope="row">
                  <IntentLink href={playerHref(locale, p.slug)} className="nt-person-link">
                    <bdi>{p.name}</bdi>
                    {captain ? (
                      <span className="nt-capt" title={t('captain')} aria-label={t('captain')}>
                        C
                      </span>
                    ) : null}
                  </IntentLink>
                  <small className="nt-mobileclub">{third}</small>
                </th>
                <td className="nt-club">
                  <span>
                    {national && p.club ? (
                      <TeamMark
                        className="nt-clubmark"
                        src={p.club.logoUrl}
                        name={p.club.name}
                        code={p.club.code}
                        size={20}
                      />
                    ) : null}
                    {third}
                  </span>
                </td>
                <td>{appsCell(p.id)}</td>
              </tr>
            );
          });
          return (
            <Section key={pos} title={t(pos)}>
              {table(
                ['#', t('player'), t(national ? 'club' : 'nationality'), t('caps')],
                rows,
                t(pos),
                'nt-squad',
              )}
            </Section>
          );
        })
      )}
    </>,
  );

  // Stats
  const statComps = [
    'all',
    ...data.competitions
      .filter((c) => data.tallies.some((x) => x.competitionId === c.id))
      .map((c) => String(c.id)),
  ];
  const [statComp, setStatComp] = useState('all');
  const statKey: number | 'all' = statComp === 'all' ? 'all' : Number(statComp);
  const metrics = TALLY_METRICS.filter((m) => rankTallies(data.tallies, statKey, m).length);
  const [metricRaw, setMetric] = useState<TallyMetric>('goals');
  const metric: TallyMetric = metrics.includes(metricRaw) ? metricRaw : (metrics[0] ?? 'goals');
  const [full, setFull] = useState(false);
  const ranked = rankTable(statKey, metric, full ? 0 : 20);
  const inScope = new Set(data.stats.fixtureIds);
  const scopeMatches = liveFixtures.filter(
    (f) =>
      inScope.has(f.id) &&
      (statKey === 'all' || f.competitionId === statKey) &&
      getMatchState(f.statusCode, new Date(f.kickoffAt), new Date(now)) === 'finished',
  ).length;
  const throughLabel = data.stats.through
    ? formatDateLabel(toSiteDateKey(new Date(data.stats.through)), locale, '')
    : null;
  const statsPanel = withSide(
    <>
      <div className="nt-tools">
        <span className="sr-only" id={`${controlsId}-stats-competition`}>
          {t('filter')}
        </span>
        <PeriodSelect
          labelledBy={`${controlsId}-stats-competition`}
          value={statComp}
          onChange={(v) => {
            setStatComp(v);
            setFull(false);
          }}
          display={compLabel(statComp)}
        >
          {statComps.map((k) => (
            <option key={k} value={k}>
              {compLabel(k)}
            </option>
          ))}
        </PeriodSelect>
        {metrics.length > 0 && (
          <>
            <span className="sr-only" id={`${controlsId}-stats-metric`}>
              {t('category')}
            </span>
            <PeriodSelect
              labelledBy={`${controlsId}-stats-metric`}
              value={metric}
              onChange={(v) => {
                setMetric(v as TallyMetric);
                setFull(false);
              }}
              display={t(metric)}
            >
              {metrics.map((m) => (
                <option key={m} value={m}>
                  {t(m)}
                </option>
              ))}
            </PeriodSelect>
          </>
        )}
      </div>
      <p className="nt-scope">
        {[
          team.name,
          data.stats.seasonLabel,
          compLabel(statComp),
          throughLabel ? t('dataUpTo', { date: throughLabel }) : t('noSheets'),
          t('matchCount', { count: scopeMatches }),
        ].join(' · ')}
      </p>
      {ranked.node}
      {ranked.total > 20 && (
        <button type="button" className="nt-expand" onClick={() => setFull((v) => !v)}>
          {full ? t('showFewer') : t('viewAll', { count: ranked.total })}
          <ChevronIcon />
        </button>
      )}
    </>,
  );

  // Transfers (club)
  const typeLabel = (type: string | null) => {
    const v = (type ?? '').toLowerCase();
    if (v.includes('loan') && v.includes('end')) return t('endLoan');
    if (v.includes('loan')) return t('loan');
    if (v.includes('free')) return t('free');
    if (!v || v === 'n/a' || v === '-') return '';
    return v.includes('€') || v.includes('$') || v.includes('£') || /\d/.test(v)
      ? t('permanent')
      : (type ?? '');
  };
  const transfersPanel = data.transfers
    ? withSide(
        <>
          <div className="nt-tools">
            <div>
              <b>{t('window', { season: data.seasonLabel })}</b>
              <small className="nt-block nt-meta">{t('firstTeam')}</small>
            </div>
            <span className="sr-only" id={`${controlsId}-transfers`}>
              {t('type')}
            </span>
            <PeriodSelect
              labelledBy={`${controlsId}-transfers`}
              value={moveFilter}
              onChange={setMoveFilter}
              display={moveFilter === 'both' ? t('allStatus') : t(moveFilter as 'in' | 'out')}
            >
              {(['both', 'in', 'out'] as const).map((k) => (
                <option key={k} value={k}>
                  {k === 'both' ? t('allStatus') : t(k)}
                </option>
              ))}
            </PeriodSelect>
          </div>
          {(['in', 'out'] as const)
            .filter((k) => moveFilter === 'both' || moveFilter === k)
            .map((k) => {
              const list = data.transfers![k];
              return (
                <Section key={k} title={t(k)}>
                  {list.length ? (
                    table(
                      [t('player'), t(k === 'in' ? 'from' : 'to'), t('type')],
                      list.map((m) => (
                        <tr key={m.key}>
                          <th scope="row">
                            {m.player.slug ? (
                              <IntentLink
                                href={playerHref(locale, m.player.slug)}
                                className="nt-person-link"
                              >
                                <bdi>{m.player.name}</bdi>
                              </IntentLink>
                            ) : (
                              <bdi>{m.player.name}</bdi>
                            )}
                          </th>
                          <td>
                            <bdi>{m.other}</bdi>
                          </td>
                          <td>{typeLabel(m.type)}</td>
                        </tr>
                      )),
                      t(k),
                      'ars-transfers',
                    )
                  ) : (
                    <p className="nt-empty nt-frame">{t('noData')}</p>
                  )}
                </Section>
              );
            })}
        </>,
      )
    : null;

  const pop = data.populated;
  const tabs: HubTab[] = [
    'overview',
    ...(pop.matches ? (['matches'] as const) : []),
    ...(pop.squad ? (['squad'] as const) : []),
    ...(pop.stats ? (['stats'] as const) : []),
    ...(pop.transfers && !national ? (['transfers'] as const) : []),
  ];
  const tabLabel = (k: TabKey) =>
    k === 'squad' && national ? t('squadNational') : t(k as Exclude<TabKey, 'table'>);
  const asOfLabel = formatDateLabel(toSiteDateKey(new Date(data.asOf)), locale, '');
  const seasonLabel =
    tab === 'matches' && matchFilters.season !== undefined
      ? formatSeason(matchFilters.season)
      : data.seasonLabel;

  return (
    <div
      className={`pl pl-page pl-home-cards nt-page ${mcFont.variable}`}
      data-team-hub={national ? 'national' : 'club'}
    >
      <div className="pl-identity nt-identity">
        <TeamMark
          className="mark nt-crest"
          teamId={team.id}
          src={team.logoUrl}
          status={team.logoStatus}
          isNational={national}
          countryCode={team.countryCode}
          name={team.name}
          alt={identityAlt}
          code={team.code}
          primary={team.primaryColor}
          secondary={team.secondaryColor}
          size={128}
        />
        <div className="nt-title">
          <h1>
            <bdi>{team.name}</bdi>
          </h1>
          {(data.subtitle || countryLink) && (
            <p className="byline">
              {countryLink && (
                <Link className="pl-country-link" href={countryLink.href} prefetch={false}>
                  <span>{countryLink.label}</span>
                </Link>
              )}
              {countryLink && data.subtitle && ' · '}
              {data.subtitle}
            </p>
          )}
        </div>
        <div className="nt-dateline">
          {national ? (
            <>
              {t('snapshot')}
              <strong>{asOfLabel}</strong>
            </>
          ) : (
            <>
              <strong>
                <bdi>{seasonLabel}</bdi>
              </strong>
              {t('asOf', { date: asOfLabel })}
            </>
          )}
        </div>
        <button
          type="button"
          className="pl-pin nt-follow"
          aria-pressed={following}
          aria-label={`${t('follow')} · ${team.name}`}
          title={t(following ? 'followed' : 'follow')}
          onClick={() =>
            toggleTeam(team.id, {
              n: team.name,
              h: teamHref(locale, team),
              l: team.logoUrl ?? undefined,
            })
          }
        >
          <StarIcon />
        </button>
      </div>

      <div ref={rootRef} className="pl-panels nt-panels" data-tab={tab} suppressHydrationWarning>
        {tabPaths ? null : <script dangerouslySetInnerHTML={{ __html: HASH_INIT }} />}
        <nav className="pl-tabs nt-tabs" aria-label={team.name}>
          {tabs.map((k, index) => (
            <a
              key={k}
              href={tabHref(k)}
              className="pl-tab"
              data-pl-tab={k}
              aria-current={tab === k ? 'page' : undefined}
              onClick={(event) => navigateTab(event, k)}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
                event.preventDefault();
                const direction = locale === 'ar' ? -1 : 1;
                const step = event.key === 'ArrowRight' ? direction : -direction;
                const next = tabs[(index + step + tabs.length) % tabs.length];
                select(next);
                event.currentTarget.parentElement
                  ?.querySelector<HTMLAnchorElement>(`[data-pl-tab="${next}"]`)
                  ?.focus();
              }}
            >
              {tabLabel(k)}
            </a>
          ))}
        </nav>
        <div data-pl-panel="overview">{overview}</div>
        {pop.matches ? <div data-pl-panel="matches">{matchesPanel}</div> : null}
        {pop.squad ? <div data-pl-panel="squad">{squadPanel}</div> : null}
        {pop.stats ? <div data-pl-panel="stats">{statsPanel}</div> : null}
        {pop.transfers && transfersPanel ? (
          <div data-pl-panel="transfers">{transfersPanel}</div>
        ) : null}
        {!national && data.standings ? (
          <div data-pl-panel="table">
            {withSide(
              <Section title={t('table', { competition: data.standings.competitionName })}>
                {standingTable(true)}
              </Section>,
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
