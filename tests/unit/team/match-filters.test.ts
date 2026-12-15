import { describe, expect, it } from 'vitest';
import {
  filterTeamMatches,
  resolveTeamMatchFilters,
  teamMatchFilterHref,
} from '@/lib/team/match-filters';

const fixtures = [
  { competitionId: 200, seasonYear: 2025 },
  { competitionId: 200, seasonYear: 2026 },
  { competitionId: 20, seasonYear: 2026 },
];

describe('club match links', () => {
  it('round-trips a specific competition and season on a published club matches path', () => {
    const path = '/ar/team/morocco/raja-casablanca-976/matches';
    const filters = { competition: 20, season: 2026 };
    const href = teamMatchFilterHref(path, filters);
    expect(href).toBe(path + '?competition=20&season=2026');
    expect(
      resolveTeamMatchFilters(fixtures, new URL(href, 'https://dimascore.ma').searchParams),
    ).toEqual(filters);
    expect(resolveTeamMatchFilters(fixtures, { competition: '20', season: '2026' })).toEqual(
      filters,
    );
    expect(teamMatchFilterHref(path, {})).toBe(path);
  });

  it('keeps competition and season aligned when filtering the fixture list', () => {
    const filters = resolveTeamMatchFilters(fixtures, { competition: '200', season: '2025' });
    expect(filterTeamMatches(fixtures, filters)).toEqual([fixtures[0]]);
    expect(filterTeamMatches(fixtures, { competition: 20 })).toEqual([fixtures[2]]);
    expect(filterTeamMatches(fixtures, {})).toBe(fixtures);
  });

  it.each([
    'competition=21&season=2026',
    'competition=20&season=2025',
    'competition=20&season=',
    'competition=20&season=2026&season=2025',
    'competition=20&competition=200',
    'competition=2e1',
    'season=2026',
  ])('falls back to all club matches for an unsupported selection (%s)', (query) => {
    expect(resolveTeamMatchFilters(fixtures, new URLSearchParams(query))).toEqual({});
  });
});
