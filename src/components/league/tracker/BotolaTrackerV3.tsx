'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { IntentLink } from '@/components/shared/IntentLink';
import { TeamMark } from '@/components/shared/TeamMark';
import type { TrackerEdition, TrackerTeam } from '@/lib/competitions/standings-tracker';
import {
  BOTOLA_CHART_SERIES,
  TRACKER_CLUB_LIMIT,
  resolveTrackerComparison,
  setTrackerComparisonParams,
  trackerComparisonHref,
  trackerComparisonQuery,
  trackerMetricAxis,
  trackerSnapshot,
  trackerSnapshotDelta,
  type TrackerComparison,
  type TrackerMetric,
} from './botola-tracker-comparison';
import { matchweekLabelIndexes, positionSegments } from './position-history-model';
import { TrackerShare } from './TrackerShare';
import './botola-tracker-v3.css';

export interface BotolaTrackerV3Config {
  locale: 'ar' | 'fr';
  seasonStart: number;
  season: string;
  initial: TrackerComparison;
  sourceHref: string;
  roundHrefs: Record<number, string>;
}

type ChartClub = {
  team: TrackerTeam;
  series: (typeof BOTOLA_CHART_SERIES)[number];
};

const METRICS: readonly TrackerMetric[] = ['rank', 'points'];

function TrackerChart({
  edition,
  clubs,
  round,
  metric,
}: {
  edition: TrackerEdition;
  clubs: readonly ChartClub[];
  round: number;
  metric: TrackerMetric;
}) {
  const t = useTranslations('standingsTracker');
  const { number } = useFormatter();
  const titleId = useId();
  const plot = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(650);

  useEffect(() => {
    if (!plot.current) return;
    const observer = new ResizeObserver(([measurement]) => {
      const measured = Math.round(measurement.contentRect.width);
      if (measured > 0) setWidth(measured);
    });
    observer.observe(plot.current);
    return () => observer.disconnect();
  }, []);

  const weeks = Array.from({ length: round }, (_, index) => index + 1);
  const allValues = clubs.map(({ team }) =>
    weeks.map((week) => trackerSnapshot(edition, team.id, week)?.[metric] ?? null),
  );
  const { min, max, ticks } = trackerMetricAxis(
    metric,
    edition.teams.length,
    allValues.flatMap((values) => values.filter((value): value is number => value != null)),
  );
  const height = Math.max(272, 55 + ticks.length * 16);
  const left = 35;
  const right = Math.max(left + 1, width - 16);
  const top = 13;
  const bottom = height - 34;
  const x = (week: number) => {
    if (round === 1) return (left + right) / 2;
    const fraction = (week - 1) / (round - 1);
    return left + fraction * (right - left);
  };
  const y = (value: number) =>
    top + ((metric === 'rank' ? value - min : max - value) * (bottom - top)) / (max - min);
  const labelIndexes = matchweekLabelIndexes(round, (right - left) * 0.7);
  const focusX = x(round);
  for (const index of labelIndexes) {
    if (index < round - 1 && focusX - x(index + 1) < 20) labelIndexes.delete(index);
  }

  return (
    <svg
      ref={plot}
      className="tracker-v3-plot"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-labelledby={titleId}
      direction="ltr"
    >
      <title id={titleId}>
        {t('v3.plotLabel', {
          metric: t(`v3.${metric}`),
          clubs: clubs.map(({ team }) => team.name).join(', '),
          round,
        })}
      </title>
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} className="tracker-v3-rule" />
          <text x={left - 7} y={y(tick)} textAnchor="end" dominantBaseline="middle">
            {number(tick)}
          </text>
        </g>
      ))}
      <line x1={focusX} x2={focusX} y1={top} y2={bottom + 4} className="tracker-v3-round-guide" />
      {clubs.map(({ team, series }, index) => (
        <g key={team.id} data-series={index} className="tracker-v3-series">
          {positionSegments(
            allValues[index].map((value, week) => (value == null ? null : [x(week + 1), y(value)])),
          ).map((segment, pathIndex) => (
            <polyline
              key={pathIndex}
              points={segment.map(([px, py]) => `${px},${py}`).join(' ')}
              strokeDasharray={series.dash || undefined}
            />
          ))}
          {allValues[index].map((value, week) => {
            if (value == null) return null;
            const px = x(week + 1);
            const py = y(value);
            const radius = week === round - 1 ? 4 : 2.5;
            if (series.marker === 'square')
              return (
                <rect
                  key={week}
                  x={px - radius}
                  y={py - radius}
                  width={radius * 2}
                  height={radius * 2}
                />
              );
            if (series.marker === 'diamond')
              return (
                <path
                  key={week}
                  d={`M${px},${py - radius} L${px + radius},${py} L${px},${py + radius} L${px - radius},${py} Z`}
                />
              );
            return <circle key={week} cx={px} cy={py} r={radius} />;
          })}
        </g>
      ))}
      {weeks.map((week, index) =>
        labelIndexes.has(index) || week === round ? (
          <text
            key={week}
            x={x(week)}
            y={bottom + 23}
            textAnchor="middle"
            data-current={week === round || undefined}
          >
            {number(week)}
          </text>
        ) : null,
      )}
    </svg>
  );
}

export function BotolaTrackerV3({
  edition,
  config,
}: {
  edition: TrackerEdition;
  config: BotolaTrackerV3Config;
}) {
  const t = useTranslations('standingsTracker');
  const { number, dateTime } = useFormatter();
  const id = useId();
  const clubPicker = useRef<HTMLDivElement>(null);
  const [comparison, setComparison] = useState(config.initial);
  const { clubIds, metric, round } = comparison;
  const maxRound = edition.weeks.at(-1)!.number;
  const week = edition.weeks.find(({ number }) => number === round);
  const teams = new Map(edition.teams.map((team) => [team.id, team]));
  const clubs = clubIds.map((teamId, index) => ({
    team: teams.get(teamId)!,
    series: BOTOLA_CHART_SERIES[index],
  }));
  const unselected = edition.teams.filter(({ id: teamId }) => !clubIds.includes(teamId));
  const rtl = config.locale === 'ar';
  const PrevIcon = rtl ? ChevronRight : ChevronLeft;
  const NextIcon = rtl ? ChevronLeft : ChevronRight;

  useEffect(() => {
    const restore = () =>
      setComparison(
        resolveTrackerComparison(
          edition,
          trackerComparisonQuery(new URLSearchParams(window.location.search)),
        ),
      );
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [edition]);

  function change(next: TrackerComparison) {
    const url = new URL(window.location.href);
    setTrackerComparisonParams(url.searchParams, next, config.seasonStart);
    window.history.pushState(null, '', url.pathname + url.search + url.hash);
    setComparison(next);
  }

  function addClub(teamId: number) {
    if (!teams.has(teamId) || clubIds.includes(teamId) || clubIds.length >= TRACKER_CLUB_LIMIT) {
      return;
    }
    change({ ...comparison, clubIds: [...clubIds, teamId] });
    if (clubIds.length === TRACKER_CLUB_LIMIT - 1) {
      requestAnimationFrame(() =>
        clubPicker.current?.querySelector<HTMLButtonElement>(`[data-club="${teamId}"]`)?.focus(),
      );
    }
  }

  function removeClub(teamId: number) {
    if (clubIds.length <= 1) return;
    change({
      ...comparison,
      clubIds: clubIds.filter((candidate) => candidate !== teamId),
    });
    requestAnimationFrame(() => clubPicker.current?.querySelector('select')?.focus());
  }

  function selectRound(next: number) {
    if (next >= 1 && next <= maxRound && next !== round) change({ ...comparison, round: next });
  }

  const roundLabel = t('matchweek', { number: number(round) });
  const cutoff = week
    ? t('snapshotDate', {
        date: dateTime(new Date(week.cutoff), {
          dateStyle: 'medium',
          timeZone: 'UTC',
        }),
      })
    : t('v3.unavailable');
  const roundHref = config.roundHrefs[round];

  return (
    <div className="tracker-v3" data-botola-tracker-v3="">
      <header className="tracker-v3-intro">
        <h2>{t('v3.heading')}</h2>
        <p>{t('v3.intro')}</p>
      </header>

      <div className="tracker-v3-clubs" ref={clubPicker} aria-labelledby={`${id}-clubs`}>
        <div className="tracker-v3-club-label" id={`${id}-clubs`}>
          {t('chooseChartClubs')}{' '}
          <bdi>
            {number(clubs.length)} / {number(TRACKER_CLUB_LIMIT)}
          </bdi>
        </div>
        <ul>
          {clubs.map(({ team }, index) => (
            <li key={team.id} data-series={index}>
              <span className="tracker-v3-swatch" aria-hidden="true" />
              <TeamMark
                className="tracker-v3-club-mark"
                size={20}
                src={team.logo}
                name={team.name}
                teamId={team.id}
              />
              <bdi>{team.name}</bdi>
              {clubs.length > 1 && (
                <button
                  type="button"
                  data-club={team.id}
                  aria-label={t('removeComparison', { club: team.name })}
                  onClick={() => removeClub(team.id)}
                >
                  <X aria-hidden="true" size={15} />
                </button>
              )}
            </li>
          ))}
        </ul>
        {clubs.length < TRACKER_CLUB_LIMIT && unselected.length > 0 && (
          <select
            aria-label={t('addClub')}
            value=""
            onChange={(event) => addClub(Number(event.target.value))}
          >
            <option value="" disabled>
              {t('addClub')}
            </option>
            {unselected.map((team) => (
              <option value={team.id} key={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <section className="tracker-v3-card" aria-labelledby={`${id}-chart`}>
        <div className="tracker-v3-toolbar">
          <div className="tracker-v3-toggle" role="group" aria-label={t('v3.metric')}>
            {METRICS.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={metric === item}
                onClick={() => item !== metric && change({ ...comparison, metric: item })}
              >
                {t(`v3.${item}`)}
              </button>
            ))}
          </div>
          <div className="tracker-v3-rounds">
            <button
              type="button"
              aria-label={t('v3.previousRound')}
              disabled={round <= 1}
              onClick={() => selectRound(round - 1)}
            >
              <PrevIcon size={16} aria-hidden="true" />
            </button>
            <select
              aria-label={t('matchweekAxis')}
              value={round}
              onChange={(event) => selectRound(Number(event.target.value))}
            >
              {Array.from({ length: maxRound }, (_, index) => index + 1).map((item) => (
                <option value={item} key={item}>
                  {t('matchweek', { number: number(item) })}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label={t('v3.nextRound')}
              disabled={round >= maxRound}
              onClick={() => selectRound(round + 1)}
            >
              <NextIcon size={16} aria-hidden="true" />
            </button>
          </div>
          {week && (
            <TrackerShare
              snapshot={{
                locale: config.locale,
                season: config.season,
                seasonStart: config.seasonStart,
                metric,
                selectedRound: round,
                maxRound,
                rankCount: edition.teams.length,
                cutoff: week.cutoff,
                sourceHref: config.sourceHref,
                comparisonHref: trackerComparisonHref(
                  config.sourceHref,
                  comparison,
                  config.seasonStart,
                ),
                clubs: clubs.map(({ team, series }) => ({
                  id: team.id,
                  name: team.name,
                  color: series.color,
                  dash: series.dash,
                  snapshots: edition.weeks.map((snapshot) => {
                    const row = snapshot.rows.find(({ teamId }) => teamId === team.id);
                    return {
                      round: snapshot.number,
                      rank: row?.rank ?? null,
                      points: row?.points ?? null,
                      played: row?.played ?? null,
                    };
                  }),
                })),
              }}
            />
          )}
        </div>
        <div className="tracker-v3-chart-text">
          <h3 id={`${id}-chart`}>
            {t(metric === 'rank' ? 'positionHistory' : 'v3.pointsHistory')}
          </h3>
          <p>
            {metric === 'rank'
              ? t('v3.rankMeaning', { count: edition.teams.length })
              : t('v3.pointsMeaning')}
          </p>
          <p className="tracker-v3-cutoff" aria-live="polite">
            {roundLabel} <span aria-hidden="true">·</span> {cutoff}
          </p>
        </div>
        <TrackerChart edition={edition} clubs={clubs} metric={metric} round={round} />
        <p className="tracker-v3-axis">{t('matchweekAxis')}</p>
        <p className="tracker-v3-gap">{t('v3.gap')}</p>
      </section>

      <details className="tracker-v3-data">
        <summary>
          <span>{t('v3.viewData')}</span>
          <span className="tracker-v3-summary-meta">
            <bdi>{roundLabel}</bdi> <Plus size={16} aria-hidden="true" />
          </span>
        </summary>
        <table className="tracker-v3-table">
          <caption className="sr-only">{t('snapshotTableTitle', { number: round })}</caption>
          <thead>
            <tr>
              <th scope="col">{t('club')}</th>
              <th scope="col">{t('v3.rank')}</th>
              <th scope="col" aria-label={t('playedFull')}>
                {t('played')}
              </th>
              <th scope="col" aria-label={t('v3.points')}>
                {t('points')}
              </th>
              <th scope="col" aria-label={t('v3.metricDelta', { metric: t(`v3.${metric}`) })}>
                {t('move')}
              </th>
            </tr>
          </thead>
          <tbody>
            {clubs.map(({ team }) => {
              const row = trackerSnapshot(edition, team.id, round);
              const delta = trackerSnapshotDelta(edition, team.id, round, metric);
              return (
                <tr key={team.id}>
                  <th scope="row">
                    <bdi>{team.name}</bdi>
                  </th>
                  <td>{row ? number(row.rank) : '—'}</td>
                  <td>{row ? number(row.played) : '—'}</td>
                  <td>{row ? number(row.points) : '—'}</td>
                  <td>
                    <bdi>{delta == null ? '—' : number(delta, { signDisplay: 'exceptZero' })}</bdi>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </details>
      {roundHref && (
        <IntentLink className="tracker-v3-results" href={roundHref}>
          {t('v3.roundResults', { number: round })} <NextIcon size={16} aria-hidden="true" />
        </IntentLink>
      )}
    </div>
  );
}
