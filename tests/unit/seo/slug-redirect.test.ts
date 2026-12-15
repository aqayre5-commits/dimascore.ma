import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseEntityPath } from '@/lib/seo/entity-http';
import { resolvePersonDocument } from '@/lib/seo/slug-redirect-lookup';

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock('@/lib/db/client', () => ({
  db: { select: () => ({ from: () => ({ where: () => ({ limit: lookup }) }) }) },
}));

beforeEach(() => lookup.mockReset());

describe('person route resolution', () => {
  it('maps stale and canonical player paths to one shared destination and renderer', async () => {
    lookup.mockResolvedValue([{ slug: 'a-hakimi-9' }]);
    const canonical = '/ar/player/a-hakimi-9';
    for (const path of ['/ar/joueur/old-hakimi-9', '/ar/joueur/a-hakimi-9', canonical]) {
      await expect(resolvePersonDocument(parseEntityPath(path)!)).resolves.toEqual({
        canonical,
        renderer: '/ar/joueur/a-hakimi-9',
      });
    }
  });

  it('uses a stable id and ASCII path tokens for a coach', async () => {
    lookup.mockResolvedValueOnce([{ name: 'José Mourinho' }]);
    await expect(
      resolvePersonDocument(parseEntityPath('/fr/entraineur/mourinho-2425')!),
    ).resolves.toEqual({
      canonical: '/fr/coach/jose-mourinho-2425',
      renderer: '/fr/entraineur/jose-mourinho-2425',
    });

    lookup.mockResolvedValueOnce([{ name: 'محمد وهبي' }]);
    await expect(resolvePersonDocument(parseEntityPath('/ar/coach/42')!)).resolves.toEqual({
      canonical: '/ar/coach/42',
      renderer: '/ar/entraineur/42',
    });
  });

  it('keeps missing entities and lookup failures distinct', async () => {
    lookup.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('offline'));
    const entity = parseEntityPath('/fr/joueur/unknown-2780')!;
    await expect(resolvePersonDocument(entity)).resolves.toEqual({ error: 'missing' });
    await expect(resolvePersonDocument(entity)).resolves.toEqual({ error: 'unavailable' });
  });
});
