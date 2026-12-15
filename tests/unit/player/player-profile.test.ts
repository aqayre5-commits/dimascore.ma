import { describe, expect, it } from 'vitest';
import {
  orderedPlayerStats,
  playerEditionLabel,
  playerSeasonHighlight,
  playerStatEdition,
} from '@/components/player/player-stat-labels';
import type { TeamSnapshot } from '@/lib/db/queries-hydrate';
import type { PlayerSeasonStat } from '@/lib/db/queries/player';
import { verifiedPlayerProfile } from '@/lib/player/profile-facts';

function stats(record: Partial<PlayerSeasonStat> = {}): PlayerSeasonStat {
  return {
    teamId: 85,
    competitionId: 61,
    competitionType: 'League',
    seasonYear: 2026,
    stats: {},
    teamName: { en: 'Paris Saint-Germain' },
    competitionName: { en: 'Ligue 1' },
    teamSlug: null,
    teamIsNational: false,
    teamCountryCode: 'FR',
    teamLogoUrl: null,
    competitionLogoUrl: null,
    seasonStartDate: null,
    seasonEndDate: null,
    metrics: {
      appearances: null,
      starts: null,
      minutes: null,
      goals: 3,
      assists: 3,
      rating: null,
      yellowCards: 1,
      redCards: 0,
      shots: null,
      shotsOnTarget: null,
      passesTotal: null,
      keyPasses: null,
      tackles: null,
      interceptions: null,
      conceded: null,
      saves: null,
    },
    ...record,
  };
}

function team(id: number, isNational: boolean): TeamSnapshot {
  return {
    id,
    name: {},
    shortName: {},
    slug: '',
    code: null,
    countryCode: null,
    logoUrl: null,
    isNational,
  };
}

describe('player profile facts', () => {
  const profile = {
    id: 9,
    birthDate: '1998-11-04',
    currentClub: team(85, false),
    currentTeam: team(31, true),
    shirtNumber: 3,
  };

  it('uses the verified PSG shirt for the covered season and suppresses the national shirt', () => {
    expect(verifiedPlayerProfile(profile, 2026)).toEqual({
      clubShirt: 2,
      position: 'rightBack',
      preferredFoot: 'rightFoot',
    });
    expect(verifiedPlayerProfile(profile, 2027).clubShirt).toBeNull();
    expect(verifiedPlayerProfile({ ...profile, id: 10 }, 2026)).toEqual({
      clubShirt: null,
      position: null,
      preferredFoot: null,
    });
  });

  it('accepts a shirt tied to the current club and retains the underage safeguard', () => {
    const clubAssociation = { ...profile, id: 10, currentTeam: profile.currentClub };
    expect(verifiedPlayerProfile(clubAssociation, 2026).clubShirt).toBe(3);
    expect(
      verifiedPlayerProfile({ ...clubAssociation, birthDate: '2020-01-01' }, 2026).clubShirt,
    ).toBeNull();
  });
});

describe('player season and edition labels', () => {
  it('keeps the latest club season when appearances are missing and other metrics are reported', () => {
    const current = stats();
    const archived = stats({
      seasonYear: 2025,
      metrics: { ...current.metrics, appearances: 18, goals: 2 },
    });
    const national = stats({ teamId: 31, teamIsNational: true, seasonYear: 2027 });
    expect(playerSeasonHighlight(orderedPlayerStats([archived, national, current], 85), 85)).toBe(
      current,
    );
    expect(current.metrics.appearances).toBeNull();
    expect(current.metrics.redCards).toBe(0);
  });

  it('uses the destination edition for AFCON qualifying and a rolling season for Ligue 1', () => {
    expect(playerEditionLabel(36, 2027)).toBe('2027');
    expect(playerStatEdition(stats({ competitionId: 36, seasonYear: 2027 }))).toBe('2027');
    expect(playerEditionLabel(61, 2026)).toBe('2026/27');
  });
});
