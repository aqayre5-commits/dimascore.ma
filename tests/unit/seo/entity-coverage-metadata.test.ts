import { describe, expect, it } from 'vitest';
import { buildCoveredPlayerMeta, buildCoveredTeamMeta } from '@/lib/seo/hub-metadata';
import { buildSportsTeam, clubTeamEntityId, teamEntityId } from '@/lib/seo/jsonld';
import { buildMatchMeta } from '@/lib/seo/match-metadata';
import { playerProfileName } from '@/lib/i18n/localized-names';

const base = 'https://dimascore.ma';

describe('shared football entity metadata', () => {
  it('uses reviewed Arabic profile names even when the provider only has Latin names', () => {
    const haaland = {
      id: 1100,
      firstname: 'Erling',
      lastname: 'Braut Haaland',
      name: { en: 'E. Haaland' },
    };
    const barcola = {
      id: 161904,
      firstname: 'Bradley',
      lastname: 'Barcola',
      name: { en: 'B. Barcola' },
    };
    expect(playerProfileName(haaland, 'ar')).toBe('إيرلينغ براوت هالاند');
    expect(playerProfileName(barcola, 'ar')).toBe('برادلي باركولا');
    expect(playerProfileName(haaland, 'en')).toBe('Erling Braut Haaland');
    expect(playerProfileName(barcola, 'fr')).toBe('Bradley Barcola');
  });

  it('describes only the team sections the page can render', () => {
    const coverage = {
      matches: true,
      squad: true,
      stats: false,
      transfers: false,
      standings: false,
    };
    const overview = buildCoveredTeamMeta({
      locale: 'en',
      team: 'Lyon',
      tab: 'overview',
      coverage,
    });
    const squad = buildCoveredTeamMeta({ locale: 'en', team: 'Lyon', tab: 'squad', coverage });

    expect(overview.title).toBe('Lyon: fixtures, results, and squad');
    expect(overview.description).not.toMatch(/stat|standing|transfer/i);
    expect(squad).toEqual({
      title: 'Lyon: squad',
      description: 'Follow Lyon on DimaScore for its squad.',
    });
  });

  it.each([
    ['ar', 'ملف', 'الإحصائيات'],
    ['fr', 'profil', 'statistiques'],
    ['en', 'profile', 'stats'],
  ] as const)(
    'only promises player statistics if available in %s',
    (locale, profileWord, statsWord) => {
      const player = { player: 'Nora', club: 'Lyon', locale };
      const profile = buildCoveredPlayerMeta({ ...player, hasSeasonStats: false });
      const stats = buildCoveredPlayerMeta({ ...player, hasSeasonStats: true });

      expect(profile.title).toContain(profileWord);
      expect(profile.description).not.toContain(statsWord);
      expect(stats.title).toContain(statsWord);
      expect(stats.description).toContain('Lyon');
    },
  );

  it('describes a non-Botola result without inventing lineups', () => {
    const meta = buildMatchMeta({
      locale: 'en',
      home: 'Lyon',
      away: 'Paris FC',
      competition: 'Ligue 1',
      state: 'finished',
      homeScore: 1,
      awayScore: 2,
      coverage: { matchweek: 9, hasLineups: false, hasKeyEvents: true },
    });

    expect(meta.title).toBe('Lyon 1–2 Paris FC — Ligue 1 | DimaScore');
    expect(meta.description).toContain('Ligue 1 Matchweek 9');
    expect(meta.description).toContain('key events');
    expect(meta.description).not.toContain('lineups');
  });

  it('uses one national-team identity across every locale without claiming club membership', () => {
    const team = { id: 1531, isNational: true };
    expect(clubTeamEntityId(base, team)).toBeUndefined();
    const profiles = ['ar', 'fr', 'en'].map((locale) =>
      buildSportsTeam({
        url: `${base}/${locale}/national-team/morocco-1531`,
        entityId: teamEntityId(base, team),
        name: 'Morocco',
      }),
    );
    expect(new Set(profiles.map((profile) => profile['@id']))).toEqual(
      new Set([`${base}/#team-1531`]),
    );
    expect(profiles.every((profile) => !profile.memberOf)).toBe(true);
  });
});
