import { describe, expect, it } from 'vitest';
import {
  compactCompetitionLogoSrc,
  COMPETITION_LOGO_FULL,
  COMPETITION_LOGO_OVERRIDES,
  resolveCompetitionHeaderLogo,
  resolveCompetitionLogo,
  resolveCompetitionRailLogos,
} from '@/lib/constants/competition-logos';

describe('competition logo resolvers', () => {
  it('uses the approved shared crest for the Egyptian Premier League', () => {
    const providerLogo = 'https://example.com/provider-logo.png';
    const path = '/competitions/egyptian-premier-league.svg';
    expect(resolveCompetitionLogo(233, providerLogo)).toBe(path);
    expect(resolveCompetitionHeaderLogo(233, providerLogo)).toBe(path);
    expect(resolveCompetitionRailLogos(233, providerLogo)).toEqual({ logo: path });
  });

  it('serves smaller Botola Pro art in the rail and preserves the vector in larger slots', () => {
    const vector = '/competitions/rail/200.svg';
    const compact = '/competitions/rail/200-64.webp';
    expect(resolveCompetitionLogo(200, null)).toBe(vector);
    expect(resolveCompetitionHeaderLogo(200, null)).toBe(vector);
    expect(resolveCompetitionRailLogos(200, null)).toEqual({ logo: compact });
    expect(compactCompetitionLogoSrc(vector, 24)).toBe(compact);
    expect(compactCompetitionLogoSrc(vector, 64)).toBe(vector);
  });

  it('keeps the separate Botola Pro 2 rail crest', () => {
    expect(resolveCompetitionRailLogos(201, null)).toEqual({
      logo: '/competitions/rail/201.svg',
    });
  });

  it.each([
    [39, 'premier-league'],
    [140, 'la-liga'],
  ])('uses the lossless local header for the known provider artwork for %i', (id, slug) => {
    const provider = `https://media.api-sports.io/football/leagues/${id}.png`;
    expect(resolveCompetitionHeaderLogo(id, provider)).toBe(`/competitions/${slug}-header.webp`);
    expect(resolveCompetitionHeaderLogo(id, 'https://example.com/new-mark.png')).toBe(
      'https://example.com/new-mark.png',
    );
    expect(resolveCompetitionRailLogos(id, provider)).toEqual({
      logo: `/competitions/rail/${id}.svg`,
    });
  });

  it.each([6, 36])('uses the supplied AFCON 2027 logo for competition %i', (id) => {
    const path = '/competitions/afcon-2027.svg';
    expect(resolveCompetitionLogo(id, null, 'missing', 2027)).toBe(path);
    expect(resolveCompetitionHeaderLogo(id, null, 'missing', 2027)).toBe(path);
  });

  it('uses the 2027 qualifiers logo in navigation and respects the selected edition', () => {
    const previousLogo = 'https://example.com/qualifiers.png';
    expect(resolveCompetitionRailLogos(36, previousLogo)).toEqual({
      logo: '/competitions/afcon-2027.svg',
    });
    expect(resolveCompetitionHeaderLogo(36, previousLogo, 'ok', 2025)).toBe(previousLogo);
    expect(resolveCompetitionHeaderLogo(6, null, null, 2025)).toBe(
      '/competitions/afcon-trophy.svg',
    );
    expect(resolveCompetitionRailLogos(6, null)).toEqual({
      logo: '/competitions/afcon-trophy.svg',
    });
  });

  it('keeps the compact WebP on ordinary surfaces for the senior World Cup', () => {
    expect(resolveCompetitionLogo(1, 'https://example.com/api-shield.png')).toBe(
      COMPETITION_LOGO_OVERRIDES[1],
    );
    expect(COMPETITION_LOGO_OVERRIDES[1]).toBe('/competitions/wc-2026-128.webp');
  });

  it('uses the full SVG only for the big competition-page header', () => {
    expect(resolveCompetitionHeaderLogo(1, 'https://example.com/api-shield.png')).toBe(
      COMPETITION_LOGO_FULL[1],
    );
    expect(COMPETITION_LOGO_FULL[1]).toBe('/competitions/wc-2026.svg');
  });
});
