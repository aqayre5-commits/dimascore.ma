import { describe, expect, it, vi } from 'vitest';
import { CHAMPIONS_LEAGUE_ID } from '@/lib/seo/champions-league-link-urls';
import { hasChampionsLeagueSectionData } from '@/lib/seo/champions-league-section-data';
import {
  championsLeagueSectionCopy,
  isChampionsLeagueSection,
  type ChampionsLeagueSection,
} from '@/lib/seo/champions-league-sections';

const { execute } = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock('@/lib/db/client', () => ({ db: { execute } }));

const id = CHAMPIONS_LEAGUE_ID;

describe('dedicated Champions League sections', () => {
  it('keeps only the two requested sections specific to the Champions League', () => {
    expect(isChampionsLeagueSection(id, 'fixtures')).toBe(true);
    expect(isChampionsLeagueSection(id, 'stats')).toBe(true);
    expect(isChampionsLeagueSection(id, 'standings')).toBe(false);
    expect(isChampionsLeagueSection(id, 'bracket')).toBe(false);
    expect(isChampionsLeagueSection(3, 'fixtures')).toBe(false);
  });

  it('provides distinct fixtures and stats copy in each locale', () => {
    for (const [locale, competition, fixturesTitle, statsTitle] of [
      ['en', 'UEFA Champions League', 'fixtures and results', 'player stats'],
      ['fr', 'Ligue des Champions', 'calendrier et résultats', 'statistiques des joueurs'],
      ['ar', 'دوري أبطال أوروبا', 'مباريات ونتائج', 'إحصائيات لاعبي'],
    ] as const) {
      function copy(section: ChampionsLeagueSection) {
        return championsLeagueSectionCopy({
          competition,
          locale,
          section,
          seasonLabel: '2026/27',
          hasLeaguePhase: true,
        });
      }
      const fixtures = copy('fixtures');
      const stats = copy('stats');
      expect(fixtures.title).toContain(fixturesTitle);
      expect(stats.title).toContain(statsTitle);
      expect(fixtures.description).toContain('2026/27');
      expect(stats.description).toContain('2026/27');
      if (locale === 'fr') expect(fixtures.description).toContain('de la Ligue des champions');
    }
  });

  it('keeps league-phase copy out of an older group-stage edition', () => {
    const { description } = championsLeagueSectionCopy({
      competition: 'UEFA Champions League',
      locale: 'en',
      section: 'fixtures',
      seasonLabel: '2023/24',
      hasLeaguePhase: false,
    });
    expect(description).toContain('by round');
    expect(description).not.toContain('league phase');
  });

  it('distinguishes empty from populated data, expires cache entries and retries failures', async () => {
    vi.useFakeTimers();
    try {
      execute.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ present: 1 }] });
      await expect(hasChampionsLeagueSectionData(id, 2026, 'stats')).resolves.toBe(false);
      await expect(hasChampionsLeagueSectionData(id, 2026, 'fixtures')).resolves.toBe(true);
      await expect(hasChampionsLeagueSectionData(id, 2026, 'stats')).resolves.toBe(false);
      expect(execute).toHaveBeenCalledTimes(2);

      vi.advanceTimersByTime(60_000);
      execute
        .mockRejectedValueOnce(new Error('database unavailable'))
        .mockResolvedValueOnce({ rows: [{ present: 1 }] });
      await expect(hasChampionsLeagueSectionData(id, 2026, 'stats')).rejects.toThrow(
        'database unavailable',
      );
      await expect(hasChampionsLeagueSectionData(id, 2026, 'stats')).resolves.toBe(true);
      expect(execute).toHaveBeenCalledTimes(4);
    } finally {
      vi.useRealTimers();
    }
  });
});
