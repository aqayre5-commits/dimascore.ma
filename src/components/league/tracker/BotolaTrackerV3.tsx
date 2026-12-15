'use client';

import { useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { IntentLink } from '@/components/shared/IntentLink';
import type { Locale } from '@/lib/i18n/config';
import type { TrackerEdition } from '@/lib/competitions/standings-tracker';
import {
  TRACKER_CLUB_LIMIT,
  resolveTrackerComparison,
  setTrackerComparisonParams,
  trackerComparisonHref,
  trackerComparisonPreset,
  trackerComparisonQuery,
  trackerPresetClubIds,
  trackerSnapshotDelta,
  type TrackerComparison,
} from './botola-tracker-comparison';
import { POSITION_HISTORY_STYLES, type BotolaComparisonPreset } from './position-history-model';
import { PositionHistory } from './PositionHistory';
import { TrackerShare } from './TrackerShare';
import { trackerShareDescription, type TrackerShareSnapshot } from './tracker-share-export';
import './botola-tracker-v3.css';

export interface BotolaTrackerV3Config {
  locale: Locale;
  seasonStart: number;
  season: string;
  initial: TrackerComparison;
  sourceHref: string;
  roundHrefs: Record<number, string>;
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
  const [comparison, setComparison] = useState(config.initial);
  const [preset, setPreset] = useState(() =>
    trackerComparisonPreset(edition, config.initial.clubIds),
  );
  const [customIds, setCustomIds] = useState<number[] | null>(() =>
    preset === 'custom' ? config.initial.clubIds : null,
  );
  const { clubIds, round, range } = comparison;
  const lastRound = edition.weeks.at(-1)?.number ?? 1;
  const observed = new Map(edition.weeks.map((week) => [week.number, week]));
  const week = observed.get(round);
  const previousRound = edition.weeks.findLast(({ number }) => number < round)?.number;
  const nextRound = edition.weeks.find(({ number }) => number > round)?.number;
  const weeks = Array.from({ length: lastRound }, (_, index) => ({
    number: index + 1,
    ranks: Object.fromEntries(
      (observed.get(index + 1)?.rows ?? []).map(({ teamId, rank }) => [teamId, rank]),
    ),
  }));
  const teams = new Map(edition.teams.map((team) => [team.id, team]));
  const clubs = clubIds.map((teamId, index) => {
    const team = teams.get(teamId)!;
    return {
      team,
      id: teamId,
      style: POSITION_HISTORY_STYLES[index],
      snapshots: edition.weeks.map((snapshot) => {
        const row = snapshot.rows.find((item) => item.teamId === teamId);
        return {
          round: snapshot.number,
          rank: row?.rank ?? null,
          points: row?.points ?? null,
          played: row?.played ?? null,
        };
      }),
    };
  });
  const [focus, ...otherClubs] = clubs;
  const rtl = config.locale === 'ar';
  const PrevIcon = rtl ? ChevronRight : ChevronLeft;
  const NextIcon = rtl ? ChevronLeft : ChevronRight;

  useEffect(() => {
    const restore = () => {
      const next = resolveTrackerComparison(
        edition,
        trackerComparisonQuery(new URLSearchParams(window.location.search)),
      );
      const nextPreset = trackerComparisonPreset(edition, next.clubIds);
      if (nextPreset === 'custom') setCustomIds(next.clubIds);
      setPreset(nextPreset);
      setComparison(next);
    };
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [edition]);

  function change(next: TrackerComparison) {
    const url = new URL(window.location.href);
    setTrackerComparisonParams(url.searchParams, next, config.seasonStart);
    window.history.pushState(null, '', url.pathname + url.search + url.hash);
    setComparison(next);
  }

  function choosePreset(next: BotolaComparisonPreset) {
    const ids = next === 'custom' ? (customIds ?? clubIds) : trackerPresetClubIds(edition, next);
    setPreset(next);
    if (next === 'custom') setCustomIds(ids);
    if (ids.length !== clubIds.length || ids.some((id, index) => id !== clubIds[index])) {
      change({ ...comparison, clubIds: ids });
    }
  }

  function changeCustomClubs(ids: number[]) {
    setPreset('custom');
    setCustomIds(ids);
    change({ ...comparison, clubIds: ids });
  }

  function replaceClub(currentId: number, nextId: number) {
    if (!teams.has(nextId) || clubIds.includes(nextId)) return;
    changeCustomClubs(clubIds.map((id) => (id === currentId ? nextId : id)));
  }

  function addClub(teamId: number) {
    if (!teams.has(teamId) || clubIds.includes(teamId) || clubIds.length >= TRACKER_CLUB_LIMIT) {
      return;
    }
    changeCustomClubs([...clubIds, teamId]);
  }

  function selectRound(next: number | undefined) {
    if (next != null && observed.has(next) && next !== round)
      change({ ...comparison, round: next });
  }

  if (!focus) return null;

  const roundLabel = t('matchweek', { number: number(round) });
  const cutoff = week
    ? t('snapshotDate', {
        date: dateTime(new Date(week.cutoff), { dateStyle: 'medium', timeZone: 'UTC' }),
      })
    : t('v3.unavailable');
  const roundHref = config.roundHrefs[round];
  const shareSnapshot: Omit<TrackerShareSnapshot, 'theme'> | undefined = week
    ? {
        locale: config.locale,
        season: config.season,
        seasonStart: config.seasonStart,
        metric: 'rank',
        selectedRound: round,
        maxRound: lastRound,
        rankCount: edition.teams.length,
        cutoff: week.cutoff,
        rtlTimeline: rtl,
        sourceHref: config.sourceHref,
        comparisonHref: trackerComparisonHref(config.sourceHref, comparison, config.seasonStart),
        clubs: clubs.map(({ team, snapshots }) => ({ id: team.id, name: team.name, snapshots })),
      }
    : undefined;
  const roundControls = (
    <div className="tracker-v3-rounds">
      <button
        type="button"
        aria-label={t('v3.previousRound')}
        disabled={previousRound == null}
        onClick={() => selectRound(previousRound)}
      >
        <PrevIcon size={16} aria-hidden="true" />
      </button>
      <select
        aria-label={t('matchweekAxis')}
        value={round}
        onChange={(event) => selectRound(Number(event.target.value))}
      >
        {!week && (
          <option value={round} disabled>
            {roundLabel}
          </option>
        )}
        {edition.weeks.map(({ number: item }) => (
          <option value={item} key={item}>
            {t('matchweek', { number: number(item) })}
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label={t('v3.nextRound')}
        disabled={nextRound == null}
        onClick={() => selectRound(nextRound)}
      >
        <NextIcon size={16} aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <div className="tracker-v3" data-botola-tracker-v3="">
      <PositionHistory
        teams={edition.teams.map(({ id, name, logo }) => ({ id, name, logoUrl: logo }))}
        weeks={weeks}
        selectedWeek={round - 1}
        mode="all"
        chartSeason={config.season}
        chartHeading={t('v3.heading')}
        focus={focus}
        comparisons={otherClubs}
        botolaComparison={{ preset, onPresetChange: choosePreset, onReplaceClub: replaceClub }}
        onAddComparison={addClub}
        rangeSelection={{
          value: range,
          onChange: (value) => change({ ...comparison, range: value }),
        }}
        roundControls={roundControls}
        describeChart={
          shareSnapshot
            ? (firstRound) => trackerShareDescription({ ...shareSnapshot, firstRound })
            : undefined
        }
        renderShare={(firstRound) =>
          shareSnapshot ? <TrackerShare snapshot={{ ...shareSnapshot, firstRound }} /> : null
        }
      />

      <div className="tracker-v3-cutoff">
        <p aria-live="polite">
          {roundLabel} <span aria-hidden="true">·</span> {cutoff}
        </p>
      </div>

      <details className="tracker-v3-data">
        <summary>
          <span>{t('v3.viewData')}</span>
          <span className="tracker-v3-summary-meta">
            <bdi>{roundLabel}</bdi> <Plus size={16} aria-hidden="true" />
          </span>
        </summary>
        <div className="tracker-v3-data-note">
          <p>{t('v3.rankMeaning', { count: edition.teams.length })}</p>
          <p>{t('v3.gap')}</p>
        </div>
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
            {clubs.map(({ team, snapshots }) => {
              const row = snapshots.find((snapshot) => snapshot.round === round);
              const delta = trackerSnapshotDelta(edition, team.id, round);
              return (
                <tr key={team.id}>
                  <th scope="row">
                    <bdi>{team.name}</bdi>
                  </th>
                  <td>{row?.rank != null ? number(row.rank) : '—'}</td>
                  <td>{row?.played != null ? number(row.played) : '—'}</td>
                  <td>{row?.points != null ? number(row.points) : '—'}</td>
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
