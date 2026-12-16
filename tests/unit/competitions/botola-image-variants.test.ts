import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlayerPhoto } from '@/components/shared/PlayerPhoto';
import { TeamMark } from '@/components/shared/TeamMark';
import assets from '@/lib/logos/botola-image-assets.json';
import { botolaCrestVariants, botolaPortraitVariants } from '@/lib/logos/botola-image-variants';

const provider = 'https://media.api-sports.io/football';

describe('Botola Pro image variants', () => {
  it('uses width descriptors for a verified raster crest', () => {
    const src = `${provider}/teams/968.png`;
    const tiny = botolaCrestVariants(src, 16);
    expect(tiny).toEqual({
      src: '/logos/teams/968-32.webp',
      srcSet:
        '/logos/teams/968-32.webp 32w, /logos/teams/968-64.webp 64w, /logos/teams/968-150.webp 150w',
    });
    expect(botolaCrestVariants(src, 24)?.src).toBe('/logos/teams/968-64.webp');
    expect(botolaCrestVariants(src)?.src).toBe('/logos/teams/968-150.webp');
  });

  it('references public WebP assets and leaves other artwork alone', () => {
    expect(botolaCrestVariants('/logos/teams/973.svg', 24)).toBeNull();
    expect(botolaCrestVariants(`${provider}/teams/33.png`, 16)).toBeNull();
    expect(botolaPortraitVariants(`${provider}/players/1.png`)).toBeNull();

    const portrait = botolaPortraitVariants(`${provider}/players/215998.png`);
    expect(portrait?.srcSet).toBe(
      '/logos/players/215998-64.webp 64w, /logos/players/215998-150.webp 150w',
    );
  });

  it('ships every WebP advertised for the opted-in assets', () => {
    for (const kind of ['teams', 'players'] as const) {
      const select = kind === 'teams' ? botolaCrestVariants : botolaPortraitVariants;
      const { ids, widths } = assets[kind];
      for (const id of ids) {
        const expected = widths.map((width) => `/logos/${kind}/${id}-${width}.webp`);
        const variants = select(`${provider}/${kind}/${id}.png`);
        expect(variants?.srcSet).toBe(
          expected.map((path, index) => `${path} ${widths[index]}w`).join(', '),
        );
        for (const path of expected) expect(existsSync(join('public', path)), path).toBe(true);
      }
    }
    expect(existsSync(join('public', assets.railBadge.path))).toBe(true);
  });

  it('renders responsive variants with a named portrait and a decorative crest', () => {
    const sizes = '(max-width: 767px) 58px, 104px';
    const portrait = renderToStaticMarkup(
      createElement(PlayerPhoto, {
        src: `${provider}/players/215998.png`,
        alt: 'صورة عماد رياحي',
        imageSizes: sizes,
      }),
    );
    const crest = renderToStaticMarkup(
      createElement(TeamMark, {
        src: `${provider}/teams/968.png`,
        name: 'Wydad AC',
        size: 24,
      }),
    );
    expect(portrait).toContain(`sizes="${sizes}"`);
    expect(portrait).toContain(
      'srcSet="/logos/players/215998-64.webp 64w, /logos/players/215998-150.webp 150w"',
    );
    expect(portrait).toContain('alt="صورة عماد رياحي"');
    expect(crest).toContain('sizes="24px"');
    expect(crest).toContain('src="/logos/teams/968-64.webp"');
    expect(crest).toContain('alt=""');
  });
});
