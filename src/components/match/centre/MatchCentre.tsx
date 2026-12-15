'use client';

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import type { MatchEvent, MatchLineup, MatchTeamStats } from '@/lib/db/queries/match-detail';
import { useLiveFixtures } from '@/hooks/useLiveFixtures';
import { LocalTime } from '@/components/shared/LocalTime';
import { IntentLink } from '@/components/shared/IntentLink';
import { ScorePair } from '@/components/shared/ScorePair';
import { isStandingsFixture } from '@/lib/standings/ranking';
import { isPendingFinal, overlayLiveStandings } from '@/lib/standings/overlay-live';
import { isLive } from '@/lib/match-status';
import {
  buildIncidents,
  incidentFilter,
  isGoal,
  keyMomentIncidents,
  KEY_METRICS,
  metric,
  METRIC_GROUPS,
  minuteText,
  tableRows,
  type Incident,
  type IncidentFilter,
  type LiveFixture,
  type Metric,
  type MetricKey,
  type Phase,
  type TableScope,
} from '@/lib/match/match-centre';
import { EventIcon, NavIcon } from './icons';
import { Lineups } from './Lineups';
import { Mark, MatchScoreCard, useMatchScore } from './MatchBoard';
import { useCentreData } from './useCentreData';
import type { McMatch, McTable, McTeam, McUpcoming } from './types';
import { keyLineups, playerDisplayName } from '@/lib/match/player-identity';
import { buildMatchRecap } from '@/lib/match/match-recap';
import { lineupState as computeLineupState } from '@/lib/match/lineup-state';
import { formatMoroccoKickoff } from '@/lib/match/key-facts';
import { playerHref } from '@/lib/seo/person-paths';
import { getMatchContentState, matchStatusCopy } from '@/lib/seo/match-metadata';
import {
  buildH2HNarrative,
  buildLiveNarrative,
  buildMatchAnswer,
  buildPreview,
  buildRecap,
  narrativeScorers,
  type H2HSummary,
} from '@/lib/seo/match-narrative';

export type TabId = 'overview' | 'events' | 'stats' | 'lineups' | 'table';

/** Old in-page anchors (#sec-…) still linked from elsewhere. */
const ALIASES: Record<string, TabId> = {
  'sec-lineups': 'lineups',
  'sec-events': 'events',
  'sec-statistics': 'stats',
  'sec-players': 'stats',
};

type T = ReturnType<typeof useTranslations<'matchCentre'>>;

// ── Building blocks ──────────────────────────────────────────────────────────────────────

function Section({
  title,
  link,
  children,
}: {
  title: string;
  link?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section className="mc-section">
      <div className="pl-head">
        <h2>{title}</h2>
        {link && (
          <a href={link.href} className="link">
            {link.label} <NavIcon name="arrow" />
          </a>
        )}
      </div>
      {children}
    </section>
  );
}

function Choices<V extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: Array<[V, string]>;
  value: V;
  onChange: (v: V) => void;
  label: string;
}) {
  // A single option (today: "Match" on the stats tab) is not a useful control.
  // Keep the component for a future half/full split; render nothing until there
  // are at least two periods so the stats card sits flush under the tabs.
  if (items.length < 2) return null;
  return (
    <div className="mc-choices" role="group" aria-label={label}>
      {items.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

function Upcoming({
  cards,
  label,
  locale,
  today,
  tomorrow,
}: {
  cards: McUpcoming[];
  label: string;
  locale: McMatch['locale'];
  today: string;
  tomorrow: string;
}) {
  if (cards.length === 0) return null;
  return (
    <section className="soon pl-coming" aria-label={label}>
      <div className="upgrid">
        {cards.map((c) => (
          <a key={c.id} href={c.href} className="sooncard">
            <div className="cardtop">
              <LocalTime
                date={c.iso}
                locale={locale}
                format="date"
                todayLabel={today}
                tomorrowLabel={tomorrow}
              />
            </div>
            <div className="upcoming-match">
              <div className="pair">
                {[c.home, c.away].map((tm, i) => (
                  <div key={i} className="teamline">
                    <Mark
                      src={tm.logo}
                      name={tm.name}
                      code={tm.code}
                      primary={tm.primary}
                      secondary={tm.secondary}
                      status={tm.logoStatus}
                    />
                    <bdi>{tm.name}</bdi>
                  </div>
                ))}
              </div>
              <LocalTime date={c.iso} locale={locale} format="time" className="when" />
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}

// ── Events ───────────────────────────────────────────────────────────────────────────────

type FeedItem =
  | { type: 'incident'; inc: Incident }
  | { type: 'break'; key: string; label: string; score: [number, number] | null };

function incidentLabel(i: Incident, t: T, teamName: string): { label: string; extra: string } {
  switch (i.kind) {
    case 'goal':
      return { label: t('events.goal'), extra: teamName };
    case 'penaltyGoal':
      return { label: t('events.penaltyGoal'), extra: teamName };
    case 'ownGoal':
      return { label: t('events.ownGoal'), extra: teamName };
    case 'missedPenalty':
      return { label: t('events.missedPenalty'), extra: teamName };
    case 'yellow':
      return { label: t('events.yellow'), extra: teamName };
    case 'secondYellow':
      return { label: t('events.secondYellow'), extra: teamName };
    case 'red':
      return { label: t('events.red'), extra: teamName };
    case 'var':
      return { label: 'VAR', extra: i.detail ?? t('events.var') };
    default:
      return { label: t('events.sub'), extra: teamName };
  }
}

function IncidentRow({ i, m, t }: { i: Incident; m: McMatch; t: T }) {
  const team = i.side === 0 ? m.home : m.away;
  const min = <bdi>{minuteText(i)}</bdi>;
  const who = (name: string | null, slug?: string) => {
    const label = playerDisplayName(name, null, t('events.unknownPlayer'));
    return slug && name?.trim() ? (
      <IntentLink className="mc-event-player" href={playerHref(m.locale, slug)}>
        <bdi>{label}</bdi>
      </IntentLink>
    ) : (
      label
    );
  };
  if (i.kind === 'sub') {
    return (
      <li className="mc-incident">
        {min}
        <span className="mc-symbol" aria-hidden="true" />
        <span className="mc-event-name mc-sub-pair">
          <strong>
            <EventIcon kind="on" className="mc-incident-icon" />
            <span className="sr">{t('events.on')} </span>
            {who(i.inName, i.inSlug)}
          </strong>
          <small>
            <EventIcon kind="off" className="mc-incident-icon" />
            <span className="sr">{t('events.off')} </span>
            <span>
              {who(i.outName, i.outSlug)} · {t('events.sub')}
            </span>
            <span className="sr"> · {team.name}</span>
          </small>
        </span>
        <b />
        <Mark
          src={team.logo}
          size={36}
          name={team.name}
          code={'code' in team ? team.code : undefined}
          primary={'primary' in team ? team.primary : undefined}
          secondary={'secondary' in team ? team.secondary : undefined}
        />
      </li>
    );
  }
  const { label, extra } = incidentLabel(i, t, team.name);
  const symbol =
    i.kind === 'var' ? (
      <span className="mc-var">VAR</span>
    ) : isGoal(i.kind) ? (
      <EventIcon kind="goal" className="mc-incident-icon" />
    ) : i.kind === 'yellow' ? (
      <EventIcon kind="yellow" className="mc-incident-icon" />
    ) : i.kind === 'red' || i.kind === 'secondYellow' ? (
      <EventIcon kind="red" className="mc-incident-icon" />
    ) : null;
  return (
    <li className="mc-incident">
      {min}
      <span className="mc-symbol" aria-hidden="true">
        {symbol}
      </span>
      <span className="mc-event-name">
        <strong>{who(i.player, i.playerSlug)}</strong>
        <small>
          {label} ·{' '}
          {i.kind === 'goal' && i.assist ? (
            <>
              {t('events.assist')} · {who(i.assist, i.assistSlug)}
            </>
          ) : (
            extra
          )}
          {(extra !== team.name || (i.kind === 'goal' && i.assist)) && (
            <span className="sr"> · {team.name}</span>
          )}
        </small>
      </span>
      <b className="mc-miniscore">{i.score && <ScorePair home={i.score[0]} away={i.score[1]} />}</b>
      <Mark
        src={team.logo}
        size={36}
        name={team.name}
        code={'code' in team ? team.code : undefined}
        primary={'primary' in team ? team.primary : undefined}
        secondary={'secondary' in team ? team.secondary : undefined}
      />
    </li>
  );
}

function Feed({ items, m, t, empty }: { items: FeedItem[]; m: McMatch; t: T; empty: string }) {
  return (
    <ol className="mc-feed">
      {items.length === 0 ? (
        <li className="mc-empty">{empty}</li>
      ) : (
        items.map((it) =>
          it.type === 'break' ? (
            <li key={it.key} className="mc-break">
              {it.label}
              {it.score && (
                <>
                  {' '}
                  · <ScorePair home={it.score[0]} away={it.score[1]} />
                </>
              )}
            </li>
          ) : (
            <IncidentRow key={it.inc.key} i={it.inc} m={m} t={t} />
          ),
        )
      )}
    </ol>
  );
}

/** Newest first, with the template's Half-time / Full-time rows and Kick-off at the bottom. */
function fullFeed(
  incidents: Incident[],
  m: McMatch,
  phase: Phase,
  code: string,
  score: [number, number] | null,
  t: T,
): FeedItem[] {
  const items: FeedItem[] = [];
  const pastHalf =
    phase === 'halftime' ||
    phase === 'finished' ||
    (phase === 'live' && code !== '1H') ||
    (phase === 'interrupted' && incidents.some((i) => i.minute > 45));
  let htAdded = false;
  const htScore = (): [number, number] | null => {
    if (m.homeScoreHt != null && m.awayScoreHt != null) return [m.homeScoreHt, m.awayScoreHt];
    const first = incidents.filter((i) => isGoal(i.kind) && i.minute <= 45);
    return [first.filter((i) => i.side === 0).length, first.filter((i) => i.side === 1).length];
  };
  for (const inc of incidents) {
    if (pastHalf && !htAdded && inc.minute > 45) {
      items.push({ type: 'break', key: 'ht', label: t('events.halfTime'), score: htScore() });
      htAdded = true;
    }
    items.push({ type: 'incident', inc });
  }
  if (pastHalf && !htAdded)
    items.push({ type: 'break', key: 'ht', label: t('events.halfTime'), score: htScore() });
  if (phase === 'finished')
    items.push({ type: 'break', key: 'ft', label: t('events.fullTime'), score });
  items.reverse();
  if (phase !== 'upcoming')
    items.push({ type: 'break', key: 'ko', label: t('events.kickOff'), score: null });
  return items;
}

// ── Stats ────────────────────────────────────────────────────────────────────────────────

/**
 * Comparison bar: the side with the higher value is green, the other grey; a tie is grey on both
 * sides (no leader). Home is the first segment, so it sits on the right in Arabic.
 */
function Bar({ share }: { share: number }) {
  const lead = share > 50 ? 'home' : share < 50 ? 'away' : 'tie';
  return (
    <div className="mc-bar" data-lead={lead} aria-hidden="true">
      {share > 0 && <i className="mc-bar-home" style={{ width: `${share}%` }} />}
      {share < 100 && <i className="mc-bar-away" />}
    </div>
  );
}

function MetricRow({
  row,
  m,
  t,
  label,
}: {
  row: Metric;
  m: Pick<McMatch, 'home' | 'away'>;
  t: T;
  label?: string;
}) {
  const metricLabel = label ?? t(`stats.${row.key}`);
  return (
    <div className="mc-metric">
      <div aria-hidden="true">
        <bdi>{row.homeText}</bdi>
        <span>{metricLabel}</span>
        <bdi>{row.awayText}</bdi>
      </div>
      <span className="sr">
        {metricLabel}. <bdi>{m.home.name}</bdi> <bdi>{row.homeText}</bdi>. <bdi>{m.away.name}</bdi>{' '}
        <bdi>{row.awayText}</bdi>.
      </span>
      {row.share != null && <Bar share={row.share} />}
    </div>
  );
}

function StatCard({
  m,
  rows,
  grouped,
  t,
}: {
  m: McMatch;
  rows: Map<MetricKey, Metric>;
  grouped: boolean;
  t: T;
}) {
  return (
    <div className="mc-statcard">
      <div className="mc-cols">
        {[m.home, m.away].map((tm) => (
          <span key={tm.id}>
            <Mark
              src={tm.logo}
              size={36}
              name={tm.name}
              code={tm.code}
              primary={tm.primary}
              secondary={tm.secondary}
              status={tm.logoStatus}
            />
            <bdi>{tm.name}</bdi>
          </span>
        ))}
      </div>
      {grouped
        ? METRIC_GROUPS.map((g) => {
            const list = g.keys.map((k) => rows.get(k)).filter((r): r is Metric => !!r);
            if (list.length === 0) return null;
            return (
              <div key={g.id}>
                <h3>{t(`stats.${g.id}`)}</h3>
                {list.map((r) => (
                  <MetricRow key={r.key} row={r} m={m} t={t} />
                ))}
              </div>
            );
          })
        : KEY_METRICS.map((k) => rows.get(k))
            .filter((r): r is Metric => !!r)
            .map((r) => (
              <MetricRow
                key={r.key}
                row={r}
                m={m}
                t={t}
                label={r.key === 'shots' ? t('overview.totalShots') : undefined}
              />
            ))}
    </div>
  );
}

// ── Overview: summary and match details ──────────────────────────────────────────────────

function Summary({
  recap,
  match,
  t,
}: {
  recap: NonNullable<ReturnType<typeof buildMatchRecap>>;
  match: McMatch;
  t: T;
}) {
  const { moment, score } = recap;
  const redCard = moment.key === 'redDefeat' || moment.key === 'red';
  return (
    <section className="mc-section" aria-label={t('overview.summaryFull')}>
      <div className="mc-sumcard">
        <h2 className="mc-recap-headline">
          <span className="mc-recap-moment">
            <span className="mc-recap-label">
              {t.rich(`recap.${moment.key}`, {
                ...moment.values,
                bdi: (chunks) => <bdi>{chunks}</bdi>,
              })}
            </span>
            {redCard && <span aria-hidden="true">{' 🟥'}</span>}
            <span className="mc-recap-divider" aria-hidden="true">
              {' |'}
            </span>
          </span>{' '}
          <span className="mc-recap-context">
            <span className="mc-recap-fixture">
              <bdi className="mc-recap-label" title={match.home.name}>
                {match.home.name}
              </bdi>{' '}
              <span className="mc-recap-score">
                <ScorePair
                  className="mc-score-pair"
                  home={score.home}
                  away={score.away}
                  separator="-"
                />
              </span>{' '}
              <bdi className="mc-recap-label" title={match.away.name}>
                {match.away.name}
              </bdi>
            </span>
            <span className="mc-recap-divider" aria-hidden="true">
              {' | '}
            </span>
            <bdi className="mc-recap-label mc-recap-competition" title={match.competition.name}>
              {match.competition.name}
            </bdi>
          </span>
        </h2>
      </div>
    </section>
  );
}

/** Desktop-only card in the right-hand column (hidden on phones, where the board has these). */
function MatchDetails({ m, t }: { m: McMatch; t: T }) {
  const rows: Array<[string, ReactNode]> = [
    [t('details.competition'), m.competition.name],
    ...(m.roundLabel ? ([[t('details.round'), m.roundLabel]] as Array<[string, ReactNode]>) : []),
    [
      t('details.date'),
      <LocalTime
        key="date"
        date={m.kickoffIso}
        locale={m.locale}
        format="date"
        dateOptions={{ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }}
      />,
    ],
    ...(m.venue ? ([[t('details.venue'), m.venue]] as Array<[string, ReactNode]>) : []),
  ];
  return (
    <section className="mc-section mc-details">
      <div className="pl-head">
        <h2>{t('details.title')}</h2>
      </div>
      <dl className="mc-detailcard">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ── Table ────────────────────────────────────────────────────────────────────────────────

function Standings({
  m,
  table,
  live,
  scope,
  t,
}: {
  m: McMatch;
  table: McTable;
  live: LiveFixture[];
  scope: TableScope;
  t: T;
}) {
  const tLeague = useTranslations('leaguePage');
  const provisional =
    scope === 'overall' && table.standings
      ? overlayLiveStandings(
          table.standings,
          live.map((f) => ({
            ...f,
            id: f.fixtureId,
            statusCode: f.statusCode ?? 'LIVE',
          })),
        ).rows
      : null;
  const byTeam = new Map(table.base.map((team) => [team.teamId, team]));
  const liveScores = new Map<number, [number, number]>();
  for (const f of live) {
    if (f.pendingFinal) continue;
    liveScores.set(f.homeTeamId, [f.homeScore, f.awayScore]);
    liveScores.set(f.awayTeamId, [f.awayScore, f.homeScore]);
  }
  const rows = provisional
    ? provisional.flatMap((row) => {
        const team = row.teamId == null ? undefined : byTeam.get(row.teamId);
        return team
          ? [
              {
                ...team,
                ...row,
                teamId: team.teamId,
                goalDiff: row.goalDiff ?? 0,
                live: liveScores.get(team.teamId) ?? null,
              },
            ]
          : [];
      })
    : tableRows(table.base, table.results, live, scope);
  const sign = (n: number) => (n > 0 ? `+${n}` : String(n));
  return (
    <div className="standings">
      <table
        className="stand-table"
        aria-label={`${t('table.standings')} · ${t(`table.${scope}`)}`}
      >
        {provisional?.some((row) => row.provisional) && (
          <caption>{tLeague('provisionalStandings')}</caption>
        )}
        <colgroup>
          <col className="rank-col" />
          <col />
          <col className="number-col" />
          <col className="goal-col" />
          <col className="pts-col" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">{t('table.club')}</th>
            <th scope="col">
              <abbr title={t('table.played')}>{t('table.shortP')}</abbr>
            </th>
            <th scope="col">
              <abbr title={t('table.gd')}>{t('table.shortGD')}</abbr>
            </th>
            <th scope="col">
              <abbr title={t('table.points')}>{t('table.shortPts')}</abbr>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, index) => (
            <tr
              key={r.teamId}
              aria-current={r.teamId === m.home.id || r.teamId === m.away.id ? 'true' : undefined}
            >
              <td>{index + 1}</td>
              <th scope="row">
                <span className="standing-team">
                  <Mark src={r.logo} name={r.name} />
                  <bdi className="standing-name">
                    {r.href ? <a href={r.href}>{r.name}</a> : r.name}
                  </bdi>
                  {r.live && (
                    <>
                      {' '}
                      <span className="standing-live">
                        {t('table.live')}{' '}
                        <ScorePair home={r.live[0]} away={r.live[1]} separator="-" />
                      </span>
                    </>
                  )}
                </span>
              </th>
              <td>{r.played}</td>
              <td>
                <bdi>{sign(r.goalDiff)}</bdi>
              </td>
              <td className="standing-pts">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Tabs ─────────────────────────────────────────────────────────────────────────────────

function initScript(ids: TabId[]) {
  return `(function(){try{var r=document.currentScript.parentElement;var h=location.hash.slice(1);var a=${JSON.stringify(
    ALIASES,
  )};h=a[h]||h;if(${JSON.stringify(ids)}.indexOf(h)>0)r.setAttribute('data-tab',h);}catch(e){}})();`;
}

function Panel({ id, children }: { id: TabId; children: ReactNode }) {
  return (
    <section id={id} data-mc-panel={id} aria-labelledby={`mc-tab-${id}`} tabIndex={-1}>
      {children}
    </section>
  );
}

function MatchOverviewNarrative({
  m,
  live,
  events,
  h2h,
  table,
  t,
}: {
  m: McMatch;
  live: ReturnType<typeof useMatchScore>['live'];
  events: MatchEvent[];
  h2h: H2HSummary | null;
  table: McTable | null;
  t: T;
}) {
  if (m.home.id <= 0 || m.away.id <= 0) return null;

  const { code, h, a } = live;
  const score: [number, number] | null = h == null || a == null ? null : [h, a];
  const narrativeState = getMatchContentState(code, live.h, live.a);
  const narrativeTeams = {
    home: m.home.name,
    away: m.away.name,
    competition: m.competition.name,
    locale: m.locale,
  };
  let narrative: string | null = null;
  if (narrativeState === 'upcoming') {
    narrative = buildPreview({
      ...narrativeTeams,
      dateLabel: formatMoroccoKickoff(new Date(m.kickoffIso), m.locale),
      venue: m.venue,
      h2h,
      homeRank: table?.base.find((row) => row.teamId === m.home.id)?.rank,
      awayRank: table?.base.find((row) => row.teamId === m.away.id)?.rank,
    });
  } else if (narrativeState === 'finished' || narrativeState === 'live') {
    const scorers = score
      ? narrativeScorers({
          events,
          homeId: m.home.id,
          awayId: m.away.id,
          score,
          locale: m.locale,
        })
      : [];
    if (narrativeState === 'finished') {
      narrative = score
        ? buildRecap({
            ...narrativeTeams,
            homeScore: score[0],
            awayScore: score[1],
            homePen: code.toUpperCase() === 'PEN' ? live.homePenalties : null,
            awayPen: code.toUpperCase() === 'PEN' ? live.awayPenalties : null,
            scorers,
          })
        : buildMatchAnswer({
            ...narrativeTeams,
            state: 'finished',
            homeScore: live.h,
            awayScore: live.a,
            kickoffLabel: '',
          });
    } else if (!live.awaitingUpdate) {
      narrative = buildLiveNarrative({
        ...narrativeTeams,
        homeScore: live.h,
        awayScore: live.a,
        minute: live.minute,
        scorers,
      });
    }
  } else {
    narrative = matchStatusCopy({ locale: m.locale, state: narrativeState });
  }

  // Scheduled previews already include the head-to-head when matches are available.
  const meetings =
    narrativeState !== 'upcoming' && h2h ? buildH2HNarrative({ ...narrativeTeams, h2h }) : null;
  if (!narrative && !meetings) return null;

  return (
    <Section title={t('overview.matchSummary')}>
      <div className="mc-sumcard mc-narrative">
        {narrative && <p>{narrative}</p>}
        {meetings && <p>{meetings}</p>}
      </div>
    </Section>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────────────────

export interface MatchCentreProps {
  match: McMatch;
  upcoming: McUpcoming[];
  table: McTable | null;
  h2h?: H2HSummary | null;
  headerAlreadyRendered?: boolean;
}

export function MatchCentre({
  match: m,
  upcoming,
  table,
  h2h = null,
  headerAlreadyRendered = false,
}: MatchCentreProps) {
  const t = useTranslations('matchCentre');
  const { liveCtx, live, phase } = useMatchScore(m);
  const { code } = live;
  const tStatus = useTranslations('matchDetail');
  const patches = useLiveFixtures(Boolean(table));
  const started = phase !== 'upcoming';
  const data = useCentreData(String(m.id), m.coverage, started);
  // One id space for both teams, shared by the event list and the pitch.
  const lineups = useMemo(() => keyLineups(data.lineups), [data.lineups]);
  const incidents = useMemo(
    () => buildIncidents(data.events, m.home.id, lineups, m.locale),
    [data.events, lineups, m.home.id, m.locale],
  );
  const statsBy = (id: number): MatchTeamStats | null =>
    data.teamStats.find((s) => s.teamId === id) ?? null;
  const metrics = new Map<MetricKey, Metric>();
  for (const g of METRIC_GROUPS)
    for (const k of g.keys) {
      const r = metric(
        k,
        { home: statsBy(m.home.id), away: statsBy(m.away.id) },
        data.events.length > 0 ? incidents : null,
        m.bcp,
      );
      if (r) metrics.set(k, r);
    }
  const hasFeedStats = [...metrics.keys()].some((k) => k !== 'yellow' && k !== 'reds');
  const lineupFor = (id: number): MatchLineup | null =>
    lineups.find((l) => l.teamId === id) ?? null;
  const homeLineup = lineupFor(m.home.id);
  const awayLineup = lineupFor(m.away.id);
  const lineupState = computeLineupState(lineups);
  const hasLineups = lineupState !== 'none';
  const played =
    phase === 'live' ||
    phase === 'halftime' ||
    phase === 'finished' ||
    (phase === 'interrupted' && (incidents.length > 0 || live.h != null));

  const tabs: TabId[] = played
    ? [
        'overview',
        'events',
        ...(hasFeedStats ? (['stats'] as const) : []),
        ...(hasLineups ? (['lineups'] as const) : []),
        ...(table ? (['table'] as const) : []),
      ]
    : [
        'overview',
        ...(hasLineups ? (['lineups'] as const) : []),
        ...(table ? (['table'] as const) : []),
      ];

  const [active, setActive] = useState<TabId>('overview');
  const rootRef = useRef<HTMLDivElement>(null);
  const tabKey = tabs.join('|');
  const resolve = useCallback(
    (hash: string): TabId | null => {
      const h = (ALIASES[hash] ?? hash) as TabId;
      return tabKey.split('|').includes(h) ? h : null;
    },
    [tabKey],
  );
  useLayoutEffect(() => {
    const sync = () => {
      const id = resolve(window.location.hash.slice(1));
      setActive(id ?? 'overview');
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [resolve]);
  useLayoutEffect(() => {
    rootRef.current?.setAttribute('data-tab', active);
  }, [active]);
  const select = (id: TabId) => {
    setActive(id);
    if (window.location.hash.slice(1) !== id)
      window.history.replaceState(window.history.state, '', `#${id}`);
    const top = rootRef.current?.querySelector('.pl-tabs');
    if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start' });
  };
  // Plain hash links: the hashchange listener above switches the panel.
  const tabLink = (id: TabId, label: string) => ({ href: `#${id}`, label });

  const [filter, setFilter] = useState<IncidentFilter>('all');
  const [scope, setScope] = useState<TableScope>('overall');

  const score: [number, number] | null = live.h != null && live.a != null ? [live.h, live.a] : null;
  const allItems = fullFeed(incidents, m, phase, code, score, t);
  const filtered =
    filter === 'all'
      ? allItems
      : allItems.filter((it) => it.type === 'incident' && incidentFilter(it.inc.kind) === filter);
  // Key moments: goals, reds, missed penalties and VAR overturns; newest first, at most 8.
  const momentIncidents = keyMomentIncidents(incidents);
  const moments: FeedItem[] = momentIncidents.map((inc) => ({ type: 'incident', inc }));
  // "All events" whenever the Events tab holds something the block does not list.
  const hasOtherEvents = incidents.length > momentIncidents.length;
  const recap = buildMatchRecap({
    status: code,
    teams: [m.home, m.away],
    score: [live.h, live.a],
    penalties: [live.homePenalties, live.awayPenalties],
    events: data.events,
    locale: m.locale,
    competitionId: m.competitionId,
  });
  const matchNarrative = (
    <MatchOverviewNarrative m={m} live={live} events={data.events} h2h={h2h} table={table} t={t} />
  );

  // Replace all fixtures in this competition/edition, including other matches in the group.
  const liveById = new Map(table?.live.map((f) => [f.fixtureId, f]));
  const tablePlayed = new Map(table?.base.map((row) => [row.teamId, row.played]));
  for (const patch of patches.values()) {
    if (
      patch.competitionId !== m.competitionId ||
      patch.seasonYear !== m.seasonYear ||
      patch.homeTeamId == null ||
      patch.awayTeamId == null ||
      !tablePlayed.has(patch.homeTeamId) ||
      !tablePlayed.has(patch.awayTeamId) ||
      !isStandingsFixture(m.competitionId, m.seasonYear, patch.round)
    )
      continue;
    const pendingFinal = isPendingFinal(
      patch,
      tablePlayed.get(patch.homeTeamId)!,
      tablePlayed.get(patch.awayTeamId)!,
    );
    if (
      (isLive(patch.statusCode) || pendingFinal) &&
      patch.homeScore != null &&
      patch.awayScore != null
    ) {
      liveById.set(patch.id, {
        fixtureId: patch.id,
        homeTeamId: patch.homeTeamId,
        awayTeamId: patch.awayTeamId,
        homeScore: patch.homeScore,
        awayScore: patch.awayScore,
        pendingFinal,
        round: patch.round,
        statusCode: patch.statusCode,
        standingHomePlayed: patch.standingHomePlayed,
        standingAwayPlayed: patch.standingAwayPlayed,
      });
    } else {
      liveById.delete(patch.id);
    }
  }
  const liveFixtures = [...liveById.values()];
  const tableState = liveFixtures.some((f) => !f.pendingFinal)
    ? t('overview.liveTable')
    : played
      ? t('overview.resultTable')
      : t('overview.preTable');

  const rail = (panel: TabId, extra?: ReactNode) => (
    <div className="mc-rail">
      {active === panel && (
        <Upcoming
          cards={upcoming}
          label={t('upcoming.label')}
          locale={m.locale}
          today={t('upcoming.today')}
          tomorrow={t('upcoming.tomorrow')}
        />
      )}
      {extra}
    </div>
  );
  const frame = (panel: TabId, main: ReactNode, extra?: ReactNode) => (
    <div className="mc-grid">
      <div className="mc-main">{main}</div>
      {rail(panel, extra)}
    </div>
  );
  const hasKeyRows = KEY_METRICS.some((k) => metrics.has(k));
  const keyStats = hasKeyRows ? (
    <Section
      title={t('overview.keyStats')}
      link={tabs.includes('stats') ? tabLink('stats', t('overview.allStats')) : undefined}
    >
      <StatCard m={m} rows={metrics} grouped={false} t={t} />
    </Section>
  ) : null;
  const standingsBlock = (title: string) =>
    table ? (
      <Section title={title}>
        <Standings m={m} table={table} live={liveFixtures} scope="overall" t={t} />
      </Section>
    ) : null;

  const labels: Record<TabId, string> = {
    overview: t('tabs.overview'),
    events: t('tabs.events'),
    stats: t('tabs.stats'),
    lineups: t('tabs.lineups'),
    table: t('tabs.table'),
  };

  return (
    <div
      ref={rootRef}
      className="pl-page pl-match mc-page mc-panels"
      data-tab={active}
      data-lineup-state={lineupState}
      suppressHydrationWarning
    >
      <script dangerouslySetInnerHTML={{ __html: initScript(tabs) }} />
      {!headerAlreadyRendered && (
        <>
          <h1 className="sr">{m.h1}</h1>
          <MatchScoreCard m={m} phase={phase} live={live} incidents={incidents} t={t} />
        </>
      )}
      <nav className="pl-tabs" aria-label={m.competition.name}>
        {tabs.map((id) => (
          <a
            key={id}
            id={`mc-tab-${id}`}
            href={`#${id}`}
            className="pl-tab"
            data-mc-tab={id}
            aria-current={active === id ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              select(id);
            }}
          >
            {labels[id]}
          </a>
        ))}
      </nav>

      <Panel id="overview">
        {played
          ? frame(
              'overview',
              <>
                {recap && <Summary recap={recap} match={m} t={t} />}
                {keyStats}
                <Section
                  title={t('overview.moments')}
                  link={
                    tabs.includes('events') && hasOtherEvents
                      ? tabLink('events', t('overview.allEvents'))
                      : undefined
                  }
                >
                  <Feed
                    items={moments}
                    m={m}
                    t={t}
                    empty={
                      incidents.length === 0 ? t('overview.noEvents') : t('overview.noMoments')
                    }
                  />
                </Section>
                {matchNarrative}
              </>,
              <MatchDetails m={m} t={t} />,
            )
          : frame(
              'overview',
              <>
                {hasLineups && homeLineup && awayLineup && (
                  <Section
                    title={t('overview.confirmed')}
                    link={tabLink('lineups', t('overview.lineups'))}
                  >
                    <div className="mc-lineup-link">
                      {[
                        [m.home, homeLineup],
                        [m.away, awayLineup],
                      ].map(([tm, l]) => (
                        <span key={(tm as McTeam).id}>
                          <Mark
                            src={(tm as McTeam).logo}
                            name={(tm as McTeam).name}
                            code={(tm as McTeam).code}
                            primary={(tm as McTeam).primary}
                            secondary={(tm as McTeam).secondary}
                            status={(tm as McTeam).logoStatus}
                          />
                          {(tm as McTeam).name} <bdi>{(l as MatchLineup).formation ?? ''}</bdi>
                        </span>
                      ))}
                    </div>
                  </Section>
                )}
                {lineupState === 'none' && (
                  <p className="mc-lineups-unavailable" dir="auto">
                    {t('overview.lineupsUnavailable')}
                  </p>
                )}
                {standingsBlock(t('overview.preTable'))}
                {matchNarrative}
              </>,
            )}
      </Panel>

      {tabs.includes('events') && (
        <Panel id="events">
          {frame(
            'events',
            <>
              <Choices
                items={[
                  ['all', t('events.all')],
                  ['goals', t('events.goals')],
                  ['cards', t('events.cards')],
                  ['sub', t('events.sub')],
                ]}
                value={filter}
                onChange={setFilter}
                label={t('events.label')}
              />
              <Feed
                items={filtered}
                m={m}
                t={t}
                empty={
                  liveCtx?.scoreRevision !== liveCtx?.eventsRevision
                    ? tStatus('awaitingUpdate')
                    : t('events.neutral')
                }
              />
            </>,
            keyStats,
          )}
        </Panel>
      )}

      {tabs.includes('stats') && (
        <Panel id="stats">
          {frame(
            'stats',
            <>
              <Choices
                items={[['match', t('stats.match')]]}
                value="match"
                onChange={() => {}}
                label={t('stats.label')}
              />
              <StatCard m={m} rows={metrics} grouped t={t} />
            </>,
          )}
        </Panel>
      )}

      {tabs.includes('lineups') && homeLineup && awayLineup && (
        <Panel id="lineups">
          <section className="mc-lineups" data-lineup-state={lineupState}>
            <div className="mc-tactics">
              <div className="mc-linebody">
                <Lineups
                  m={m}
                  phase={phase}
                  lineups={[homeLineup, awayLineup]}
                  incidents={incidents}
                  state={lineupState}
                />
              </div>
              {rail('lineups')}
            </div>
          </section>
        </Panel>
      )}

      {tabs.includes('table') && table && (
        <Panel id="table">
          {frame(
            'table',
            <section>
              <div className="mc-table-controls">
                <div className="pl-controls" role="group" aria-label={t('table.scope')}>
                  {(['overall', 'home', 'away'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={scope === s}
                      onClick={() => setScope(s)}
                    >
                      {t(`table.${s}`)}
                    </button>
                  ))}
                </div>
                <small className="mc-table-state">{tableState}</small>
              </div>
              <Standings m={m} table={table} live={liveFixtures} scope={scope} t={t} />
            </section>,
          )}
        </Panel>
      )}
    </div>
  );
}
