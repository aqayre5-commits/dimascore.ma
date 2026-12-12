import { describe, expect, it } from 'vitest';
import {
  captureTrackerShareSnapshot,
  renderTrackerShareSvg,
  trackerShareFormats,
  type TrackerShareSnapshot,
} from '@/components/league/tracker/tracker-share-export';

const assets = {
  emblem: 'data:image/svg+xml;base64,emblem',
  latin: 'data:font/woff2;base64,latin',
  latinExtended: 'data:font/woff2;base64,extended',
  arabicCore: 'data:font/woff2;base64,arabic',
};

function exampleSnapshot(): TrackerShareSnapshot {
  return {
    locale: 'fr',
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
        color: '#006747',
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

describe('Tracker social sharing', () => {
  it('freezes a fresh snapshot at the selected round', () => {
    const original = exampleSnapshot();
    const saved = captureTrackerShareSnapshot(original);
    expect(Object.isFrozen(saved.clubs[0].snapshots[0])).toBe(true);
    expect(saved.clubs[0].snapshots.map(({ round }) => round)).toEqual([1, 2, 3]);
    original.clubs[0].snapshots[0].rank = 12;
    expect(saved.clubs[0].snapshots[0].rank).toBe(2);
    expect(saved.comparisonHref).toBe(original.comparisonHref);
  });

  it.each(Object.entries(trackerShareFormats))(
    'renders the %s artboard in French and Arabic',
    (format, preset) => {
      for (const locale of ['fr', 'ar'] as const) {
        const snapshot = { ...exampleSnapshot(), locale, isDemo: true };
        const svg = renderTrackerShareSvg(
          snapshot,
          format as keyof typeof trackerShareFormats,
          assets,
        );
        expect(svg).toContain(`width="${preset.width}" height="${preset.height}" viewBox=`);
        expect(svg).toContain(assets.emblem);
        expect(svg).toContain('Raja &amp; Précision');
        expect(svg).toContain('>Dima</tspan><tspan fill="#cd1225">Score</tspan>');
        expect(svg).toContain(locale === 'ar' ? 'بيانات توضيحية' : 'Données illustratives');
        expect(svg).toContain('direction="ltr"');
      }
    },
  );

  it('keeps gaps, the full rank scale and the selected endpoint', () => {
    const svg = renderTrackerShareSvg(exampleSnapshot(), 'portrait', assets);
    const series = svg.match(/data-club="42"><path d="([^"]+)"/)?.[1];
    const circles = svg.match(/data-club="42"[^\n]+/)?.[0].match(/<circle/g);
    expect(series?.match(/M /g)).toHaveLength(2);
    expect(series).not.toContain('L ');
    expect(circles).toHaveLength(2);
    expect(svg).toContain('>16</text>');
    expect(svg).toContain('>J3</text>');
    expect(svg).not.toContain('>J4</text>');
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
      smoothRank: true,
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
    const track = svg.match(/data-club="42"[^\n]+/)?.[0] ?? '';
    const curve = track.match(/<path d="([^"]+)"/)?.[1] ?? '';
    const dots = [...track.matchAll(/<circle cx="([\d.]+)"/g)].map(([, x]) => Number(x));
    expect(curve.match(/M/g)).toHaveLength(2);
    expect(curve.match(/C/g)).toHaveLength(2);
    expect(dots).toHaveLength(4);
    expect(dots).toEqual([...dots].sort((a, b) => b - a));
    expect(svg).toContain('2–6');
    expect(svg).not.toContain('1–6');

    const clamped = captureTrackerShareSnapshot({ ...snapshot, firstRound: 100 });
    expect(clamped.clubs[0].snapshots.map(({ round }) => round)).toEqual([6]);
  });
});
