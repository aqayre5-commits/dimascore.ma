import { describe, expect, it } from 'vitest';
import { isSeasonSegment, parseLeagueSection } from '@/lib/seo/competition-tab-redirects';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  competitionDisplayName,
  competitionHeading,
  competitionHubDisplayName,
} from '@/lib/competitions/display-name';
import { buildLeagueMeta, buildPlayerMeta, leagueSectionDescription } from '@/lib/seo/hub-metadata';
import ar from '@/lib/i18n/messages/ar.json';
import en from '@/lib/i18n/messages/en.json';
import fr from '@/lib/i18n/messages/fr.json';

describe('dedicated competition tabs', () => {
  it.each(['fixtures', 'standings', 'stats'])(
    'recognizes the current and archived /%s views',
    (tab) => {
      expect(parseLeagueSection(`/${tab}`)).toEqual({ tab, year: null });
      expect(parseLeagueSection(`/2025/${tab}`)).toEqual({ tab, year: 2025 });
    },
  );

  it.each(['/2025', '/bracket', '/stats/extra', '/20251/standings'])(
    'does not treat %s as a dedicated league view',
    (path) => expect(parseLeagueSection(path)).toBeNull(),
  );

  it('treats only four-digit years as season segments', () => {
    expect(isSeasonSegment('2025')).toBe(true);
    expect(isSeasonSegment('standings')).toBe(false);
    expect(isSeasonSegment('20251')).toBe(false);
    expect(isSeasonSegment('')).toBe(false);
  });
});

describe('competition display name', () => {
  it('distinguishes ambiguous competition names on their hubs', () => {
    expect(
      competitionHubDisplayName(233, { en: 'Premier League' }, 'en', 'Egyptian Premier League'),
    ).toBe('Egyptian Premier League');
    expect(competitionHubDisplayName(39, { en: 'Premier League' }, 'en', 'Premier League')).toBe(
      'Premier League',
    );
    expect(competitionHubDisplayName(822, { fr: 'Cup' }, 'fr', 'Coupe du Trône')).toBe(
      'Coupe du Trône',
    );
  });

  it('prefers a stored name for the locale, then the menu label, then English', () => {
    expect(competitionDisplayName({ en: 'Premier League', ar: 'البريميرليغ' }, 'ar', 'x')).toBe(
      'البريميرليغ',
    );
    expect(competitionDisplayName({ en: 'Premier League' }, 'ar', 'الدوري الإنجليزي الممتاز')).toBe(
      'الدوري الإنجليزي الممتاز',
    );
    expect(competitionDisplayName({ en: 'Premier League' }, 'fr', null)).toBe('Premier League');
    expect(competitionDisplayName(null, 'en', null, 'fallback')).toBe('fallback');
  });
});

describe('league overview metadata', () => {
  it('describes fixtures, scores and available standings in all three languages', () => {
    const vars = { seasonLabel: '2026/27', hasStandings: true };
    expect(buildLeagueMeta({ competition: 'Ligue 1', locale: 'fr', ...vars }).title).toBe(
      'Ligue 1 2026/27 : résultats, calendrier et classement',
    );
    expect(buildLeagueMeta({ competition: 'الدوري الفرنسي', locale: 'ar', ...vars }).title).toBe(
      'الدوري الفرنسي 2026/27: النتائج والمباريات والترتيب',
    );
    expect(buildLeagueMeta({ competition: 'Ligue 1', locale: 'en', ...vars }).title).toBe(
      'Ligue 1 2026/27: scores, fixtures and standings',
    );
    const fixtures = buildLeagueMeta({
      competition: 'Ligue 1',
      locale: 'en',
      ...vars,
      hasStandings: false,
    });
    expect(fixtures.title).toBe('Ligue 1 2026/27: scores and fixtures');
    expect(fixtures.description).not.toContain('standings');
  });

  it('describes archived editions without promising upcoming fixtures', () => {
    const archive = buildLeagueMeta({
      competition: 'Ligue 1',
      locale: 'en',
      seasonLabel: '2025/26',
      archived: true,
      hasStandings: true,
    });
    expect(archive.title).toBe('Ligue 1 2025/26 season results and standings');
    expect(archive.description).not.toContain('upcoming');
  });

  it('ships the table copy in all three message packs', () => {
    for (const pack of [en, fr, ar]) {
      for (const key of ['tableHeading', 'tableCaption', 'roundResultsHeading']) {
        expect((pack.leaguePage as Record<string, string>)[key]).toEqual(expect.any(String));
      }
      expect(pack.leaguePage.tableHeading).toContain('{competition}');
      expect(pack.leaguePage.tableHeading).toContain('{season}');
    }
  });
});

describe('page-specific metadata', () => {
  it('gives each league section a distinct localized description', () => {
    const league = { competition: 'Ligue 1', seasonLabel: '2025/26', locale: 'fr' } as const;
    expect(leagueSectionDescription({ ...league, section: 'fixtures' })).toContain('Calendrier');
    expect(leagueSectionDescription({ ...league, section: 'standings' })).toContain('points');
    expect(leagueSectionDescription({ ...league, section: 'stats' })).toContain('statistiques');
  });

  it('names a known club on a player profile and omits the team for unattached players', () => {
    expect(
      buildPlayerMeta({ player: 'Abde Ezzalzouli', club: 'Real Betis', locale: 'en' }).description,
    ).toContain('Abde Ezzalzouli (Real Betis)');
    expect(buildPlayerMeta({ player: 'Abde Ezzalzouli', locale: 'en' }).description).toBe(
      'Abde Ezzalzouli player profile, season stats, recent matches and club career.',
    );
  });

  it('keeps the full player name in a concise profile title', () => {
    const player = 'Tahnoon Hamdan Saeed Salem Salmeen Al Badal Al Zaabi';
    expect(buildPlayerMeta({ player, locale: 'fr' }).title).toBe(`${player} : profil`);
    expect(buildPlayerMeta({ player, locale: 'en' }).title).toBe(`${player}: profile`);
    expect(buildPlayerMeta({ player, locale: 'ar' }).title).toBe(`${player}: الملف`);
  });
});

describe('hub heading and JSON-LD name (SEO Manager notes on #30)', () => {
  const src = readFileSync(
    join(
      process.cwd(),
      'src/app/[locale]/(app)/competition/[country]/[tournament]/render-league-page.tsx',
    ),
    'utf8',
  );

  it('builds "{competition} {season}" like the H1 and title', () => {
    expect(competitionHeading('Premier League', '2026/27')).toBe('Premier League 2026/27');
    expect(competitionHeading('البطولة الاحترافية', '2026/27')).toBe('البطولة الاحترافية 2026/27');
    expect(competitionHeading('Botola Pro', '')).toBe('Botola Pro');
  });

  it('uses that heading as the CollectionPage name', () => {
    expect(src).toContain(
      'const pageHeading = heading ?? competitionHeading(competitionName, seasonLabel);',
    );
    expect(src).toContain('name: pageHeading');
  });

  it('gives the no-season (coming soon) page the translated name, not the raw stored one', () => {
    expect(src).not.toMatch(/competition\.name\[locale\] \?\? competition\.name\['en'\]/);
    // the translated name comes from the menu label when only English is stored
    expect(competitionDisplayName({ en: 'Premier League' }, 'ar', 'الدوري الإنجليزي الممتاز')).toBe(
      'الدوري الإنجليزي الممتاز',
    );
  });
});
