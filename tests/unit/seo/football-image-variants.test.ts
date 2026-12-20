import { describe, expect, it } from 'vitest';
import { crestImageVariants, portraitImageVariants } from '@/lib/logos/football-image-variants';

describe('shared football WebP variants', () => {
  it('uses compact copies of the reviewed crest and retains the vector for large display', () => {
    expect(crestImageVariants('/logos/teams/497.svg', 24)).toEqual({
      src: '/logos/teams/497-96.webp',
      srcSet: '/logos/teams/497-48.webp 48w, /logos/teams/497-96.webp 96w',
    });
    expect(crestImageVariants('/logos/teams/497.svg', 112)).toBeNull();
    expect(crestImageVariants('/logos/teams/1.svg', 24)).toBeNull();
  });

  it('only substitutes reviewed portraits from the existing provider', () => {
    expect(portraitImageVariants('https://media.api-sports.io/football/players/1100.png')).toEqual({
      src: '/logos/players/1100-150.webp',
      srcSet:
        '/logos/players/1100-48.webp 48w, /logos/players/1100-96.webp 96w, /logos/players/1100-150.webp 150w',
    });
    expect(portraitImageVariants('https://example.com/football/players/1100.png')).toBeNull();
    expect(portraitImageVariants('https://media.api-sports.io/football/players/1.png')).toBeNull();
  });
});
