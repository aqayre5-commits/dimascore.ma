import { describe, expect, it } from 'vitest';
import {
  captureTrackerShareSnapshot,
  renderTrackerShareSvg,
  trackerShareChartData,
  trackerShareFormats,
  trackerShareImageAlt,
  type TrackerShareSnapshot,
} from '@/components/league/tracker/tracker-share-export';

const crest = 'data:image/png;base64,club-crest';
const assets = {
  crests: new Map([[42, crest]]),
  latin: 'data:font/woff2;base64,latin',
  latinExtended: 'data:font/woff2;base64,extended',
  arabicCore: 'data:font/woff2;base64,arabic',
};

function exampleSnapshot(): TrackerShareSnapshot {
  return {
    locale: 'fr',
    theme: 'light',
    season: '2026/27',
    seasonStart: 2026,
    metric: 'rank',
    selectedRound: 3,
    maxRound: 4,
    rankCount: 16,
    cutoff: '2026-12-11',
    sourceHref: '/fr/football/morocco/botola-pro/tracker?season=2026',
    comparisonHref: '/fr/football/morocco/botola-pro/tracker?season=2026&chartRound=3',
    clubs: [
      {
        id: 42,
        name: 'Raja & Précision',
        snapshots: [
          { round: 1, rank: 2, points: 7, played: 3 },
          { round: 2, rank: null, points: null, played: null },
          { round: 3, rank: 1, points: 12, played: 4 },
          { round: 4, rank: 3, points: 123, played: 5 },
        ],
      },
    ],
  };
}

function clubTrack(svg: string) {
  const series = svg.match(/<g\b[^>]*data-club="42"[^>]*>([\s\S]*?)<\/g>/)?.[1] ?? '';
  return series.match(/<path\b[^>]*\sd="([^"]+)"/)?.[1] ?? '';
}

describe('Tracker social sharing', () => {
  it('freezes a fresh snapshot with its theme and comparison link', () => {
    const original = exampleSnapshot();
    original.theme = 'dark';
    const comparisonHref = original.comparisonHref;
    const saved = captureTrackerShareSnapshot(original);
    expect(Object.isFrozen(saved.clubs[0].snapshots[0])).toBe(true);
    expect(saved.clubs[0].snapshots.map(({ round }) => round)).toEqual([1, 2, 3]);
    original.clubs[0].snapshots[0].rank = 12;
    original.theme = 'light';
    original.comparisonHref = '/fr/football/morocco/botola-pro/tracker?season=2026&chartRound=4';
    expect(saved.clubs[0].snapshots[0].rank).toBe(2);
    expect(saved.comparisonHref).toBe(comparisonHref);
    expect(saved.theme).toBe('dark');
  });

  it.each([
    { locale: 'ar', theme: 'light', background: '#f7f9f8', surface: '#ffffff', line: '#3853c8' },
    { locale: 'ar', theme: 'dark', background: '#131817', surface: '#1b2120', line: '#8ea3ff' },
    { locale: 'fr', theme: 'light', background: '#f7f9f8', surface: '#ffffff', line: '#3853c8' },
    { locale: 'fr', theme: 'dark', background: '#131817', surface: '#1b2120', line: '#8ea3ff' },
  ] as const)(
    'uses the same $theme chart composition for every $locale export format',
    ({ locale, theme, background, surface, line }) => {
      const snapshot = { ...exampleSnapshot(), locale, theme, isDemo: true };
      const formats = Object.keys(trackerShareFormats) as (keyof typeof trackerShareFormats)[];
      const compositions = formats.map((format) => {
        const svg = renderTrackerShareSvg(snapshot, format, assets);
        const { width, height } = trackerShareFormats[format];
        expect(svg).toContain(`width="${width}" height="${height}" viewBox=`);
        expect(svg).toContain(`<rect width="100%" height="100%" fill="${background}"/>`);
        expect(svg).toContain(`fill="${surface}" stroke="${line}"`);
        expect(svg).toContain(locale === 'ar' ? 'بيانات توضيحية' : 'Données illustratives');
        const chart = svg.match(/<svg\b[^>]*viewBox="0 0 1388 944"[^>]*>/);
        expect(chart?.[0]).toContain('preserveAspectRatio="xMidYMid meet"');
        const contentStart = (chart?.index ?? 0) + (chart?.[0].length ?? 0);
        const contentEnd = svg.lastIndexOf('</svg>', svg.lastIndexOf('</svg>') - 1);
        expect(contentEnd).toBeGreaterThan(contentStart);
        return svg.slice(contentStart, contentEnd);
      });
      expect(new Set(compositions).size).toBe(1);
    },
  );

  it('shows the club crest and keeps the club name in the accessible chart title', () => {
    const svg = renderTrackerShareSvg(exampleSnapshot(), 'portrait', assets);
    expect(svg).toContain('data-club-legend="42"');
    expect(svg).toContain(crest);
    expect(svg).toMatch(/<title\b[^>]*>[^<]*Raja &amp; Précision/);
    const labels = [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(([, label]) => label);
    expect(labels.some((label) => label.includes('Classement de la Botola Pro'))).toBe(true);
    expect(labels.some((label) => label.includes('Raja &amp; Précision'))).toBe(false);
    expect(labels).not.toContain('Botola Pro');
  });

  it.each([
    ['ar', 'الجولة', 'تطور الترتيب', 'لا تتوفر بيانات', 'البيانات حتى'],
    ['fr', 'Journée', 'Évolution du classement', 'Données indisponibles', 'Données au'],
    ['en', 'Matchweek', 'Standings progression', 'Data unavailable', 'Data through'],
  ] as const)(
    'localizes the %s data table and exports its observed rounds and gaps',
    (locale, round, metric, missing, cutoff) => {
      const snapshot = { ...exampleSnapshot(), locale };
      const data = trackerShareChartData(snapshot);
      expect(data).toMatchObject({ rounds: [1, 2, 3], roundLabel: round, missing, metric });
      expect(data.series[0].values).toEqual([2, null, 1]);
      expect(trackerShareImageAlt(snapshot)).toContain(cutoff);

      const svg = renderTrackerShareSvg(snapshot, 'portrait', assets);
      expect(svg).toContain(`xml:lang="${locale}"`);
      expect(svg).toContain('aria-labelledby="tracker-export-title"');
      expect(svg).toContain('aria-describedby="tracker-export-description"');
      const description = svg
        .match(/<desc id="tracker-export-description">([^<]*)<\/desc>/)?.[1]
        .replace(/[\u2066\u2069]/gu, '');
      expect(description).toContain(cutoff);
      expect(description).toContain('Raja &amp; Précision');
      expect(description).toContain(`${round} 1 · 2. ${round} 2 · ${missing}. ${round} 3 · 1.`);
      expect(description).not.toContain(`${round} 4`);
    },
  );

  it('matches the selected points window and distinguishes zero from an absent observation', () => {
    const snapshot = {
      ...exampleSnapshot(),
      metric: 'points' as const,
      firstRound: 2,
      selectedRound: 4,
    };
    snapshot.clubs[0].snapshots = [
      { round: 1, rank: 2, points: 6, played: 1 },
      { round: 2, rank: 1, points: 0, played: 2 },
      { round: 4, rank: 3, points: 4, played: 4 },
    ];
    const data = trackerShareChartData(snapshot);
    expect(data.rounds).toEqual([2, 3, 4]);
    expect(data.series[0].values).toEqual([0, null, 4]);
    expect(data.metric).toBe('Points cumulés');
    const svg = renderTrackerShareSvg(snapshot, 'square', assets);
    expect(svg.replace(/[\u2066\u2069]/gu, '')).toContain(
      'Journée 2 · 0. Journée 3 · Données indisponibles. Journée 4 · 4.',
    );
  });

  it('keeps gaps, the full rank scale and the selected endpoint', () => {
    const svg = renderTrackerShareSvg(exampleSnapshot(), 'portrait', assets);
    const curve = clubTrack(svg);
    expect(curve.match(/M/g)).toHaveLength(2);
    expect(curve).not.toContain('L');
    expect(svg).toMatch(/>16(?:<\/tspan>)?<\/text>/);
    expect(svg).toContain('1–3');
    expect(svg).not.toContain('1–4');
    expect(svg).not.toContain('Données illustratives');
  });

  it('uses recorded point totals and never draws future rounds or unknown points', () => {
    const svg = renderTrackerShareSvg({ ...exampleSnapshot(), metric: 'points' }, 'story', assets);
    expect(svg).toContain('Points cumulés');
    expect(svg).toContain('>12</text>');
    expect(svg).not.toContain('>123</text>');
    expect(svg).not.toContain('>J4</text>');
    const missing = renderTrackerShareSvg(
      { ...exampleSnapshot(), metric: 'points', clubs: [] },
      'square',
      assets,
    );
    expect(missing).toContain('Données indisponibles');
  });

  it('crops a smooth Arabic timeline, preserving its gaps and direction', () => {
    const snapshot = exampleSnapshot();
    Object.assign(snapshot, {
      locale: 'ar',
      firstRound: 2,
      selectedRound: 6,
      maxRound: 7,
      rtlTimeline: true,
    });
    snapshot.clubs = [
      {
        ...snapshot.clubs[0],
        name: 'الرجاء الرياضي',
        snapshots: [8, 2, 1, null, 4, 5, 15].map((rank, index) => ({
          round: index + 1,
          rank,
          points: null,
          played: null,
        })),
      },
    ];

    const captured = captureTrackerShareSnapshot(snapshot);
    expect(captured.clubs[0].snapshots.map(({ round }) => round)).toEqual([2, 3, 4, 5, 6]);
    const svg = renderTrackerShareSvg(snapshot, 'portrait', assets);
    const curve = clubTrack(svg);
    const segments = curve.split(/(?=M)/);
    expect(segments).toHaveLength(2);
    expect(curve.match(/C/g)).toHaveLength(2);
    const pointMoves = [
      ...curve.matchAll(
        /([MC])\s*(-?[\d.]+)\s+(-?[\d.]+)(?:\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+))?/g,
      ),
    ];
    const xCoordinates = pointMoves.map(([, type, start, , , , end]) =>
      Number(type === 'M' ? start : end),
    );
    expect(xCoordinates).toHaveLength(4);
    expect(xCoordinates).toEqual([...xCoordinates].sort((a, b) => b - a));
    expect(svg).toContain('2–6');
    expect(svg).not.toContain('1–6');

    const clamped = captureTrackerShareSnapshot({ ...snapshot, firstRound: 100 });
    expect(clamped.clubs[0].snapshots.map(({ round }) => round)).toEqual([6]);
  });
});
