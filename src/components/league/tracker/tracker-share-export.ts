import { logoInitials } from '@/lib/logos/initials';
import { positionSegments, smoothPositionPath } from './position-history-model';
import { loadTrackerShareCrests } from './tracker-share-crests';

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
  color?: string;
  dash?: string;
  snapshots: readonly SharePoint[];
}

export interface TrackerShareSnapshot {
  locale: 'ar' | 'fr' | 'en';
  theme: 'light' | 'dark';
  season: string;
  seasonStart: number;
  metric: 'rank' | 'points';
  selectedRound: number;
  firstRound?: number;
  rtlTimeline?: boolean;
  maxRound: number;
  rankCount: number;
  cutoff: string;
  clubs: readonly ShareClub[];
  sourceHref: string;
  comparisonHref: string;
  isDemo?: boolean;
}

const brands = {
  light: {
    background: '#f7f9f8',
    surface: '#ffffff',
    ink: '#15201b',
    muted: '#4f5e55',
    border: '#a6b6ad',
    grid: '#e0e9e3',
  },
  dark: {
    background: '#131817',
    surface: '#1b2120',
    ink: '#f0f3f1',
    muted: '#afbab5',
    border: '#67746d',
    grid: '#404946',
  },
} as const;

const labels = {
  ar: {
    league: 'البطولة الاحترافية',
    rank: 'تطور الترتيب',
    chartTitle: 'تطور ترتيب البطولة الاحترافية',
    points: 'مجموع النقاط',
    roundAxis: 'الجولة',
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
    chartTitle: 'Classement de la Botola Pro',
    points: 'Points cumulés',
    roundAxis: 'Journée',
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
    chartTitle: 'Botola Pro Standings Tracker',
    points: 'Cumulative points',
    roundAxis: 'Matchweek',
    noValues: 'Data unavailable',
    demo: 'Illustrative data',
    gap: 'Breaks indicate missing data',
    season: 'Season',
    range: 'Matchweeks',
    cutoff: 'Data through',
    unknownCutoff: 'Data date unavailable',
  },
} as const;

function trackerShareFirstRound(
  snapshot: Pick<TrackerShareSnapshot, 'firstRound' | 'selectedRound'>,
) {
  const firstRound = snapshot.firstRound ?? 1;
  if (!Number.isSafeInteger(firstRound)) return 1;
  return Math.max(1, Math.min(firstRound, snapshot.selectedRound));
}

/** Each dialog opening retains the comparison and page theme shown at that instant. */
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

function seasonLine(
  snapshot: Pick<TrackerShareSnapshot, 'locale' | 'season' | 'firstRound' | 'selectedRound'>,
) {
  const copy = labels[snapshot.locale];
  const firstRound = trackerShareFirstRound(snapshot);
  const range =
    snapshot.selectedRound === firstRound
      ? String(firstRound)
      : `${firstRound}–${snapshot.selectedRound}`;
  return `${copy.season} ${ltr(snapshot.season)} · ${copy.range} ${ltr(range)}`;
}

export function trackerShareDescription(
  snapshot: Pick<
    TrackerShareSnapshot,
    'locale' | 'season' | 'metric' | 'firstRound' | 'selectedRound' | 'clubs'
  >,
) {
  const copy = labels[snapshot.locale];
  return `${copy.league} · ${copy[snapshot.metric]} · ${seasonLine(snapshot)} · ${snapshot.clubs.map(({ name }) => name).join(', ')}`;
}

export function trackerShareImageAlt(snapshot: TrackerShareSnapshot) {
  return `${trackerShareDescription(snapshot)} · ${cutoffLine(snapshot)}`;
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
  flag?: string;
  crests?: ReadonlyMap<number, string>;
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

// Keep the chart card at its reference proportions inside every output frame.
const artboard = { width: 1388, height: 944, top: 252, bottom: 798 } as const;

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

const seriesDefaults = {
  light: ['#3853c8', '#b86100', '#873ba2', '#007354'],
  dark: ['#8ea3ff', '#ff9f43', '#ad70ca', '#71dbab'],
} as const;
const dashDefaults = ['', '17 7', '5 9', '16 7 2 7'] as const;

function seriesColor(club: ShareClub, index: number, theme: TrackerShareSnapshot['theme']) {
  const colors = seriesDefaults[theme];
  return club.color && /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(club.color)
    ? club.color
    : colors[index % colors.length];
}

function seriesDash(club: ShareClub, index: number) {
  return club.dash !== undefined && /^[\d. ,]*$/.test(club.dash)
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

export function trackerShareChartData(snapshot: TrackerShareSnapshot) {
  const copy = labels[snapshot.locale];
  const firstRound = trackerShareFirstRound(snapshot);
  const rounds = Array.from(
    { length: snapshot.selectedRound - firstRound + 1 },
    (_, index) => firstRound + index,
  );
  const series = snapshot.clubs.map((club) => {
    const entries = new Map(club.snapshots.map((entry) => [entry.round, entry]));
    return {
      club,
      values: rounds.map((round) => trackerValue(snapshot, entries.get(round))),
    };
  });
  return {
    rounds,
    series,
    metric: copy[snapshot.metric],
    roundLabel: copy.roundAxis,
    missing: copy.noValues,
  };
}

function seriesMarker(
  x: number,
  y: number,
  radius: number,
  color: string,
  index: number,
  surface: string,
) {
  const paint = `fill="${surface}" stroke="${color}" stroke-width="${radius * 0.42}" stroke-linejoin="round"`;
  switch (index) {
    case 1:
      return `<rect x="${x - radius * 0.8}" y="${y - radius * 0.8}" width="${radius * 1.6}" height="${radius * 1.6}" rx="1.5" ${paint}/>`;
    case 2:
      return `<path d="M${x} ${y - radius}l${radius} ${radius * 1.8}h-${radius * 2}Z" ${paint}/>`;
    case 3:
      return `<path d="M${x} ${y - radius}l${radius} ${radius}l-${radius} ${radius}l-${radius} -${radius}Z" ${paint}/>`;
    default:
      return `<circle cx="${x}" cy="${y}" r="${radius}" ${paint}/>`;
  }
}

export function renderTrackerShareSvg(
  snapshot: TrackerShareSnapshot,
  format: TrackerShareFormat,
  assets: ShareAssets,
) {
  const output = trackerShareFormats[format];
  const brand = brands[snapshot.theme];
  const { width, height, top, bottom } = artboard;
  const copy = labels[snapshot.locale];
  const rtl = snapshot.locale === 'ar';
  const rtlTimeline = snapshot.rtlTimeline ?? rtl;
  const left = rtlTimeline ? 80 : 101;
  const right = rtlTimeline ? width - 101 : width - 80;
  const axisX = rtlTimeline ? right + 17 : left - 17;
  const firstRound = trackerShareFirstRound(snapshot);
  const lastRound = snapshot.selectedRound;
  const chartData = trackerShareChartData(snapshot);
  const roundCount = chartData.rounds.length;
  const series = chartData.series.map(({ club, values }, index) => ({
    club,
    values,
    color: seriesColor(club, index, snapshot.theme),
    dash: seriesDash(club, index),
  }));
  const values = series.flatMap((item) =>
    item.values.filter((value): value is number => value !== null),
  );
  const domain = axis(snapshot, values);
  const plotX = (round: number) => {
    if (roundCount === 1) return (left + right) / 2;
    const offset = ((round - firstRound) * (right - left)) / (roundCount - 1);
    return rtlTimeline ? right - offset : left + offset;
  };
  const plotY = (value: number) => {
    if (domain.min === domain.max) return (top + bottom) / 2;
    const offset = ((value - domain.min) * (bottom - top)) / (domain.max - domain.min);
    return snapshot.metric === 'rank' ? top + offset : bottom - offset;
  };

  function label(
    value: string | number,
    x: number,
    y: number,
    anchor: 'start' | 'middle' | 'end' = 'start',
    direction: 'ltr' | 'rtl' = 'ltr',
  ) {
    return `<text x="${x}" y="${y}" text-anchor="${anchor}" direction="${direction}" unicode-bidi="embed">${xml(value)}</text>`;
  }

  const heading = snapshot.metric === 'rank' ? copy.chartTitle : copy.points;
  const title = `${heading} ${ltr(snapshot.season)} | ${ltr('DimaScore')}`;
  const titleX = rtl ? width - 50 : 50;
  const titleWidth =
    snapshot.metric === 'rank' ? { ar: 1085, fr: 978, en: 1040 }[snapshot.locale] : 825;
  const flagX = rtl ? titleX - titleWidth - 71 : titleX + titleWidth + 16;
  const titleMarkup = `<text x="${titleX}" y="101" font-size="46" font-weight="400" textLength="${titleWidth}" lengthAdjust="spacingAndGlyphs" direction="${rtl ? 'rtl' : 'ltr'}" unicode-bidi="embed">${xml(title)}</text>`;
  const flag = assets.flag
    ? `<image x="${flagX}" y="67" width="55" height="37" clip-path="url(#morocco-flag)" href="${xml(assets.flag)}"/>`
    : '';
  const legend = series
    .map(({ club, color, dash }, index) => {
      const x = rtl ? width - 50 - index * 129 : 50 + index * 129;
      const direction = rtl ? -1 : 1;
      const lineEndX = x + 54 * direction;
      const crestX = x + 85 * direction;
      const crest = assets.crests?.get(club.id);
      const initials = logoInitials({ name: club.name, locale: snapshot.locale }).initials;
      const crestMarkup = crest
        ? `<image x="${crestX - 21}" y="143" width="42" height="42" href="${xml(crest)}"/>`
        : `<circle cx="${crestX}" cy="164" r="19" fill="${brand.background}" stroke="${color}"/><g font-size="14">${label(initials, crestX, 170, 'middle', rtl ? 'rtl' : 'ltr')}</g>`;
      return `<g data-club-legend="${club.id}"><title>${xml(club.name)}</title><path d="M${x} 164H${lineEndX}" stroke="${color}" stroke-width="4" stroke-linecap="round"${dashAttribute(dash)}/>${seriesMarker(x + 27 * direction, 164, 5, color, index, brand.surface)}${crestMarkup}</g>`;
    })
    .join('');
  const axisRows = domain.ticks
    .filter(
      (value) =>
        snapshot.metric !== 'rank' || value === 1 || value % 2 === 0 || value === domain.max,
    )
    .map((value) => {
      const y = plotY(value);
      return `<path d="M${left} ${y}H${right}" stroke="${brand.grid}" stroke-width="2"/>${label(value, axisX, y + 9, rtlTimeline ? 'start' : 'end')}`;
    })
    .join('');
  const step = Math.max(1, Math.ceil(roundCount / 14));
  const xTicks = Array.from({ length: roundCount }, (_, index) => firstRound + index).filter(
    (round, index) => round === lastRound || (index % step === 0 && lastRound - round >= step),
  );
  const rounds = xTicks
    .map((round) => {
      const x = plotX(round);
      return `<path d="M${x} ${bottom}v12" stroke="${brand.border}" stroke-width="2"/>${label(round, x, bottom + 46, 'middle')}`;
    })
    .join('');
  const tracks = series
    .map(({ club, values: entries, color, dash }, index) => {
      const points = entries.map((value, offset) =>
        value === null ? null : ([plotX(firstRound + offset), plotY(value)] as const),
      );
      const segments = positionSegments(points);
      const path = segments
        .map((segment) =>
          snapshot.metric === 'rank'
            ? smoothPositionPath(segment)
            : segment
                .map(([x, y], offset) => `${offset ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`)
                .join(' '),
        )
        .join(' ');
      const markers = segments
        .flatMap((segment, offset) =>
          segment.length === 1 || offset === segments.length - 1 ? segment.slice(-1) : [],
        )
        .map(([x, y]) => seriesMarker(x, y, 9, color, index, brand.surface))
        .join('');
      return `<g data-club="${club.id}"><path d="${path}" fill="none" stroke="${color}" stroke-width="${index === 0 ? 6 : 5.5}" stroke-linecap="round" stroke-linejoin="round"${dashAttribute(dash)}/>${markers}</g>`;
    })
    .join('');
  const progression = series.map(({ club, values }) => {
    const entries = chartData.rounds.map((round, index) => {
      const value = values[index];
      return `${copy.roundAxis} ${ltr(round)} · ${value === null ? copy.noValues : ltr(value)}`;
    });
    return `${club.name}. ${entries.join('. ')}.`;
  });
  const description = [
    cutoffLine(snapshot),
    snapshot.isDemo ? copy.demo : '',
    copy.gap,
    ...progression,
    progression.length ? '' : copy.noValues,
    snapshot.sourceHref,
  ]
    .filter(Boolean)
    .join(' · ');
  return `<svg xmlns="http://www.w3.org/2000/svg" xml:lang="${snapshot.locale}" role="img" aria-labelledby="tracker-export-title" aria-describedby="tracker-export-description" width="${output.width}" height="${output.height}" viewBox="0 0 ${output.width} ${output.height}">
<title id="tracker-export-title">${xml(trackerShareDescription(snapshot))}</title><desc id="tracker-export-description">${xml(description)}</desc>
<rect width="100%" height="100%" fill="${brand.background}"/>
<svg width="100%" height="100%" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet">
<style>${exportFontStyle(assets)}</style>
<defs><clipPath id="morocco-flag"><rect x="${flagX}" y="67" width="55" height="37" rx="4"/></clipPath></defs>
<rect x="16" y="26" width="${width - 42}" height="${height - 47}" rx="16" fill="${brand.surface}" stroke="${brand.border}" stroke-width="2"/>
<g font-family="${rtl ? 'TrackerArabic,TrackerLatin' : 'TrackerLatin'},Arial,sans-serif" font-size="28" fill="${brand.ink}">
${titleMarkup}${flag}
${legend}
<g fill="${brand.muted}">
${axisRows}
<path d="M${left} ${bottom}H${right}" stroke="${brand.border}" stroke-width="2"/>
${rounds}
${label(copy.roundAxis, (left + right) / 2, 884, 'middle', rtl ? 'rtl' : 'ltr')}
${snapshot.isDemo ? label(copy.demo, rtl ? 52 : width - 52, 884, 'end', rtl ? 'rtl' : 'ltr') : ''}
</g>
${values.length ? tracks : label(copy.noValues, (left + right) / 2, (top + bottom) / 2, 'middle', rtl ? 'rtl' : 'ltr')}
</g>
</svg>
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
  const [flag, crests, latin, latinExtended, arabicCore, arabicExtended] = await Promise.all([
    readShareAsset('/flags/ma.svg', 'image/svg+xml'),
    loadTrackerShareCrests(snapshot.clubs.map(({ id }) => id)),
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
    flag,
    crests,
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
