export interface PositionHistoryWeek {
  number: number;
  ranks: Readonly<Record<number, number | null | undefined>>;
}

export const POSITION_HISTORY_STYLES = ['blue', 'amber', 'magenta', 'teal'] as const;
export const BOTOLA_COMPARISON_PRESETS = ['top', 'bottom', 'custom'] as const;
export type BotolaComparisonPreset = (typeof BOTOLA_COMPARISON_PRESETS)[number];

export interface PositionHistoryClub {
  id: number;
  style: (typeof POSITION_HISTORY_STYLES)[number];
}

export function matchweekLabelIndexes(weekCount: number, plotWidth: number): Set<number> {
  if (weekCount <= 1) return new Set(weekCount === 1 ? [0] : []);

  const labelGap = 22;
  const last = weekCount - 1;
  const weekGap = Math.max(1, plotWidth) / last;
  const step = Math.ceil(labelGap / weekGap);
  const labels = new Set<number>();
  for (let index = 0; index <= last; index += step) labels.add(index);
  if ((last % step) * weekGap >= labelGap) labels.add(last);
  return labels;
}

export function positionHistoryWindow(
  weeks: readonly PositionHistoryWeek[],
  selectedWeek: number,
  range: 'recent' | 'whole',
): PositionHistoryWeek[] {
  const lastWeek = weeks[Math.min(selectedWeek, weeks.length - 1)]?.number;
  if (lastWeek == null) return [];
  const firstWeek = positionHistoryFirstRound(lastWeek, range);
  const observed = new Map(weeks.map((week) => [week.number, week]));
  return Array.from({ length: lastWeek - firstWeek + 1 }, (_, index) => {
    const number = firstWeek + index;
    return observed.get(number) ?? { number, ranks: {} };
  });
}

export function positionHistoryFirstRound(round: number, range: 'recent' | 'whole'): number {
  return range === 'whole' ? 1 : Math.max(1, round - 7);
}

type Coordinate = readonly [x: number, y: number];

export function positionBounds(
  weeks: readonly PositionHistoryWeek[],
  clubs: readonly number[],
  clubCount: number,
  mode: 'top' | 'bottom' | 'all',
) {
  const span = Math.min(8, Math.max(1, clubCount));
  let min = mode === 'bottom' ? Math.max(1, clubCount - span + 1) : 1;
  let max = mode === 'top' ? span : Math.max(1, clubCount);
  for (const week of weeks) {
    for (const id of clubs) {
      const rank = week.ranks[id];
      if (rank != null) {
        min = Math.min(min, rank);
        max = Math.max(max, rank);
      }
    }
  }
  return { min, max };
}

export function positionSegments(coordinates: readonly (Coordinate | null)[]): Coordinate[][] {
  const segments: Coordinate[][] = [];
  let run: Coordinate[] | undefined;
  for (const point of coordinates) {
    if (!point) {
      run = undefined;
    } else if (run) {
      run.push(point);
    } else {
      run = [point];
      segments.push(run);
    }
  }
  return segments;
}

/** Weekly observations have equal x spacing. A harmonic-mean tangent stays within each segment's ranks. */
export function smoothPositionPath(coords: readonly Coordinate[]): string {
  if (coords.length === 0) return '';
  const tangents = coords.map(([, y], index) => {
    if (index === 0 || index === coords.length - 1) return 0;
    const before = y - coords[index - 1][1];
    const after = coords[index + 1][1] - y;
    return before * after > 0 ? (2 * before * after) / (before + after) : 0;
  });
  const format = (x: number, y: number) => `${x.toFixed(2)} ${y.toFixed(2)}`;
  let path = `M${format(...coords[0])}`;
  for (let i = 1; i < coords.length; i++) {
    const [x0, y0] = coords[i - 1];
    const [x1, y1] = coords[i];
    const third = (x1 - x0) / 3;
    path += ` C${format(x0 + third, y0 + tangents[i - 1] / 3)} ${format(x1 - third, y1 - tangents[i] / 3)} ${format(x1, y1)}`;
  }
  return path;
}
