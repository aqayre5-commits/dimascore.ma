'use client';

import { useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { IntentLink } from '@/components/shared/IntentLink';
import type { TrackerEdition } from '@/lib/competitions/standings-tracker';
import {
  TRACKER_CLUB_LIMIT,
  resolveTrackerComparison,
  setTrackerComparisonParams,
  trackerComparisonHref,
  trackerComparisonQuery,
  trackerSnapshot,
  trackerSnapshotDelta,
  type TrackerComparison,
} from './botola-tracker-comparison';
import { POSITION_HISTORY_STYLES } from './position-history-model';
import { PositionHistory } from './PositionHistory';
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

// The published files use the light chart colors on a white artboard.
const SHARE_SERIES = [
  { color: '#3853c8', dash: '' },
  { color: '#b86100', dash: '11 5' },
  { color: '#873ba2', dash: '3 5' },
  { color: '#007354', dash: '9 4 1 4' },
] as const;

export function BotolaTrackerV3({
  edition,
  config,
}: {
  edition: TrackerEdition;
  config: BotolaTrackerV3Config;
}) {
  const t = useTranslations('standingsTracker');
  const { number, dateTime } = useFormatter();
  const [comparison, setComparison] = useState(config.initial);
  const { clubIds, round, range } = comparison;
  const lastRound = edition.weeks.at(-1)?.number ?? 1;
  const observed = new Map(edition.weeks.map((week) => [week.number, week]));
  const week = observed.get(round);
  const weeks = Array.from({ length: lastRound }, (_, index) => ({
    number: index + 1,
    ranks: Object.fromEntries(
      (observed.get(index + 1)?.rows ?? []).map(({ teamId, rank }) => [teamId, rank]),
    ),
  }));
  const teams = new Map(edition.teams.map((team) => [team.id, team]));
  const clubs = clubIds.map((teamId, index) => ({
    team: teams.get(teamId)!,
    id: teamId,
    style: POSITION_HISTORY_STYLES[index],
  }));
  const [focus, ...otherClubs] = clubs;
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

  function chooseClub(teamId: number) {
    if (!teams.has(teamId) || teamId === clubIds[0]) return;
    const existingIndex = clubIds.indexOf(teamId);
    const next = [...clubIds];
    if (existingIndex !== -1) next[existingIndex] = clubIds[0];
    next[0] = teamId;
    change({ ...comparison, clubIds: next });
  }

  function addClub(teamId: number) {
    if (!teams.has(teamId) || clubIds.includes(teamId) || clubIds.length >= TRACKER_CLUB_LIMIT) {
      return;
    }
    change({ ...comparison, clubIds: [...clubIds, teamId] });
  }

  function removeClub(teamId: number) {
    if (clubIds.length <= 1) return;
    change({ ...comparison, clubIds: clubIds.filter((candidate) => candidate !== teamId) });
  }

  function selectRound(next: number) {
    if (next >= 1 && next <= lastRound && next !== round) change({ ...comparison, round: next });
  }

  if (!focus) return null;

  const roundLabel = t('matchweek', { number: number(round) });
  const cutoff = week
    ? t('snapshotDate', {
        date: dateTime(new Date(week.cutoff), { dateStyle: 'medium', timeZone: 'UTC' }),
      })
    : t('v3.unavailable');
  const roundHref = config.roundHrefs[round];
  const roundControls = (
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
        {weeks.map(({ number: item }) => (
          <option value={item} key={item}>
            {t('matchweek', { number: number(item) })}
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label={t('v3.nextRound')}
        disabled={round >= lastRound}
        onClick={() => selectRound(round + 1)}
      >
        <NextIcon size={16} aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <div className="tracker-v3" data-botola-tracker-v3="">
      <header className="tracker-v3-intro">
        <h2>{t('v3.heading')}</h2>
        <p>{t('v3.intro')}</p>
      </header>

      <PositionHistory
        teams={edition.teams.map(({ id, name, logo }) => ({ id, name, logoUrl: logo }))}
        weeks={weeks}
        selectedWeek={round - 1}
        mode="all"
        chartSeason={config.season}
        focus={focus}
        comparisons={otherClubs}
        onChooseClub={chooseClub}
        onAddComparison={addClub}
        onRemoveComparison={removeClub}
        rangeSelection={{
          value: range,
          onChange: (value) => change({ ...comparison, range: value }),
        }}
        roundControls={roundControls}
        renderShare={(firstRound) =>
          week ? (
            <TrackerShare
              snapshot={{
                locale: config.locale,
                season: config.season,
                seasonStart: config.seasonStart,
                metric: 'rank',
                firstRound,
                selectedRound: round,
                maxRound: lastRound,
                rankCount: edition.teams.length,
                cutoff: week.cutoff,
                rtlTimeline: rtl,
                smoothRank: true,
                sourceHref: config.sourceHref,
                comparisonHref: trackerComparisonHref(
                  config.sourceHref,
                  comparison,
                  config.seasonStart,
                ),
                clubs: clubs.map(({ team }, index) => ({
                  id: team.id,
                  name: team.name,
                  ...SHARE_SERIES[index],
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
          ) : null
        }
      />

      <div className="tracker-v3-cutoff">
        <p aria-live="polite">
          {roundLabel} <span aria-hidden="true">·</span> {cutoff}
        </p>
        <p>{t('v3.rankMeaning', { count: edition.teams.length })}</p>
        <p>{t('v3.gap')}</p>
      </div>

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
              <th scope="col" aria-label={t('v3.metricDelta', { metric: t('v3.rank') })}>
                {t('move')}
              </th>
            </tr>
          </thead>
          <tbody>
            {clubs.map(({ team }) => {
              const row = trackerSnapshot(edition, team.id, round);
              const delta = trackerSnapshotDelta(edition, team.id, round);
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
