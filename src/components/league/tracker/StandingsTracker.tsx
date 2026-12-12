'use client';

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { IntentLink } from '@/components/shared/IntentLink';
import { TeamMark } from '@/components/shared/TeamMark';
import type { TrackerEdition, TrackerTeam } from '@/lib/competitions/standings-tracker';
import { PositionHistory } from './PositionHistory';
import { BotolaTrackerV3, type BotolaTrackerV3Config } from './BotolaTrackerV3';
import { trackerPresetClubIds } from './botola-tracker-comparison';
import {
  POSITION_HISTORY_STYLES,
  type BotolaComparisonPreset,
  type PositionHistoryClub,
} from './position-history-model';
import './standings-tracker.css';

interface TrackerProps {
  edition: TrackerEdition | null;
  tableHref: string;
  regularPhaseOnly?: boolean;
  chartSeason?: string;
  botolaV3?: BotolaTrackerV3Config;
}

type View = 'top' | 'bottom';
const VIEWS: View[] = ['top', 'bottom'];
const RESULT_PREVIEW = 4;

function ClubMark({ team }: { team: TrackerTeam }) {
  return <TeamMark className="mark" src={team.logo} name={team.name} teamId={team.id} />;
}

export function StandingsTracker({
  edition,
  tableHref,
  regularPhaseOnly,
  chartSeason,
  botolaV3,
}: TrackerProps) {
  const t = useTranslations('standingsTracker');
  const titleId = useId();

  return (
    <section
      className="ds-standings-tracker"
      data-botola-tracker={chartSeason ? true : undefined}
      aria-labelledby={titleId}
    >
      <h2 id={titleId} className="sr-only">
        {t('title')}
      </h2>
      {edition?.weeks.length ? (
        <>
          {regularPhaseOnly && <p className="tracker-phase-note">{t('regularPhaseOnly')}</p>}
          {botolaV3 ? (
            <BotolaTrackerV3
              key={`${botolaV3.seasonStart}:${botolaV3.initial.round}:${botolaV3.initial.range}:${botolaV3.initial.clubIds.join(',')}`}
              edition={edition}
              config={botolaV3}
            />
          ) : (
            <TrackerEditionView key={chartSeason} edition={edition} chartSeason={chartSeason} />
          )}
        </>
      ) : (
        <div className="tracker-empty">
          <p>{t('empty')}</p>
          <IntentLink href={tableHref}>{t('officialTable')}</IntentLink>
        </div>
      )}
    </section>
  );
}

function TrackerEditionView({
  edition,
  chartSeason,
}: {
  edition: TrackerEdition;
  chartSeason?: string;
}) {
  const t = useTranslations('standingsTracker');
  const match = useTranslations('matchDetail');
  const { number, dateTime } = useFormatter();
  const id = useId();
  const chart = useRef<HTMLDivElement>(null);
  const viewTabs = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>('top');
  const [selectedClub, setSelectedClub] = useState<PositionHistoryClub | null>(null);
  const [legacyComparisons, setComparisons] = useState<PositionHistoryClub[]>([]);
  const [botolaSelection, setBotolaSelection] = useState<{
    preset: BotolaComparisonPreset;
    customIds: number[];
  }>({ preset: 'top', customIds: [] });
  const [allResults, setAllResults] = useState(false);
  const { teams, weeks } = edition;
  const weekIndex = weeks.length - 1;
  const week = weeks[weekIndex];
  const clubsById = new Map(teams.map((club) => [club.id, club]));
  const positionOffset = view === 'bottom' ? Math.max(0, week.rows.length - 7) : 0;
  const rows = chartSeason ? week.rows : week.rows.slice(positionOffset, positionOffset + 7);
  const firstRelegation = rows.find(({ zone }) => zone === 'relegation');
  const legacyDefault = view === 'top' ? rows.at(-1)?.teamId : firstRelegation?.teamId;
  const defaultClub = legacyDefault ?? rows[0]?.teamId ?? teams[0]?.id;
  const { preset, customIds } = botolaSelection;
  const rankedIds = chartSeason
    ? trackerPresetClubIds(edition, preset === 'bottom' ? 'bottom' : 'top')
    : [];
  const validCustom =
    customIds.length === rankedIds.length && customIds.every((teamId) => clubsById.has(teamId));
  const botolaIds = preset === 'custom' && validCustom ? customIds : rankedIds;
  const [botolaFocus, ...botolaComparisons] = botolaIds.map((id, index) => ({
    id,
    style: POSITION_HISTORY_STYLES[index],
  }));
  const legacyFocus =
    selectedClub ??
    (defaultClub == null ? null : { id: defaultClub, style: POSITION_HISTORY_STYLES[0] });
  const focus = chartSeason ? botolaFocus : legacyFocus;
  const comparisons = chartSeason ? botolaComparisons : legacyComparisons;
  const group = new Set(rows.map(({ teamId }) => teamId));
  const results = week.results
    .filter(
      ({ homeTeamId, awayTeamId }) => chartSeason || group.has(homeTeamId) || group.has(awayTeamId),
    )
    .sort((a, b) => b.kickoffAt.localeCompare(a.kickoffAt));
  const visibleResults = allResults ? results : results.slice(0, RESULT_PREVIEW);

  function chooseView(next: View) {
    if (next === view) return;
    setView(next);
    setComparisons([]);
    setSelectedClub(null);
    setAllResults(false);
  }

  function onViewKey(event: KeyboardEvent<HTMLButtonElement>) {
    const next =
      event.key === 'Home'
        ? 'top'
        : event.key === 'End'
          ? 'bottom'
          : event.key === 'ArrowLeft' || event.key === 'ArrowRight'
            ? view === 'top'
              ? 'bottom'
              : 'top'
            : null;
    if (!next) return;
    event.preventDefault();
    chooseView(next);
    viewTabs.current?.querySelector<HTMLButtonElement>(`[data-tracker-view="${next}"]`)?.focus();
  }

  function chooseClub(teamId: number) {
    if (focus && teamId !== focus.id) {
      const comparison = comparisons.find((club) => club.id === teamId);
      if (comparison) {
        setComparisons((items) => items.map((club) => (club.id === teamId ? focus : club)));
      }
      setSelectedClub(comparison ?? { id: teamId, style: focus.style });
    }
  }

  function showClubFromTable(teamId: number) {
    if (chartSeason && focus) {
      replaceBotolaClub(focus.id, teamId);
    } else {
      chooseClub(teamId);
    }
    if (chartSeason || window.matchMedia('(max-width: 767px)').matches) {
      chart.current?.focus({ preventScroll: true });
      chart.current?.scrollIntoView({ block: 'start' });
    }
  }

  function chooseBotolaPreset(next: BotolaComparisonPreset) {
    setBotolaSelection({
      preset: next,
      customIds: next === 'custom' && !validCustom ? botolaIds : customIds,
    });
  }

  function replaceBotolaClub(currentId: number, nextId: number) {
    if (!clubsById.has(nextId) || botolaIds.includes(nextId)) return;
    setBotolaSelection({
      preset: 'custom',
      customIds: botolaIds.map((id) => (id === currentId ? nextId : id)),
    });
  }

  function addComparison(teamId: number) {
    if (!focus || teamId === focus.id || comparisons.some((club) => club.id === teamId)) return;
    const style = POSITION_HISTORY_STYLES.find(
      (style) => style !== focus.style && comparisons.every((club) => club.style !== style),
    );
    if (!style) return;
    setSelectedClub(focus);
    setComparisons([...comparisons, { id: teamId, style }]);
  }

  const panelId = `${id}-table`;
  const resultsId = `${id}-results`;

  const standings = (
    <table
      className="tracker-standings"
      aria-labelledby={chartSeason ? `${id}-snapshot` : undefined}
    >
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">{t('club')}</th>
          {chartSeason && (
            <th scope="col" aria-label={t('playedFull')}>
              {t('played')}
            </th>
          )}
          <th scope="col" aria-label={chartSeason ? t('snapshotMovement') : undefined}>
            {t('move')}
          </th>
          <th scope="col">{t('points')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const club = clubsById.get(row.teamId);
          if (!club) return null;
          const inChart = chartSeason ? botolaIds.includes(row.teamId) : row.teamId === focus?.id;
          const movement = row.previousRank == null ? 0 : row.previousRank - row.rank;
          const zone =
            view === 'bottom' && firstRelegation?.teamId === row.teamId ? t('relegation') : null;
          return (
            <tr
              key={row.teamId}
              data-selected={inChart || undefined}
              data-tracker-zone={zone ? row.zone : undefined}
            >
              <td>{number(chartSeason ? row.rank : positionOffset + index + 1)}</td>
              <th scope="row">
                <button
                  className="tracker-club-button"
                  type="button"
                  aria-pressed={inChart}
                  aria-label={t('showClubHistory', { club: club.name })}
                  onClick={() => showClubFromTable(row.teamId)}
                >
                  <ClubMark team={club} />
                  <span>
                    <bdi>{club.name}</bdi>
                    {zone && <small>{zone}</small>}
                  </span>
                </button>
              </th>
              {chartSeason && <td>{number(row.played)}</td>}
              <td>
                {movement === 0 ? (
                  <span aria-label={row.previousRank == null ? t('noPrevious') : t('unchanged')}>
                    –
                  </span>
                ) : (
                  <span
                    className="tracker-move"
                    data-direction={movement > 0 ? 'up' : 'down'}
                    aria-label={t(movement > 0 ? 'movedUp' : 'movedDown', {
                      places: Math.abs(movement),
                    })}
                  >
                    {movement > 0 ? (
                      <ArrowUp aria-hidden="true" />
                    ) : (
                      <ArrowDown aria-hidden="true" />
                    )}
                    {number(Math.abs(movement))}
                  </span>
                )}
              </td>
              <td>{number(row.points)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
  const positionHistory = focus && (
    <div className="tracker-chart-wrap" ref={chart} tabIndex={-1}>
      <PositionHistory
        teams={teams.map(({ id, name, logo }) => ({ id, name, logoUrl: logo }))}
        weeks={weeks.map(({ number, rows }) => ({
          number,
          ranks: Object.fromEntries(rows.map(({ teamId, rank }) => [teamId, rank])),
        }))}
        selectedWeek={weekIndex}
        focus={focus}
        mode={chartSeason ? 'all' : view}
        chartSeason={chartSeason}
        botolaComparison={
          chartSeason
            ? { preset, onPresetChange: chooseBotolaPreset, onReplaceClub: replaceBotolaClub }
            : undefined
        }
        comparisons={comparisons}
        onAddComparison={addComparison}
        onRemoveComparison={(id) =>
          setComparisons((items) => items.filter((club) => club.id !== id))
        }
      />
    </div>
  );
  const resultCards = (
    <section className="tracker-results" aria-labelledby={`${id}-results-title`}>
      <div className={chartSeason ? 'tracker-snapshot-heading tracker-results-heading' : 'pl-head'}>
        <div>
          <h2 id={`${id}-results-title`}>
            {t(chartSeason ? 'snapshotResults' : 'matchweekResults')}
          </h2>
          {chartSeason && <p>{t('snapshotResultsContext')}</p>}
        </div>
        {results.length > RESULT_PREVIEW && (
          <button
            type="button"
            className="tracker-results-toggle"
            aria-expanded={allResults}
            aria-controls={resultsId}
            onClick={() => setAllResults(!allResults)}
          >
            {allResults ? t('fewerResults') : t('allResults', { count: results.length })}
          </button>
        )}
      </div>
      {results.length ? (
        <div className="tracker-result-grid" id={resultsId}>
          {visibleResults.map((result) => {
            const home = clubsById.get(result.homeTeamId);
            const away = clubsById.get(result.awayTeamId);
            if (!home || !away) return null;
            return (
              <IntentLink className="tracker-result" key={result.id} href={result.href}>
                <abbr title={t('fullTime')}>{match('fullTime')}</abbr>
                <span className="tracker-result-teams">
                  <span className="tracker-result-team">
                    <ClubMark team={home} />
                    <bdi>{home.name}</bdi>
                    <strong>{number(result.homeScore)}</strong>
                  </span>
                  <span className="tracker-result-team">
                    <ClubMark team={away} />
                    <bdi>{away.name}</bdi>
                    <strong>{number(result.awayScore)}</strong>
                  </span>
                </span>
              </IntentLink>
            );
          })}
        </div>
      ) : (
        <p className="pl-empty" id={resultsId}>
          {t('noResults')}
        </p>
      )}
    </section>
  );

  if (chartSeason) {
    return (
      <>
        {positionHistory}
        <div className="tracker-snapshot-grid">
          <section aria-labelledby={`${id}-snapshot`}>
            <div className="tracker-snapshot-heading">
              <h2 id={`${id}-snapshot`}>{t('snapshotTableTitle', { number: week.number })}</h2>
              <p>
                {t('snapshotDate', {
                  date: dateTime(new Date(week.cutoff), { dateStyle: 'medium', timeZone: 'UTC' }),
                })}
              </p>
            </div>
            <div className="tracker-standing-card">{standings}</div>
          </section>
          {resultCards}
        </div>
      </>
    );
  }

  return (
    <>
      <p className="sr-only" role="status">
        {t('currentView', {
          number: week.number,
          view: t(view === 'top' ? 'topSeven' : 'bottomSeven'),
        })}
      </p>

      <div className="tracker-comparison-grid">
        <div className="tracker-standing-card">
          <div
            className="tracker-views"
            role="tablist"
            aria-label={t('standingsViews')}
            ref={viewTabs}
          >
            {VIEWS.map((candidate) => (
              <button
                type="button"
                role="tab"
                key={candidate}
                id={`${id}-${candidate}`}
                data-tracker-view={candidate}
                tabIndex={view === candidate ? 0 : -1}
                aria-selected={view === candidate}
                aria-controls={panelId}
                onClick={() => chooseView(candidate)}
                onKeyDown={onViewKey}
              >
                {t(candidate === 'top' ? 'topSeven' : 'bottomSeven')}
              </button>
            ))}
          </div>
          <div id={panelId} role="tabpanel" aria-labelledby={`${id}-${view}`}>
            {standings}
          </div>
        </div>

        {positionHistory}
      </div>

      {resultCards}
    </>
  );
}
