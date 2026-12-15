import { describe, it, expect } from 'vitest';
import {
  classifyNationalTeamName,
  nationalFamilyBaseName,
  nationalFamilyLinks,
  categoryLabel,
} from '@/lib/competitions/national-category';

describe('classifyNationalTeamName', () => {
  it('classifies senior men and women', () => {
    expect(classifyNationalTeamName('France')).toEqual({ category: 'men', ageGroup: null });
    expect(classifyNationalTeamName('France W')).toEqual({ category: 'women', ageGroup: null });
    expect(classifyNationalTeamName('France Women')).toEqual({ category: 'women', ageGroup: null });
    expect(classifyNationalTeamName('France', true)).toEqual({ category: 'women', ageGroup: null });
  });

  it('classifies youth age groups, including women', () => {
    expect(classifyNationalTeamName('France U21')).toEqual({ category: 'men', ageGroup: 21 });
    expect(classifyNationalTeamName('France U-20')).toEqual({ category: 'men', ageGroup: 20 });
    expect(classifyNationalTeamName('France U23 W')).toEqual({ category: 'women', ageGroup: 23 });
  });

  it('classifies API-Football women youth name patterns (W before or after the age group)', () => {
    expect(classifyNationalTeamName('Mexico W U17')).toEqual({ category: 'women', ageGroup: 17 });
    expect(classifyNationalTeamName('Mexico U17 W')).toEqual({ category: 'women', ageGroup: 17 });
    expect(classifyNationalTeamName('Mexico Women U17')).toEqual({
      category: 'women',
      ageGroup: 17,
    });
    expect(classifyNationalTeamName('Mexico U-17 Women')).toEqual({
      category: 'women',
      ageGroup: 17,
    });
    expect(classifyNationalTeamName("Mexico Women's U17")).toEqual({
      category: 'women',
      ageGroup: 17,
    });
    expect(nationalFamilyBaseName('Mexico W U17')).toBe('mexico');
  });

  it('prefers the competition gender when it is known', () => {
    expect(classifyNationalTeamName('Mexico U17', false, true)).toEqual({
      category: 'women',
      ageGroup: 17,
    });
    expect(classifyNationalTeamName('Mexico U17', false, false)).toEqual({
      category: 'men',
      ageGroup: 17,
    });
  });

  it('shares a family base name across categories', () => {
    expect(nationalFamilyBaseName('France U21')).toBe('france');
    expect(nationalFamilyBaseName('France W')).toBe('france');
    expect(nationalFamilyBaseName('France')).toBe('france');
  });
});

describe('nationalFamilyLinks', () => {
  it('emits country-scoped team links and skips sides with no fixtures', () => {
    const links = nationalFamilyLinks('en', [
      { teamId: 2, slug: 'france-2', englishName: 'France', countryCode: 'FR', hasFixtures: true },
      {
        teamId: 1725,
        slug: 'france-w-1725',
        englishName: 'France W',
        countryCode: 'FR',
        hasFixtures: true,
      },
      {
        teamId: 8194,
        slug: 'france-u21-8194',
        englishName: 'France U21',
        countryCode: 'FR',
        hasFixtures: true,
      },
      {
        teamId: 99,
        slug: 'france-u17-99',
        englishName: 'France U17',
        countryCode: 'FR',
        hasFixtures: false,
      },
    ]);
    expect(links.map((l) => l.label)).toEqual(['Men', 'U21', 'Women']);
    expect(links.map((l) => l.href)).toEqual([
      '/en/team/france/men',
      '/en/team/france/men-u21',
      '/en/team/france/women',
    ]);
  });

  it('labels a youth women side clearly', () => {
    expect(categoryLabel({ category: 'women', ageGroup: 20 })).toBe('U20 women');
  });
});
