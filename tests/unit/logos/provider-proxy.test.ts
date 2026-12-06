import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/logos/[...path]/route';
import { proxiedProviderLogoUrl } from '@/lib/logos/provider-proxy';

const origin = 'https://dimascore.test';
const provider = 'https://media.api-sports.io';

function request(asset: string, params = asset.split('?')[0].split('/')) {
  return GET(new Request(`${origin}/logos/${asset}`), {
    params: Promise.resolve({ path: params }),
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('proxying API-Sports images', () => {
  it.each([
    ['football/teams/968.png', 'image/png'],
    ['football/leagues/200.png', 'image/png'],
    ['football/players/1.png', 'image/png'],
    ['football/venues/334.png', 'image/png'],
    ['flags/gb-eng.svg', 'image/svg+xml'],
  ])('serves %s from the fixed origin and caches a successful response', async (asset, mime) => {
    const bytes = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(bytes, {
        headers: { 'content-type': `${mime}; charset=utf-8`, 'set-cookie': 'upstream=1' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await request(asset);
    expect(result.status).toBe(200);
    expect(result.headers.get('content-type')).toBe(mime);
    expect(result.headers.get('content-length')).toBe('8');
    expect(result.headers.get('cache-control')).toBe('public, max-age=2592000, s-maxage=31536000');
    expect(result.headers.get('x-content-type-options')).toBe('nosniff');
    expect(result.headers.has('set-cookie')).toBe(false);
    if (mime === 'image/svg+xml') {
      expect(result.headers.get('content-disposition')).toBe('attachment');
      expect(result.headers.get('content-security-policy')).toContain('sandbox');
    }
    expect(new Uint8Array(await result.arrayBuffer())).toEqual(bytes);
    expect(fetchMock.mock.calls).toEqual([
      [`${provider}/${asset}`, expect.objectContaining({ redirect: 'error' })],
    ]);
  });

  it('rejects non-asset, noncanonical and query paths without contacting the provider', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    for (const [asset, params] of [
      ['football/coaches/1.png', undefined],
      ['football/teams/0.png', undefined],
      ['football/teams/968.svg', undefined],
      ['football/teams/968.png?version=2', undefined],
      ['football%2Fteams/968.png', ['football/teams', '968.png']],
      ['football/teams/%2e%2e/968.png', ['football', 'teams', '..', '968.png']],
    ] as const) {
      const result = await request(asset, params && [...params]);
      expect(result.status).toBe(404);
      expect(result.headers.get('cache-control')).toBe('no-store');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [404, 'image/png', 'missing', 404],
    [200, 'text/html', '<html>upstream error</html>', 502],
    [200, 'image/png', '', 502],
    [200, 'image/png', 'x'.repeat(1024 * 1024 + 1), 502],
    [500, 'image/png', 'upstream error', 307],
  ])('does not cache unavailable or invalid upstream images', async (status, type, body, code) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(body, { status, headers: { 'content-type': type } })),
    );
    const result = await request('football/teams/968.png');
    expect(result.status).toBe(code);
    expect(result.headers.get('cache-control')).toBe('no-store');
  });

  it('redirects to the exact provider asset when the origin cannot be reached from the edge', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('upstream unavailable')));
    const result = await request('football/teams/968.png');
    expect(result.status).toBe(307);
    expect(result.headers.get('location')).toBe(`${provider}/football/teams/968.png`);
    expect(result.headers.get('cache-control')).toBe('no-store');
  });
});

it('only rewrites known provider assets and preserves working local and custom sources', () => {
  expect(proxiedProviderLogoUrl(`${provider}/flags/fr.svg`)).toBe('/logos/flags/fr.svg');
  expect(proxiedProviderLogoUrl(`${provider}/football/teams/968.png`)).toBe(
    '/logos/football/teams/968.png',
  );
  for (const src of [
    '/logos/teams/968.svg',
    '/flags/ma.svg',
    'https://media-4.api-sports.io/football/teams/968.png',
    'https://media.api-sports.io.example.org/football/teams/968.png',
    `${provider}/football/teams/968.png?size=64`,
  ]) {
    expect(proxiedProviderLogoUrl(src)).toBe(src);
  }
});
