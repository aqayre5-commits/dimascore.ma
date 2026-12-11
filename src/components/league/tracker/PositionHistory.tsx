import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { ChevronDown, Share2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { TeamMark } from '@/components/shared/TeamMark';
import { PeriodSelect } from '@/components/league/template/CompetitionBits';
import {
  BOTOLA_COMPARISON_GROUP_SIZE,
  BOTOLA_POSITION_HISTORY_STYLES,
  POSITION_HISTORY_STYLES,
  matchweekLabelIndexes,
  positionBounds,
  positionHistoryWindow,
  positionSegments,
  smoothPositionPath,
  type PositionHistoryClub,
  type PositionHistoryWeek,
} from './position-history-model';
import { createChartImage } from './share-chart-image';
import './position-history.css';

interface PositionHistoryTeam {
  id: number;
  name: string;
  logoUrl?: string | null;
}

interface PositionHistoryProps {
  teams: readonly PositionHistoryTeam[];
  weeks: readonly PositionHistoryWeek[];
  selectedWeek: number;
  mode: 'top' | 'bottom' | 'all';
  chartSeason?: string;
  onChooseClub?: (id: number) => void;
  focus: PositionHistoryClub;
  comparisons: readonly PositionHistoryClub[];
  onAddComparison: (id: number) => void;
  onRemoveComparison: (id: number) => void;
}

type Probe = { index: number; announce: boolean } | null;

function clubMarker(style: PositionHistoryClub['style'], x: number, y: number, radius: number) {
  switch (style) {
    case 'amber':
      return <rect x={x - radius} y={y - radius} width={2 * radius} height={2 * radius} rx={1} />;
    case 'magenta':
      return (
        <path
          d={`M${x} ${y - radius * 1.25}l${radius * 1.12} ${radius * 2.1}h${-radius * 2.24}Z`}
        />
      );
    case 'crimson':
      return (
        <path
          d={`M${x - radius} ${y - radius}l${2 * radius} ${2 * radius}m0 ${-2 * radius}l${-2 * radius} ${2 * radius}`}
        />
      );
    case 'slate':
      return <path d={`M${x - radius} ${y}h${2 * radius}m${-radius} ${-radius}v${2 * radius}`} />;
    case 'indigo':
      return (
        <path
          d={`M${x - radius} ${y - radius * 0.8}h${2 * radius}l${radius * 0.4} ${radius * 0.8}l${-radius * 0.4} ${radius * 0.8}h${-2 * radius}l${-radius * 0.4} ${-radius * 0.8}Z`}
        />
      );
    case 'ochre':
      return (
        <path
          d={`M${x} ${y + radius * 1.25}l${radius * 1.12} ${-radius * 2.1}h${-radius * 2.24}Z`}
        />
      );
    case 'teal':
      return (
        <path
          d={`M${x} ${y - radius * 1.2}l${radius * 1.2} ${radius * 1.2}l${-radius * 1.2} ${radius * 1.2}l${-radius * 1.2} ${-radius * 1.2}Z`}
        />
      );
    default:
      return <circle cx={x} cy={y} r={radius} />;
  }
}

export function PositionHistory({
  teams,
  weeks,
  selectedWeek,
  mode,
  chartSeason,
  onChooseClub,
  focus,
  comparisons,
  onAddComparison,
  onRemoveComparison,
}: PositionHistoryProps) {
  const t = useTranslations('standingsTracker');
  const { number } = useFormatter();
  const locale = useLocale();
  const rtl = !!chartSeason && locale === 'ar';
  const id = useId();
  const chart = useRef<HTMLElement>(null);
  const shareDialog = useRef<HTMLDialogElement>(null);
  const [chartImage, setChartImage] = useState<Awaited<ReturnType<typeof createChartImage>> | null>(
    null,
  );
  const plot = useRef<SVGSVGElement>(null);
  const comparisonPicker = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [range, setRange] = useState<'recent' | 'whole'>('recent');
  const [probe, setProbe] = useState<Probe>(null);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState(false);
  const visibleWeeks = positionHistoryWindow(weeks, selectedWeek, range);
  const teamsById = new Map(teams.map((team) => [team.id, team]));
  const selected = [focus, ...comparisons].flatMap(({ id, style }) => {
    const team = teamsById.get(id);
    return team ? [{ team, style, primary: id === focus.id }] : [];
  });

  const hasChart = visibleWeeks.length > 0 && selected.length > 0;
  useEffect(() => {
    if (!hasChart || !plot.current) return;
    const observer = new ResizeObserver(([measurement]) => {
      const next = Math.round(measurement.contentRect.width);
      if (next > 0) setWidth(next);
    });
    observer.observe(plot.current);
    return () => observer.disconnect();
  }, [hasChart]);

  if (!hasChart) return null;

  const { min, max } = positionBounds(
    visibleWeeks,
    selected.map(({ team }) => team.id),
    teams.length,
    mode,
  );
  const last = visibleWeeks.length - 1;
  const height = Math.max(245, 52 + (max - min) * 18);
  const left = rtl ? 16 : 32;
  const right = width - (rtl ? 32 : 16);
  const startX = rtl ? right : left;
  const endX = rtl ? left : right;
  const top = 20;
  const bottom = height - 29;
  const x = (index: number) =>
    last === 0
      ? chartSeason
        ? (left + right) / 2
        : endX
      : startX + ((endX - startX) * index) / last;
  const y = (rank: number) =>
    min === max ? (top + bottom) / 2 : top + ((rank - min) * (bottom - top)) / (max - min);
  const labels = matchweekLabelIndexes(visibleWeeks.length, right - left);
  const inspected = probe ? visibleWeeks[probe.index] : undefined;
  const restrictedTeams = teams.filter(
    ({ id: teamId }) => !selected.some(({ team }) => team.id === teamId),
  );
  const clubLimit = (chartSeason ? BOTOLA_POSITION_HISTORY_STYLES : POSITION_HISTORY_STYLES).length;
  const recentLabel = t(chartSeason ? 'lastEightMatchweeks' : 'lastEightWeeks');
  const rangeLabel = range === 'recent' ? recentLabel : t('fullSeason');
  const guideRanks = Array.from({ length: max - min + 1 }, (_, i) => min + i).filter(
    (rank) => !chartSeason || max - min < 10 || rank === min || rank === max || rank % 2 === 0,
  );

  function showPointer(event: PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) * width) / rect.width;
    const py = ((event.clientY - rect.top) * height) / rect.height;
    if (px < left - 8 || px > right + 8 || py < top - 10 || py > bottom + 10) {
      setProbe(null);
      return;
    }
    const index = Math.max(0, Math.min(last, Math.round(((px - startX) * last) / (endX - startX))));
    const announce = event.type === 'pointerdown';
    setProbe((current) =>
      current?.index === index && current.announce === announce ? current : { index, announce },
    );
  }

  function inspectWithKeyboard(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key === 'Escape') {
      setProbe(null);
      return;
    }
    const current = inspected && probe ? probe.index : last;
    let index: number;
    switch (event.key) {
      case 'Home':
        index = 0;
        break;
      case 'End':
        index = last;
        break;
      case 'ArrowLeft':
      case 'ArrowRight': {
        const forward = (event.key === 'ArrowRight') !== rtl;
        index = Math.max(0, Math.min(last, current + (forward ? 1 : -1)));
        break;
      }
      default:
        return;
    }
    event.preventDefault();
    setProbe({ index, announce: true });
  }

  function addComparison(value: string) {
    if (value === '') return;
    const clubId = Number(value);
    onAddComparison(clubId);
    if (selected.length === clubLimit - 1) {
      requestAnimationFrame(() => document.getElementById(`${id}-remove-${clubId}`)?.focus());
    }
  }

  function removeComparison(clubId: number) {
    onRemoveComparison(clubId);
    requestAnimationFrame(() => comparisonPicker.current?.querySelector('select')?.focus());
  }

  async function shareChart() {
    if (!chart.current || !chartSeason || sharing) return;
    setSharing(true);
    setShareError(false);
    try {
      const file = `botola-pro-${chartSeason.replace('/', '-')}-mw-${visibleWeeks[last].number}-${locale}.png`;
      setChartImage(await createChartImage(chart.current, file));
      shareDialog.current?.showModal();
    } catch {
      setShareError(true);
    } finally {
      setSharing(false);
    }
  }

  async function shareChartFile() {
    if (!chartImage || !chartSeason) return;
    try {
      await navigator.share({
        title: t('botolaChartTitle', { season: chartSeason }),
        files: [chartImage.file],
      });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setShareError(true);
    }
  }

  const pronounceRank = (rank: number | null | undefined) =>
    rank == null ? t('noPosition') : number(rank);
  const probeX = probe ? x(probe.index) : 0;

  const rangePicker = (!chartSeason || visibleWeeks[last].number > 8) && (
    <PeriodSelect
      value={range}
      display={rangeLabel}
      ariaLabel={t('chartRange')}
      onChange={(value) => {
        setProbe(null);
        setRange(value === 'whole' ? 'whole' : 'recent');
      }}
    >
      <option value="recent">{recentLabel}</option>
      <option value="whole">{t('fullSeason')}</option>
    </PeriodSelect>
  );
  const comparisonSelect = selected.length < clubLimit && restrictedTeams.length > 0 && (
    <div className="tracker-chart-picker" ref={comparisonPicker}>
      <PeriodSelect
        value=""
        display={t('addClub')}
        ariaLabel={t('addClub')}
        onChange={addComparison}
      >
        <option value="" disabled>
          {t('addClub')}
        </option>
        {restrictedTeams.map((team) => (
          <option key={team.id} value={team.id}>
            {team.name}
          </option>
        ))}
      </PeriodSelect>
    </div>
  );
  function clubLegend(clubs: typeof selected) {
    return (
      <ul className="tracker-chart-legend">
        {clubs.map(({ team, primary, style }) => {
          const symbol = (
            <svg
              className="tracker-chart-key"
              data-tracker-style={style}
              viewBox="0 0 42 16"
              aria-hidden="true"
            >
              <path className="tracker-chart-line" d="M2 8H40" />
              <g className="tracker-chart-marker">{clubMarker(style, 21, 8, 3.15)}</g>
            </svg>
          );
          return (
            <li key={team.id} data-tracker-club={team.id}>
              {chartSeason || primary ? (
                <span className="tracker-chart-selected">
                  {symbol}
                  <TeamMark
                    className="mark"
                    size={20}
                    teamId={team.id}
                    src={team.logoUrl}
                    name={team.name}
                  />
                  <bdi data-chart-image-text>{team.name}</bdi>
                </span>
              ) : (
                <button
                  type="button"
                  id={`${id}-remove-${team.id}`}
                  className="tracker-chart-remove"
                  aria-label={t('removeComparison', { club: team.name })}
                  onClick={() => removeComparison(team.id)}
                >
                  {symbol}
                  <bdi>{team.name}</bdi>
                  <X aria-hidden="true" size={14} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  const currentRanks = visibleWeeks[last].ranks;
  const clubGroups: Record<
    'chartTopFour' | 'chartBottomFour' | 'chartOtherClubs',
    typeof selected
  > = {
    chartTopFour: [],
    chartBottomFour: [],
    chartOtherClubs: [],
  };
  if (chartSeason) {
    for (const club of selected) {
      const rank = currentRanks[club.team.id];
      if (rank != null && rank <= BOTOLA_COMPARISON_GROUP_SIZE) {
        clubGroups.chartTopFour.push(club);
      } else if (rank != null && rank > teams.length - BOTOLA_COMPARISON_GROUP_SIZE) {
        clubGroups.chartBottomFour.push(club);
      } else {
        clubGroups.chartOtherClubs.push(club);
      }
    }
  }

  return (
    <>
      {chartSeason && onChooseClub && (
        <div className="tracker-chart-toolbar">
          <details className="tracker-chart-club-menu">
            <summary>
              {t('chooseChartClubs')}
              <ChevronDown aria-hidden="true" size={16} />
            </summary>
            <div className="tracker-chart-club-editor">
              <div className="tracker-chart-primary-picker">
                <span id={`${id}-focus-club`}>{t('focusClub')}</span>
                <PeriodSelect
                  value={String(focus.id)}
                  display={teamsById.get(focus.id)?.name ?? ''}
                  labelledBy={`${id}-focus-club`}
                  onChange={(value) => onChooseClub(Number(value))}
                >
                  {teams.map(({ id: candidateId, name }) => (
                    <option key={candidateId} value={candidateId}>
                      {name}
                    </option>
                  ))}
                </PeriodSelect>
              </div>
              {comparisonSelect}
              {selected
                .filter(({ primary }) => !primary)
                .map(({ team }) => (
                  <button
                    type="button"
                    key={team.id}
                    id={`${id}-remove-${team.id}`}
                    className="tracker-chart-remove"
                    aria-label={t('removeComparison', { club: team.name })}
                    onClick={() => removeComparison(team.id)}
                  >
                    <bdi>{team.name}</bdi>
                    <X aria-hidden="true" size={14} />
                  </button>
                ))}
            </div>
          </details>
          {rangePicker}
          <button
            type="button"
            className="tracker-chart-share"
            disabled={sharing}
            onClick={shareChart}
          >
            <Share2 aria-hidden="true" size={16} />
            {t('shareChart')}
          </button>
          {shareError && !chartImage && (
            <p className="tracker-chart-share-error" role="alert">
              {t('shareChartError')}
            </p>
          )}
        </div>
      )}
      {chartSeason && (
        <dialog
          ref={shareDialog}
          className="tracker-share-dialog"
          aria-labelledby={`${id}-share-title`}
          onClose={() => {
            setChartImage(null);
            setShareError(false);
          }}
        >
          <header>
            <h2 id={`${id}-share-title`}>{t('shareChart')}</h2>
            <button
              type="button"
              aria-label={t('closeChartShare')}
              onClick={() => shareDialog.current?.close()}
            >
              <X aria-hidden="true" size={20} />
            </button>
          </header>
          {chartImage && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="tracker-share-preview"
                src={chartImage.url}
                alt={t('botolaChartTitle', { season: chartSeason })}
              />
              <div className="tracker-share-actions">
                <a href={chartImage.url} download={chartImage.file.name}>
                  {t('downloadChart')}
                </a>
                {typeof navigator.share === 'function' &&
                  navigator.canShare?.({ files: [chartImage.file] }) && (
                    <button type="button" onClick={shareChartFile}>
                      {t('shareChartImage')}
                    </button>
                  )}
              </div>
              {shareError && (
                <p className="tracker-chart-share-error" role="alert">
                  {t('shareChartUnavailable')}
                </p>
              )}
            </>
          )}
        </dialog>
      )}
      <section
        ref={chart}
        className="tracker-position-chart"
        data-tracker-chart
        data-tracker-share-chart={chartSeason ? true : undefined}
        aria-labelledby={`${id}-heading`}
      >
        <header className="tracker-chart-heading">
          <div className="tracker-chart-title">
            <h2
              id={`${id}-heading`}
              className={chartSeason ? 'tracker-chart-title--branded' : undefined}
            >
              <span data-chart-image-text>
                {chartSeason
                  ? t('botolaChartTitle', { season: chartSeason })
                  : t('positionHistory')}
              </span>
              {chartSeason && (
                <span className="tracker-chart-brand">
                  <span data-chart-image-text aria-hidden="true">
                    |
                  </span>
                  <bdi data-chart-image-text dir="ltr">
                    DimaScore
                  </bdi>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/flags/ma.svg" alt={t('moroccoFlag')} width={24} height={16} />
                </span>
              )}
            </h2>
          </div>
          {!chartSeason && rangePicker}
        </header>

        <div className="tracker-chart-controls">
          {chartSeason ? (
            <div className="tracker-chart-legend-groups">
              {Object.entries(clubGroups).map(
                ([label, clubs]) =>
                  clubs.length > 0 && (
                    <div className="tracker-chart-legend-group" key={label}>
                      <span className="tracker-chart-legend-title" data-chart-image-text>
                        {t(label)}
                      </span>
                      {clubLegend(clubs)}
                    </div>
                  ),
              )}
            </div>
          ) : (
            <>
              {clubLegend(selected)}
              {comparisonSelect}
            </>
          )}
        </div>

        <div className="tracker-chart-plot">
          <span id={`${id}-plot-description`} className="sr-only">
            {t('chartInstructions', { min, max })}
          </span>
          <svg
            data-tracker-plot
            data-chart-direction={rtl ? 'rtl' : 'ltr'}
            ref={plot}
            className="tracker-chart-svg"
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            tabIndex={0}
            aria-label={t('chartTitle', {
              clubs: selected.map(({ team }) => team.name).join(', '),
            })}
            aria-describedby={`${id}-plot-description`}
            onPointerMove={(event) => {
              if (event.pointerType !== 'touch') showPointer(event);
            }}
            onPointerDown={showPointer}
            onPointerLeave={(event) => {
              if (event.pointerType !== 'touch') setProbe(null);
            }}
            onBlur={() => setProbe(null)}
            onKeyDown={inspectWithKeyboard}
          >
            {guideRanks.map((rank) => (
              <g key={rank}>
                <line
                  className="tracker-chart-grid"
                  x1={left}
                  x2={right}
                  y1={y(rank)}
                  y2={y(rank)}
                />
                <text
                  x={rtl ? right + 9 : left - 9}
                  y={y(rank) + 4}
                  textAnchor={rtl ? 'start' : 'end'}
                >
                  {number(rank)}
                </text>
              </g>
            ))}
            <line className="tracker-chart-axis" x1={left} x2={right} y1={bottom} y2={bottom} />
            {visibleWeeks.map((week, index) => {
              const position = x(index);
              const labelled = labels.has(index);
              return (
                <g key={week.number}>
                  <line
                    className="tracker-chart-week-tick"
                    x1={position}
                    x2={position}
                    y1={bottom}
                    y2={bottom + (labelled ? 6 : 4)}
                  />
                  {labelled && (
                    <text x={position} y={height - 6} textAnchor="middle">
                      {number(week.number)}
                    </text>
                  )}
                </g>
              );
            })}
            {inspected && (
              <line
                className="tracker-chart-crosshair"
                x1={probeX}
                x2={probeX}
                y1={top - 4}
                y2={bottom + 3}
              />
            )}
            {selected.map(({ team, primary, style }) => {
              const segments = positionSegments(
                visibleWeeks.map((week, offset) => {
                  const rank = week.ranks[team.id];
                  return rank == null ? null : [x(offset), y(rank)];
                }),
              );
              return (
                <g
                  key={team.id}
                  data-tracker-series={team.id}
                  className={
                    primary
                      ? 'tracker-chart-series tracker-chart-series-primary'
                      : 'tracker-chart-series'
                  }
                  data-tracker-style={style}
                >
                  {segments.map((segment, run) => (
                    <g key={segment[0][0]}>
                      {segment.length > 1 && (
                        <path className="tracker-chart-line" d={smoothPositionPath(segment)} />
                      )}
                      {segment.map(([px, py], point) => {
                        const endpoint =
                          run === segments.length - 1 && point === segment.length - 1;
                        const active = inspected != null && px === probeX;
                        if (
                          !endpoint &&
                          !active &&
                          segment.length > 1 &&
                          !(selected.length === 1 && visibleWeeks.length <= 8)
                        )
                          return null;
                        return (
                          <g key={px} className="tracker-chart-marker">
                            {clubMarker(style, px, py, endpoint || active ? 4.45 : 3.1)}
                          </g>
                        );
                      })}
                    </g>
                  ))}
                </g>
              );
            })}
          </svg>
          {inspected && (
            <div
              className="tracker-chart-tooltip"
              style={
                probeX > width / 2
                  ? { right: width - probeX + 8, maxWidth: Math.min(215, probeX - 16) }
                  : { left: probeX + 8, maxWidth: Math.min(215, width - probeX - 16) }
              }
              aria-hidden="true"
              dir="auto"
              data-tracker-tooltip
            >
              <strong>{t('matchweek', { number: inspected.number })}</strong>
              <dl>
                {selected.map(({ team, style }) => (
                  <div key={team.id}>
                    <dt>
                      <svg
                        data-tracker-style={style}
                        className="tracker-chart-marker"
                        viewBox="0 0 12 12"
                        width="12"
                        height="12"
                        aria-hidden="true"
                      >
                        {clubMarker(style, 6, 6, 2.75)}
                      </svg>
                      <bdi>{team.name}</bdi>
                    </dt>
                    <dd>{pronounceRank(inspected.ranks[team.id])}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            {inspected && probe?.announce
              ? `${t('matchweek', { number: inspected.number })}. ${selected.map(({ team }) => `${team.name}: ${pronounceRank(inspected.ranks[team.id])}`).join('. ')}`
              : ''}
          </p>
        </div>
        {chartSeason && (
          <footer className="tracker-chart-caption" data-chart-image-text>
            {t('matchweekAxis')}
          </footer>
        )}
      </section>
    </>
  );
}
