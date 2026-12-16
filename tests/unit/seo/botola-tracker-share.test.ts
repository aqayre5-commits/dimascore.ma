import { describe, expect, it, vi } from 'vitest';
import type { TrackerEdition } from '@/lib/competitions/standings-tracker';
import { getStandingsTrackerEdition } from '@/lib/competitions/standings-tracker-data';
import { BASE_URL } from '@/lib/constants/site';
import { getBotolaTrackerShare } from '@/lib/og/botola-tracker-share';
import { botolaTrackerPath } from '@/lib/seo/botola-tracker-paths';

vi.mock('@/lib/competitions/standings-tracker-data', () => ({
  getStandingsTrackerEdition: vi.fn(),
}));

const edition: TrackerEdition = {
  teams: [
    { id: 1, name: 'Wydad AC', logo: null },
    { id: 2, name: 'Raja CA', logo: null },
  ],
  weeks: [1, 10, 11].map((number) => ({
    number,
    cutoff: '2026-12-13',
    results: [],
    rows: [1, 2].map((teamId) => ({
      teamId,
      rank: teamId,
      played: number,
      points: number,
      goalDifference: 0,
      previousRank: null,
    })),
  })),
};

describe('Botola Pro comparison share images', () => {
  it.each(['ar', 'fr', 'en'] as const)(
    'encodes the selected clubs and observed range in %s',
    async (locale) => {
      vi.mocked(getStandingsTrackerEdition).mockResolvedValue(edition);
      const share = await getBotolaTrackerShare(locale, 2026, {
        chartClubs: '2,1',
        chartRound: '10',
      });
      expect(share?.url).toBe(
        new URL(
          botolaTrackerPath(locale, 2026) + '&chartClubs=2%2C1&chartMetric=rank&chartRound=10',
          BASE_URL,
        ).href,
      );
      expect(share?.snapshot.firstRound).toBe(3);
      expect(share?.snapshot.selectedRound).toBe(10);
      expect(share?.snapshot.clubs.map(({ id }) => id)).toEqual([2, 1]);
      expect(share?.image.alt).toContain('Raja CA, Wydad AC');
      const image = new URL(share!.image.url);
      expect(image.searchParams.get('locale')).toBe(locale);
      expect(image.searchParams.get('chartRound')).toBe('10');
    },
  );

  it('retains the ordinary season preview and skips unobserved rounds', async () => {
    vi.mocked(getStandingsTrackerEdition).mockResolvedValue(edition);
    expect(await getBotolaTrackerShare('en', 2026, {})).toBeNull();
    expect(
      await getBotolaTrackerShare('en', 2026, { chartClubs: '2', chartRound: '9' }),
    ).toBeNull();
  });
});
