import { describe, expect, it, vi } from 'vitest';
import {
  moroccoCompetitionHref,
  moroccoDirectoryDay,
  moroccoRanking,
  moroccoSquadIds,
  moroccoTeamCategory,
} from '@/lib/directory/morocco';

vi.mock('@/lib/db/client', () => ({ db: {} }));

describe('Morocco national team directory', () => {
  const senior = { id: 31, countryCode: 'MA', isNational: true };
  const youth = { id: 700, countryCode: 'MA', isNational: true };
  const domesticClub = { id: 968, countryCode: 'MA', isNational: false };
  const foreign = { id: 2, countryCode: 'FR', isNational: true };

  it('requires persisted national participation on either side', () => {
    expect(moroccoSquadIds(senior, foreign)).toEqual([senior.id]);
    expect(moroccoSquadIds(foreign, youth)).toEqual([youth.id]);
    expect(moroccoSquadIds(domesticClub, foreign)).toEqual([]);
    expect(moroccoSquadIds(null, foreign)).toEqual([]);
    expect(moroccoSquadIds({ ...senior, countryCode: 'ma' }, foreign)).toEqual([]);
    expect(moroccoSquadIds(senior, senior)).toEqual([senior.id]);
  });

  it('preserves recorded youth and gender metadata and labels explicit Olympic and home-based sides', () => {
    const existing = {
      englishName: 'Morocco',
      nationalCategory: null,
      isWomen: null,
      ageGroup: null,
    };
    expect(
      moroccoTeamCategory({
        ...existing,
        nationalCategory: 'women',
        ageGroup: 20,
      }),
    ).toEqual({ category: 'youth', isWomen: true, ageGroup: 20 });
    expect(moroccoTeamCategory({ ...existing, englishName: 'Morocco U17 W' })).toEqual({
      category: 'youth',
      isWomen: true,
      ageGroup: 17,
    });
    expect(moroccoTeamCategory({ ...existing, englishName: 'Morocco U23' }).category).toBe(
      'olympic',
    );
    expect(moroccoTeamCategory({ ...existing, englishName: 'Morocco A′' }).category).toBe(
      'home-based',
    );
  });

  it('accepts only real calendar days for the archive filter', () => {
    expect(moroccoDirectoryDay('2024-02-29')).toBe('2024-02-29');
    expect(moroccoDirectoryDay('2025-02-29')).toBeUndefined();
    expect(moroccoDirectoryDay('2026-11-31')).toBeUndefined();
    expect(moroccoDirectoryDay('2026-11-29T00:00:00Z')).toBeUndefined();
  });

  it('links confirmed archived editions and skips absent or unregistered routes', () => {
    const snapshot = {
      currentSeasonYear: 2026,
      availableSeasons: [
        { year: 2022, isCurrent: false, fixtureCount: 1 },
        { year: 2026, isCurrent: true, fixtureCount: 1 },
      ],
    };
    expect(moroccoCompetitionHref('en', 1, 2022, snapshot)).toBe(
      '/en/competitions/world-cup-2026/2022',
    );
    expect(moroccoCompetitionHref('fr', 1, 2022, snapshot)).toBe(
      '/fr/competitions/world-cup-2026/2022',
    );
    expect(moroccoCompetitionHref('en', 1, 2023, snapshot)).toBeNull();
    expect(moroccoCompetitionHref('en', 999_999, 2022, snapshot)).toBeNull();
  });

  it('uses a dated FIFA snapshot until the next official update is due', () => {
    expect(moroccoRanking(Date.parse('2026-08-01T12:00:00Z'))).toMatchObject({
      rank: 6,
      publishedAt: '2026-07-20',
    });
    expect(moroccoRanking(Date.parse('2026-07-18T12:00:00Z'))).toBeNull();
    expect(moroccoRanking(Date.parse('2026-10-07T12:00:00Z'))).toBeNull();
  });
});
