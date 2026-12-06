'use client';

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { IntentLink } from '@/components/shared/IntentLink';
import { TeamMark } from '@/components/shared/TeamMark';
import { PeriodSelect } from '@/components/league/template/CompetitionBits';
import type { TrackerEdition, TrackerTeam } from '@/lib/competitions/standings-tracker';
import type { Locale } from '@/lib/i18n/config';
import { PositionHistory } from './PositionHistory';
import { POSITION_HISTORY_STYLES, type PositionHistoryClub } from './position-history-model';
import './standings-tracker.css';

interface TrackerProps {
  locale: Locale;
  edition: TrackerEdition | null;
  tableHref: string;
  showMatchweekSelector?: boolean;
  regularPhaseOnly?: boolean;
}

type View = 'top' | 'bottom';
const VIEWS: View[] = ['top', 'bottom'];
const RESULT_PREVIEW = 4;

function ClubMark({ team }: { team: TrackerTeam }) {
  return <TeamMark className="mark" src={team.logo} name={team.name} teamId={team.id} />;
}

export function StandingsTracker({
  locale,
  edition,
  tableHref,
  showMatchweekSelector = true,
  regularPhaseOnly,
}: TrackerProps) {
  const t = useTranslations('standingsTracker');
  const titleId = useId();

  return (
    <section className="ds-standings-tracker" aria-labelledby={titleId}>
      <h2 id={titleId} className="sr-only">
        {t('title')}
      </h2>
      {edition?.weeks.length ? (
        <>
          {regularPhaseOnly && <p className="tracker-phase-note">{t('regularPhaseOnly')}</p>}
          <TrackerEditionView
            edition={edition}
            locale={locale}
            showMatchweekSelector={showMatchweekSelector}
          />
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
  locale,
  showMatchweekSelector,
}: {
  edition: TrackerEdition;
  locale: Locale;
  showMatchweekSelector: boolean;
}) {
  const t = useTranslations('standingsTracker');
  const match = useTranslations('matchDetail');
  const { dateTime, number } = useFormatter();
  const id = useId();
  const chart = useRef<HTMLDivElement>(null);
  const viewTabs = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>('top');
  const [weekIndex, setWeekIndex] = useState(edition.weeks.length - 1);
  const [selectedClub, setSelectedClub] = useState<PositionHistoryClub | null>(null);
  const [comparisons, setComparisons] = useState<PositionHistoryClub[]>([]);
  const [allResults, setAllResults] = useState(false);
  const { teams, weeks } = edition;
  const week = weeks[weekIndex];
  const clubsById = new Map(teams.map((club) => [club.id, club]));
  const positionOffset = view === 'bottom' ? Math.max(0, week.rows.length - 7) : 0;
  const rows = week.rows.slice(positionOffset, positionOffset + 7);
  const firstRelegation = rows.find(({ zone }) => zone === 'relegation');
  const defaultClub =
    (view === 'top' ? rows.at(-1)?.teamId : firstRelegation?.teamId) ??
    rows[0]?.teamId ??
    teams[0]?.id;
  const focus =
    selectedClub ??
    (defaultClub == null ? null : { id: defaultClub, style: POSITION_HISTORY_STYLES[0] });
  const group = new Set(rows.map(({ teamId }) => teamId));
  const results = week.results
    .filter(({ homeTeamId, awayTeamId }) => group.has(homeTeamId) || group.has(awayTeamId))
    .sort((a, b) => b.kickoffAt.localeCompare(a.kickoffAt));
  const visibleResults = allResults ? results : results.slice(0, RESULT_PREVIEW);

  function chooseWeek(index: number) {
    if (index < 0 || index >= weeks.length || index === weekIndex) return;
    setWeekIndex(index);
    setAllResults(false);
  }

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
    if (window.matchMedia('(max-width: 767px)').matches) {
      chart.current?.focus({ preventScroll: true });
      chart.current?.scrollIntoView({ block: 'start' });
    }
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
  const weekLabel = `${id}-matchweek`;

  return (
    <>
      {showMatchweekSelector && (
        <div className="tracker-toolbar">
          <span id={weekLabel} className="sr-only">
            {t('matchweekLabel')}
          </span>
          <div className="tracker-round-pager">
            <button
              type="button"
              className="tracker-arrow"
              aria-label={t('previousMatchweek')}
              disabled={weekIndex === 0}
              onClick={() => chooseWeek(weekIndex - 1)}
            >
              {locale === 'ar' ? (
                <ChevronRight aria-hidden="true" />
              ) : (
                <ChevronLeft aria-hidden="true" />
              )}
            </button>
            <PeriodSelect
              value={String(weekIndex)}
              display={t('matchweek', { number: week.number })}
              labelledBy={weekLabel}
              onChange={(value) => chooseWeek(Number(value))}
            >
              {weeks
                .map((item, index) => ({ item, index }))
                .reverse()
                .map(({ item, index }) => (
                  <option key={item.number} value={index}>
                    {t('shortMatchweek', { number: item.number })} ·{' '}
                    {dateTime(new Date(`${item.cutoff}T12:00:00Z`), {
                      day: 'numeric',
                      month: 'short',
                      timeZone: 'UTC',
                    })}
                  </option>
                ))}
            </PeriodSelect>
            <button
              type="button"
              className="tracker-arrow"
              aria-label={t('nextMatchweek')}
              disabled={weekIndex === weeks.length - 1}
              onClick={() => chooseWeek(weekIndex + 1)}
            >
              {locale === 'ar' ? (
                <ChevronLeft aria-hidden="true" />
              ) : (
                <ChevronRight aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      )}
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
            <table className="tracker-standings">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">{t('club')}</th>
                  <th scope="col">{t('move')}</th>
                  <th scope="col">{t('points')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const club = clubsById.get(row.teamId);
                  if (!club) return null;
                  const movement = row.previousRank == null ? 0 : row.previousRank - row.rank;
                  const zone =
                    view === 'bottom' && firstRelegation?.teamId === row.teamId
                      ? t('relegation')
                      : null;
                  return (
                    <tr
                      key={row.teamId}
                      data-selected={row.teamId === focus?.id || undefined}
                      data-tracker-zone={zone ? row.zone : undefined}
                    >
                      <td>{number(positionOffset + index + 1)}</td>
                      <th scope="row">
                        <button
                          className="tracker-club-button"
                          type="button"
                          aria-pressed={row.teamId === focus?.id}
                          aria-label={t('showClubHistory', { club: club.name })}
                          onClick={() => chooseClub(row.teamId)}
                        >
                          <ClubMark team={club} />
                          <span>
                            <bdi>{club.name}</bdi>
                            {zone && <small>{zone}</small>}
                          </span>
                        </button>
                      </th>
                      <td>
                        {movement === 0 ? (
                          <span
                            aria-label={row.previousRank == null ? t('noPrevious') : t('unchanged')}
                          >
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
          </div>
        </div>

        {focus && (
          <div className="tracker-chart-wrap" ref={chart} tabIndex={-1}>
            <PositionHistory
              teams={teams.map(({ id, name, logo }) => ({ id, name, logoUrl: logo }))}
              weeks={weeks.map(({ number, rows }) => ({
                number,
                ranks: Object.fromEntries(rows.map(({ teamId, rank }) => [teamId, rank])),
              }))}
              selectedWeek={weekIndex}
              focus={focus}
              mode={view}
              comparisons={comparisons}
              onAddComparison={addComparison}
              onRemoveComparison={(id) =>
                setComparisons((items) => items.filter((club) => club.id !== id))
              }
            />
          </div>
        )}
      </div>

      <section className="tracker-results" aria-labelledby={`${id}-results-title`}>
        <div className="pl-head">
          <h2 id={`${id}-results-title`}>{t('matchweekResults')}</h2>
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
    </>
  );
}
