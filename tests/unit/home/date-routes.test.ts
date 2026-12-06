import { describe, expect, it } from 'vitest';
import {
  canShowHomeDate,
  homeDateHref,
  isHomeDateIndexable,
  isHomeDateKey,
} from '@/lib/home/date-routes';

describe('dated home fixture routes', () => {
  const today = '2026-12-06';

  it('only accepts real YYYY-MM-DD values', () => {
    expect(isHomeDateKey('2024-02-29')).toBe(true);
    for (const date of ['2023-02-29', '2026-12-6', '2026-13-01', '2026-12-06/extra']) {
      expect(isHomeDateKey(date)).toBe(false);
    }
  });

  it('preserves historical bookmarks, limits the future and indexes recent populated days', () => {
    expect(canShowHomeDate('2024-07-12', today)).toBe(true);
    expect(canShowHomeDate('2026-12-20', today)).toBe(true);
    expect(canShowHomeDate('2026-12-21', today)).toBe(false);
    expect(isHomeDateIndexable('2026-11-22', today, true)).toBe(true);
    expect(isHomeDateIndexable('2026-11-21', today, true)).toBe(false);
    expect(isHomeDateIndexable('2026-12-07', today, false)).toBe(false);
    expect(isHomeDateIndexable(today, today, true)).toBe(false);
    expect(homeDateHref('ar', '2026-12-07')).toBe('/ar/matches/2026-12-07');
  });
});
