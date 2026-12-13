import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlayerPhoto } from '@/components/shared/PlayerPhoto';
import { TeamMark } from '@/components/shared/TeamMark';
import { compactCompetitionLogoSrc } from '@/lib/constants/competition-logos';
import { compactTeamLogoSrc } from '@/lib/constants/team-logos';

const providerLogo = (kind: 'leagues' | 'teams', id: number) =>
  `https://media.api-sports.io/football/${kind}/${id}.png`;

describe('compact crest artwork', () => {
  it.each([
    8, 29, 44, 82, 139, 142, 301, 480, 490, 524, 538, 587, 822, 920, 950, 953, 960, 973, 1015, 1191,
  ])('ships the small competition mark for provider ID %i', (id) => {
    const original = providerLogo('leagues', id);
    const compact = compactCompetitionLogoSrc(original, 24);
    expect(compact).toMatch(/^\/competitions\/rail\/\d+-96\.webp$/);
    expect(existsSync(join(process.cwd(), 'public', compact!))).toBe(true);
    expect(compactCompetitionLogoSrc(original, 128)).toBe(original);
  });

  it('reuses identical league art and keeps separate full-resolution assets', () => {
    expect(compactCompetitionLogoSrc(providerLogo('leagues', 587), 22)).toBe(
      '/competitions/rail/490-96.webp',
    );
    expect(compactCompetitionLogoSrc('/competitions/wafcon-trophy.png', 22)).toBe(
      '/competitions/rail/wafcon-trophy-96.webp',
    );
    expect(compactCompetitionLogoSrc('/competitions/wafcon-trophy.png')).toBe(
      '/competitions/wafcon-trophy.png',
    );
    expect(compactCompetitionLogoSrc(providerLogo('leagues', 99999), 22)).toBe(
      providerLogo('leagues', 99999),
    );
  });

  it('uses existing club crests at small sizes and preserves the source in bigger slots', () => {
    const svg = '/logos/teams/45.svg';
    const png = providerLogo('teams', 6387);
    expect(compactTeamLogoSrc(svg, 24)).toBe('/logos/teams/45-96.webp');
    expect(compactTeamLogoSrc(svg, 96)).toBe(svg);
    expect(compactTeamLogoSrc('/logos/teams/12427.svg', 24)).toBe('/logos/teams/12427-64.webp');
    expect(compactTeamLogoSrc(png, 24)).toBe('/logos/teams/6387-96.webp');
    expect(compactTeamLogoSrc(png, 96)).toBe(png);
  });

  it('honors compact CSS slots, a larger numeric size and national flags', () => {
    const src = providerLogo('leagues', 142);
    const render = (props: Partial<Parameters<typeof TeamMark>[0]>) =>
      renderToStaticMarkup(createElement(TeamMark, { src, ...props }));
    expect(render({ compact: true })).toContain('src="/competitions/rail/142-96.webp"');
    expect(render({ compact: true, size: 128 })).toContain(`src="${src}"`);
    expect(render({ size: 22, isNational: true, countryCode: 'MA' })).toContain(
      'src="/flags/ma.svg"',
    );
  });
});

describe('image accessibility fallbacks', () => {
  it('preserves a crest or flag label when the artwork is missing', () => {
    const named = renderToStaticMarkup(
      createElement(TeamMark, { name: 'Morocco', alt: 'Morocco' }),
    );
    const decorative = renderToStaticMarkup(createElement(TeamMark, { name: 'Morocco' }));
    expect(named).toContain('aria-label="Morocco"');
    expect(named).not.toContain('aria-hidden="true"');
    expect(decorative).toContain('aria-hidden="true"');
  });

  it('places portrait alt text on the actual photo and keeps the initials fallback silent', () => {
    const props = { name: 'Example Player', alt: 'Portrait of Example Player' };
    const photo = renderToStaticMarkup(
      createElement(PlayerPhoto, { ...props, src: '/player.png' }),
    );
    const fallback = renderToStaticMarkup(createElement(PlayerPhoto, props));
    expect(photo).toContain('alt="Portrait of Example Player"');
    expect(fallback).toContain('aria-hidden="true"');
    expect(fallback).not.toContain('Portrait of Example Player');
  });
});
