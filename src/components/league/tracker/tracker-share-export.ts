import { positionSegments, smoothPositionPath } from './position-history-model';

export const trackerShareFormats = {
  portrait: { width: 1080, height: 1350, ratio: '4:5' },
  square: { width: 1080, height: 1080, ratio: '1:1' },
  story: { width: 1080, height: 1920, ratio: '9:16' },
  landscape: { width: 1200, height: 630, ratio: '1.91:1' },
} as const;

export type TrackerShareFormat = keyof typeof trackerShareFormats;

interface SharePoint {
  round: number;
  rank: number | null;
  points: number | null;
  played: number | null;
}

interface ShareClub {
  id: number;
  name: string;
  color: string;
  dash?: string;
  snapshots: readonly SharePoint[];
}

export interface TrackerShareSnapshot {
  locale: 'ar' | 'fr' | 'en';
  season: string;
  seasonStart: number;
  metric: 'rank' | 'points';
  selectedRound: number;
  firstRound?: number;
  rtlTimeline?: boolean;
  smoothRank?: boolean;
  maxRound: number;
  rankCount: number;
  cutoff: string;
  clubs: readonly ShareClub[];
  sourceHref: string;
  comparisonHref: string;
  isDemo?: boolean;
}

const brand = {
  green: '#075132',
  red: '#cd1225',
  ink: '#151b17',
  muted: '#4f5e55',
  grid: '#d7e2da',
  highlight: '#eaf4ed',
} as const;

const labels = {
  ar: {
    league: 'البطولة الاحترافية',
    rank: 'تطور الترتيب',
    points: 'مجموع النقاط',
    rankUnit: 'المركز',
    pointsUnit: 'النقاط',
    noValues: 'لا تتوفر بيانات',
    demo: 'بيانات توضيحية',
    gap: 'انقطاع الخط يعني غياب البيانات',
    season: 'الموسم',
    range: 'الجولات',
    cutoff: 'البيانات حتى',
    unknownCutoff: 'تاريخ البيانات غير متاح',
  },
  fr: {
    league: 'Botola Pro',
    rank: 'Évolution du classement',
    points: 'Points cumulés',
    rankUnit: 'Rang',
    pointsUnit: 'Points',
    noValues: 'Données indisponibles',
    demo: 'Données illustratives',
    gap: 'Les interruptions signalent des données manquantes',
    season: 'Saison',
    range: 'Journées',
    cutoff: 'Données au',
    unknownCutoff: 'Date des données indisponible',
  },
  en: {
    league: 'Botola Pro',
    rank: 'Standings progression',
    points: 'Cumulative points',
    rankUnit: 'Rank',
    pointsUnit: 'Points',
    noValues: 'Data unavailable',
    demo: 'Illustrative data',
    gap: 'Breaks indicate missing data',
    season: 'Season',
    range: 'Matchweeks',
    cutoff: 'Data through',
    unknownCutoff: 'Data date unavailable',
  },
} as const;

function trackerShareFirstRound(snapshot: TrackerShareSnapshot) {
  const firstRound = snapshot.firstRound ?? 1;
  if (!Number.isSafeInteger(firstRound)) return 1;
  return Math.max(1, Math.min(firstRound, snapshot.selectedRound));
}

/** Each dialog opening retains the comparison that was displayed at that instant. */
export function captureTrackerShareSnapshot(snapshot: TrackerShareSnapshot): TrackerShareSnapshot {
  const firstRound = trackerShareFirstRound(snapshot);
  const clubs = snapshot.clubs.map((club) =>
    Object.freeze({
      ...club,
      snapshots: Object.freeze(
        club.snapshots
          .filter(({ round }) => round >= firstRound && round <= snapshot.selectedRound)
          .map((entry) => Object.freeze({ ...entry })),
      ),
    }),
  );

  return Object.freeze({ ...snapshot, clubs: Object.freeze(clubs) });
}

function xml(value: string | number) {
  return String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&apos;',
      })[character] ?? character,
  );
}

const ltr = (value: string | number) => '\u2066' + value + '\u2069';

function seasonLine(snapshot: TrackerShareSnapshot) {
  const copy = labels[snapshot.locale];
  const firstRound = trackerShareFirstRound(snapshot);
  const range =
    snapshot.selectedRound === firstRound
      ? String(firstRound)
      : `${firstRound}–${snapshot.selectedRound}`;
  return `${copy.season} ${ltr(snapshot.season)} · ${copy.range} ${ltr(range)}`;
}

export function trackerShareDescription(snapshot: TrackerShareSnapshot) {
  const copy = labels[snapshot.locale];
  return `${copy.league} · ${copy[snapshot.metric]} · ${seasonLine(snapshot)} · ${snapshot.clubs.map(({ name }) => name).join(', ')}`;
}

function cutoffLine(snapshot: TrackerShareSnapshot) {
  const copy = labels[snapshot.locale];
  const date = new Date(snapshot.cutoff);
  if (Number.isNaN(date.getTime())) return copy.unknownCutoff;
  const calendarDay = /^\d{4}-\d{2}-\d{2}$/.test(snapshot.cutoff);
  const locale = { en: 'en-GB', fr: 'fr-MA', ar: 'ar-MA-u-nu-latn' }[snapshot.locale];
  const day = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: calendarDay ? 'UTC' : 'Africa/Casablanca',
  }).format(date);
  return `${copy.cutoff} ${day}`;
}

interface ShareAssets {
  emblem: string;
  latin: string;
  latinExtended: string;
  arabicCore?: string;
  arabicExtended?: string;
}

function exportFontStyle(assets: ShareAssets) {
  const latinFace = (uri: string, range: string) =>
    `@font-face{font-family:TrackerLatin;src:url("${xml(uri)}") format("woff2");font-weight:100 700;unicode-range:${range}}`;
  const arabicFace = (uri: string | undefined, range: string) =>
    uri
      ? `@font-face{font-family:TrackerArabic;src:url("${xml(uri)}") format("woff2");font-weight:400;unicode-range:${range}}`
      : '';
  return [
    latinFace(
      assets.latin,
      'U+0-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FFFD',
    ),
    latinFace(
      assets.latinExtended,
      'U+100-2BA,U+2BD-2C5,U+2C7-2FF,U+300-36F,U+1D00-1DBF,U+1E00-1EFF,U+2020,U+20A0-20CF,U+2113,U+2C60-2C7F,U+A720-A7FF',
    ),
    arabicFace(assets.arabicCore, 'U+20,U+A0,U+600-6FF,U+200C-200E,U+2010-2011,U+204F,U+2E41'),
    arabicFace(assets.arabicExtended, 'U+750-77F,U+870-8FF,U+FB50-FDFF,U+FE70-FEFC'),
  ].join('');
}

function fileStem(snapshot: TrackerShareSnapshot, format: TrackerShareFormat) {
  return `botola-pro-${snapshot.seasonStart}-round-${snapshot.selectedRound}-${snapshot.metric}-${snapshot.locale}-${format}`;
}

interface Artboard {
  width: number;
  height: number;
  margin: number;
  logo: number;
  titleY: number;
  titleSize: number;
  subtitleY: number;
  subtitleSize: number;
  seasonY: number;
  legendY: number;
  chartTop: number;
  chartBottom: number;
  textSize: number;
  changedNoteY: number | null;
  footerY: number;
}

function artboard(format: TrackerShareFormat): Artboard {
  const { width, height } = trackerShareFormats[format];
  if (format === 'landscape')
    return {
      width,
      height,
      margin: 54,
      logo: 45,
      titleY: 110,
      titleSize: 42,
      subtitleY: 146,
      subtitleSize: 27,
      seasonY: 177,
      legendY: 213,
      chartTop: 257,
      chartBottom: 519,
      textSize: 18,
      changedNoteY: null,
      footerY: 600,
    };
  const portrait = format !== 'square';
  return {
    width,
    height,
    margin: 68,
    logo: 61,
    titleY: portrait ? 173 : 150,
    titleSize: portrait ? 55 : 49,
    subtitleY: portrait ? 224 : 194,
    subtitleSize: 34,
    seasonY: portrait ? 268 : 234,
    legendY: portrait ? 331 : 288,
    chartTop: portrait ? 412 : 356,
    chartBottom: height - (portrait ? 235 : 204),
    textSize: 25,
    changedNoteY: height - (portrait ? 121 : 117),
    footerY: height - 46,
  };
}

function axis(snapshot: TrackerShareSnapshot, values: readonly number[]) {
  if (snapshot.metric === 'rank') {
    const last = Math.max(1, snapshot.rankCount);
    return {
      min: 1,
      max: last,
      ticks: Array.from({ length: last }, (_, index) => index + 1),
    };
  }
  if (!values.length) return { min: 0, max: 1, ticks: [] };
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const step = Math.max(1, Math.ceil((high - low) / 7));
  const min = Math.floor(low / step) * step;
  const max = Math.max(min + step, Math.ceil(high / step) * step);
  return {
    min,
    max,
    ticks: Array.from({ length: 1 + (max - min) / step }, (_, index) => min + index * step),
  };
}

const seriesDefaults = ['#006747', '#a71a32', '#334bc0'] as const;
const dashDefaults = ['', '14 8', '5 8'] as const;

function seriesColor(club: ShareClub, index: number) {
  return /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(club.color)
    ? club.color
    : seriesDefaults[index % seriesDefaults.length];
}

function seriesDash(club: ShareClub, index: number) {
  return club.dash && /^[\d. ,]+$/.test(club.dash)
    ? club.dash
    : dashDefaults[index % dashDefaults.length];
}

function dashAttribute(dash: string) {
  return dash ? ` stroke-dasharray="${xml(dash)}"` : '';
}

function trackerValue(snapshot: TrackerShareSnapshot, entry: SharePoint | undefined) {
  const value = snapshot.metric === 'rank' ? entry?.rank : entry?.points;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function renderTrackerShareSvg(
  snapshot: TrackerShareSnapshot,
  format: TrackerShareFormat,
  assets: ShareAssets,
) {
  const frame = artboard(format);
  const { height, width, margin, textSize } = frame;
  const copy = labels[snapshot.locale];
  const rtl = snapshot.locale === 'ar';
  const rtlTimeline = snapshot.rtlTimeline === true;
  const contentRight = width - margin;
  const start = rtl ? contentRight : margin;
  const rankLabelSpace = Math.round(textSize * 2);
  const left = rtlTimeline ? margin : margin + rankLabelSpace;
  const right = rtlTimeline ? contentRight - rankLabelSpace : contentRight;
  const chartWidth = right - left;
  const axisX = rtlTimeline ? right + 13 : left - 13;
  const chartHeight = frame.chartBottom - frame.chartTop;
  const cutoff = cutoffLine(snapshot);
  const localeDirection = rtl ? 'rtl' : 'ltr';
  const firstRound = trackerShareFirstRound(snapshot);
  const lastRound = snapshot.selectedRound;
  const roundCount = lastRound - firstRound + 1;
  const smoothRank = snapshot.metric === 'rank' && snapshot.smoothRank === true;
  const series = snapshot.clubs.map((club, i) => {
    const snapshots = new Map(club.snapshots.map((entry) => [entry.round, entry]));
    const values = Array.from({ length: roundCount }, (_, index) =>
      trackerValue(snapshot, snapshots.get(firstRound + index)),
    );
    return { club, values, color: seriesColor(club, i), dash: seriesDash(club, i) };
  });
  const values = series.flatMap((item) =>
    item.values.filter((value): value is number => value !== null),
  );
  const domain = axis(snapshot, values);
  const plotX = (round: number) => {
    if (roundCount === 1) return left + chartWidth / 2;
    const offset = ((round - firstRound) * chartWidth) / (roundCount - 1);
    return rtlTimeline ? right - offset : left + offset;
  };
  const plotY = (value: number) => {
    if (domain.min === domain.max) return frame.chartTop + chartHeight / 2;
    const fraction =
      snapshot.metric === 'rank'
        ? (value - domain.min) / (domain.max - domain.min)
        : (domain.max - value) / (domain.max - domain.min);
    return frame.chartTop + fraction * chartHeight;
  };
  const title = trackerShareDescription(snapshot);

  function text(
    textValue: string | number,
    x: number,
    y: number,
    options: {
      size?: number;
      weight?: number;
      color?: string;
      anchor?: 'start' | 'middle' | 'end';
      direction?: 'rtl' | 'ltr';
      maxWidth?: number;
    } = {},
  ) {
    const size = options.size ?? textSize;
    const compressed =
      options.maxWidth && [...String(textValue)].length * size * 0.72 > options.maxWidth;
    return `<text x="${x}" y="${y}" fill="${options.color ?? brand.ink}" font-size="${size}" font-weight="${options.weight ?? 400}" text-anchor="${options.anchor ?? 'start'}" direction="${options.direction ?? localeDirection}" unicode-bidi="embed"${compressed ? ` textLength="${options.maxWidth}" lengthAdjust="spacingAndGlyphs"` : ''}>${xml(textValue)}</text>`;
  }

  const wordmarkY = frame.logo + 17;
  const logo = `<image x="${margin}" y="15" width="${frame.logo}" height="${frame.logo}" href="${xml(assets.emblem)}"/>`;
  const wordmark = `<text x="${margin + frame.logo + 13}" y="${wordmarkY}" direction="ltr" font-family="TrackerLatin,Arial,sans-serif" font-size="${frame.logo * 0.67}" font-weight="700"><tspan fill="${brand.green}">Dima</tspan><tspan fill="${brand.red}">Score</tspan></text>`;
  const legendWidth = (width - 2 * margin) / Math.max(1, series.length);
  const legend = series
    .map(({ club, values: entries, color, dash }, index) => {
      const column = rtl ? series.length - 1 - index : index;
      const x = margin + legendWidth * column;
      const value = entries.at(-1) ?? '—';
      const legendLabel = `${club.name} · ${ltr(value)}`;
      const textX = rtl ? x + legendWidth - 17 : x + 9;
      return `${text(legendLabel, textX, frame.legendY, { size: textSize, weight: 700, maxWidth: legendWidth - 29 })}<path d="M${x + 9} ${frame.legendY + 13}h${legendWidth - 25}" fill="none" stroke="${color}" stroke-width="4"${dashAttribute(dash)}/>`;
    })
    .join('');
  const axisRows = domain.ticks
    .map((tick) => {
      const y = plotY(tick);
      return `<path d="M${left} ${y}H${right}" stroke="${brand.grid}"/>${text(tick, axisX, y + 6, { direction: 'ltr', anchor: rtlTimeline ? 'start' : 'end', size: textSize * 0.84, color: brand.muted })}`;
    })
    .join('');
  const tickStep = Math.max(1, Math.ceil(roundCount / 10));
  const xTicks = Array.from({ length: roundCount }, (_, index) => firstRound + index).filter(
    (round, index) =>
      round === lastRound ||
      (index % tickStep === 0 && (lastRound - round >= tickStep || roundCount < 4)),
  );
  const weekPrefix = { en: 'MW', fr: 'J', ar: '' }[snapshot.locale];
  const rounds = xTicks
    .map((round) =>
      text(weekPrefix + round, plotX(round), frame.chartBottom + textSize * 1.42, {
        direction: 'ltr',
        anchor: 'middle',
        size: textSize * 0.84,
        color: round === lastRound ? brand.green : brand.muted,
        weight: round === lastRound ? 700 : 400,
      }),
    )
    .join('');
  const tracks = series
    .map(({ club, values: entries, color, dash }) => {
      const points = entries.map((value, index) =>
        value === null ? null : ([plotX(firstRound + index), plotY(value)] as const),
      );
      const path = positionSegments(points)
        .map((segment) =>
          smoothRank
            ? smoothPositionPath(segment)
            : segment
                .map(([x, y], index) => `${index ? 'L' : 'M'} ${x.toFixed(2)} ${y.toFixed(2)}`)
                .join(' '),
        )
        .join(' ');
      const dots = points.map((point, index) => {
        if (!point) return '';
        const [x, y] = point;
        return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${index + 1 === roundCount ? 6 : 3.5}" fill="${color}" stroke="white" stroke-width="1.5"/>`;
      });
      return `<g data-club="${xml(club.id)}"><path d="${path}" fill="none" stroke="${color}" stroke-width="${format === 'landscape' ? 3.5 : 5}" stroke-linecap="round" stroke-linejoin="round"${dashAttribute(dash)}/>${dots.join('')}</g>`;
    })
    .join('');
  const footerSize = format === 'landscape' ? 17 : 24;
  return `<svg xmlns="http://www.w3.org/2000/svg" xml:lang="${snapshot.locale}" role="img" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<title>${xml(title)}</title><desc>${xml(`${cutoff} · ${copy.gap} · ${snapshot.sourceHref}`)}</desc>
<style>${exportFontStyle(assets)}</style>
<rect width="${width}" height="${height}" fill="white"/>
<path d="M0 0H${width}V8H0Z" fill="${brand.green}"/><path d="M${width * 0.84} 0H${width}V8H${width * 0.84}Z" fill="${brand.red}"/>
<g font-family="${rtl ? 'TrackerArabic,TrackerLatin' : 'TrackerLatin'},Arial,sans-serif">
${logo}${wordmark}
${snapshot.isDemo ? text(copy.demo, width - margin, wordmarkY, { size: textSize, color: brand.muted, anchor: rtl ? 'start' : 'end', weight: 700 }) : ''}
${text(copy.league, start, frame.titleY, { size: frame.titleSize, weight: 700 })}
${text(copy[snapshot.metric], start, frame.subtitleY, { size: frame.subtitleSize })}
${text(seasonLine(snapshot), start, frame.seasonY, { color: brand.muted })}
${legend}
${text(snapshot.metric === 'rank' ? copy.rankUnit : copy.pointsUnit, rtlTimeline ? right : left, frame.chartTop - 11, { direction: localeDirection, anchor: rtlTimeline === rtl ? 'start' : 'end', size: Math.round(textSize * 0.88), color: brand.muted })}
<rect x="${plotX(lastRound) - 10}" y="${frame.chartTop - 7}" width="20" height="${chartHeight + 14}" rx="9" fill="${brand.highlight}"/>
${axisRows}
${values.length ? tracks : text(copy.noValues, (left + right) / 2, frame.chartTop + chartHeight / 2, { anchor: 'middle', color: brand.muted, weight: 700 })}
${rounds}
${frame.changedNoteY ? text(copy.gap, start, frame.changedNoteY, { size: textSize * 0.83, color: brand.muted }) : ''}
<path d="M${margin} ${frame.footerY - 24}H${contentRight}" stroke="${brand.grid}"/>
${text('dimascore.ma', margin, frame.footerY, { direction: 'ltr', size: footerSize, color: brand.green, weight: 700 })}
${text(cutoff, contentRight, frame.footerY, { anchor: rtl ? 'start' : 'end', size: footerSize, color: brand.muted })}
</g>
</svg>`;
}

export function trackerShareDataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

const assetResponses = new Map<string, Promise<string>>();

function readShareAsset(path: string, mediaType: string) {
  const cached = assetResponses.get(path);
  if (cached) return cached;
  const response = fetch(path)
    .then(async (asset) => {
      if (!asset.ok) throw new Error(`Tracker share asset unavailable: ${path}`);
      const file = new Blob([await asset.arrayBuffer()], { type: mediaType });
      return trackerShareDataUrl(file);
    })
    .catch((error: unknown) => {
      assetResponses.delete(path);
      throw error;
    });
  assetResponses.set(path, response);
  return response;
}

export async function createTrackerShareSvg(
  snapshot: TrackerShareSnapshot,
  format: TrackerShareFormat,
) {
  const arabic = snapshot.locale === 'ar';
  const [emblem, latin, latinExtended, arabicCore, arabicExtended] = await Promise.all([
    readShareAsset('/dimascore-logo-small.svg', 'image/svg+xml'),
    readShareAsset('/fonts/ibm-plex-sans/latin.woff2', 'font/woff2'),
    readShareAsset('/fonts/ibm-plex-sans/latin-ext.woff2', 'font/woff2'),
    arabic
      ? readShareAsset('/fonts/noto-kufi-arabic/notokufiarabic-400-core.woff2', 'font/woff2')
      : undefined,
    arabic
      ? readShareAsset('/fonts/noto-kufi-arabic/notokufiarabic-400.woff2', 'font/woff2')
      : undefined,
  ]);
  const svg = renderTrackerShareSvg(snapshot, format, {
    emblem,
    latin,
    latinExtended,
    arabicCore,
    arabicExtended,
  });
  return new File([svg], fileStem(snapshot, format) + '.svg', { type: 'image/svg+xml' });
}

export async function createTrackerSharePng(
  svgUrl: string,
  snapshot: TrackerShareSnapshot,
  format: TrackerShareFormat,
) {
  const { width, height } = trackerShareFormats[format];
  const preview = new Image();
  preview.src = svgUrl;
  await preview.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Chart canvas unavailable.');
  context.drawImage(preview, 0, 0, width, height);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (image) => (image ? resolve(image) : reject(new Error('Chart PNG encoding failed.'))),
      'image/png',
    );
  });
  return new File([blob], fileStem(snapshot, format) + '.png', { type: 'image/png' });
}
