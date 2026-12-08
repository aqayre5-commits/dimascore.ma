import { beforeEach, describe, expect, it, vi } from 'vitest';

// The Worker imports build output that only exists after `opennextjs-cloudflare build` (.open-next
// is gitignored). Vite needs the files to exist to resolve the imports; vi.mock replaces their content.
const origin = vi.hoisted(() => ({ fetch: vi.fn() }));
await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const nodePath = await import('node:path');
  const base = nodePath.resolve(process.cwd(), '.open-next');
  const stubs: Record<string, string> = {
    'worker.js': 'export default {}; export class DOQueueHandler {}',
    'server-functions/default/.next/routes-manifest.json': '{"headers":[]}',
    'server-functions/default/.next/server/next-font-manifest.json': '{"app":{}}',
    'html-cache-build-id.json': '{"buildId":"test-build-current"}',
  };
  for (const [rel, body] of Object.entries(stubs)) {
    const file = nodePath.join(base, rel);
    if (fs.existsSync(file)) continue;
    fs.mkdirSync(nodePath.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
  }
});
vi.mock('../../../.open-next/worker.js', () => ({
  default: { fetch: origin.fetch },
  DOQueueHandler: class {},
}));
vi.mock('../../../.open-next/server-functions/default/.next/routes-manifest.json', () => ({
  default: { headers: [] },
}));
vi.mock(
  '../../../.open-next/server-functions/default/.next/server/next-font-manifest.json',
  () => ({
    default: { app: {} },
  }),
);
vi.mock('../../../.open-next/html-cache-build-id.json', () => ({
  default: { buildId: 'test-build-current' },
}));

const NOW = Math.floor(Date.now() / 1000);
const CC = 'public, max-age=0, must-revalidate';
const activeHtmlKey = (url: string) => `${url}?__cf_html_build=test-build-current`;
const matchHtml = (status: string, ko: number) =>
  `<html><body><div class="mc" data-edge-status="${status}" data-edge-ko="${ko}">1-0</div></body></html>`;

function page(body: string, init: ResponseInit = {}) {
  return new Response(body, {
    status: 200,
    ...init,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': CC,
      ...(init.headers as object),
    },
  });
}

/** Minimal Cache API: honours the stored `max-age` against a fake clock. */
function fakeCaches() {
  const store = new Map<string, { res: Response; expires: number }>();
  const clock = { now: 0 };
  const cache = {
    async match(req: Request) {
      const e = store.get(req.url);
      if (!e || e.expires <= clock.now) return undefined;
      return e.res.clone();
    },
    async put(req: Request, res: Response) {
      const ttl = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 0);
      store.set(req.url, { res: res.clone(), expires: clock.now + ttl });
    },
  };
  return { cache, clock, store };
}

type Worker = {
  scheduled: (
    event: { cron: string },
    env: { CRON_SECRET?: string },
    ctx: { waitUntil: (p: Promise<unknown>) => void },
  ) => Promise<void>;
  fetch: (
    req: Request,
    env: object,
    ctx: { waitUntil: (p: Promise<unknown>) => void },
  ) => Promise<Response>;
};

async function get(worker: Worker, url: string, headers: Record<string, string> = {}) {
  const pending: Promise<unknown>[] = [];
  const res: Response = await worker.fetch(
    new Request(url, { headers }),
    {},
    { waitUntil: (p: Promise<unknown>) => pending.push(p) },
  );
  await Promise.all(pending);
  return res;
}

describe('worker HTML edge cache', () => {
  let worker: Worker;
  let fc: ReturnType<typeof fakeCaches>;
  beforeEach(async () => {
    origin.fetch.mockReset();
    fc = fakeCaches();
    vi.stubGlobal('caches', { default: fc.cache });
    worker = (await import('../../../cf/worker')).default as never;
  });

  it('forwards the canonical club redirect for a legacy tab with a trailing slash', async () => {
    const originUrl = 'https://dimascore.ma/fr/teams/england/arsenal-42/effectif?utm_source=old';
    const canonicalUrl = 'https://dimascore.ma/fr/team/england/arsenal-42/squad?utm_source=old';
    origin.fetch.mockImplementationOnce(async (request: Request) => {
      expect(request.url).toBe(originUrl);
      expect(request.method).toBe('HEAD');
      return Response.redirect(canonicalUrl, 308);
    });
    const response = await get(
      worker,
      'https://dimascore.ma/fr/teams/england/arsenal-42/effectif/?utm_source=old',
    );
    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe(canonicalUrl);
    expect(origin.fetch).toHaveBeenCalledTimes(1);
  });

  it('caches a player page 10 min per locale and serves it without the origin', async () => {
    origin.fetch.mockImplementation(async (r: Request) =>
      page(`player ${new URL(r.url).pathname}`, {
        headers: { vary: 'rsc, next-router-state-tree' },
      }),
    );
    const a = await get(worker, 'https://dimascore.ma/en/player/m-hitz-2?utm=x');
    expect(a.headers.get('x-cf-html-cache')).toBe('MISS');
    expect(a.headers.get('cache-control')).toBe(CC);
    const b = await get(worker, 'https://dimascore.ma/en/player/m-hitz-2?other=1');
    expect(b.headers.get('x-cf-html-cache')).toBe('HIT');
    expect(await b.text()).toBe('player /en/player/m-hitz-2');
    expect(b.headers.get('vary')).toBe('rsc, next-router-state-tree');
    expect(b.headers.get('x-cf-origin-vary')).toBeNull();
    expect(
      fc.store
        .get(activeHtmlKey('https://dimascore.ma/en/player/m-hitz-2'))!
        .res.headers.has('vary'),
    ).toBe(false);
    expect(origin.fetch).toHaveBeenCalledTimes(1);
    // an RSC/prefetch request must not be served the cached HTML
    origin.fetch.mockImplementationOnce(async () =>
      page('rsc payload', { headers: { 'content-type': 'text/x-component' } }),
    );
    const rsc = await get(worker, 'https://dimascore.ma/en/player/m-hitz-2', { rsc: '1' });
    expect(await rsc.text()).toBe('rsc payload');
    // other locale = other entry, never the English body
    const fr = await get(worker, 'https://dimascore.ma/fr/player/m-hitz-2');
    expect(fr.headers.get('x-cf-html-cache')).toBe('MISS');
    expect(await fr.text()).toBe('player /fr/player/m-hitz-2');
    // Accept-Language / Cookie do not change the entry (pages ignore them)
    const ar = await get(worker, 'https://dimascore.ma/ar/player/m-hitz-2', {
      'accept-language': 'en',
    });
    expect(await ar.text()).toBe('player /ar/player/m-hitz-2');
    // expires after 10 min
    fc.clock.now = 601;
    expect(
      (await get(worker, 'https://dimascore.ma/en/player/m-hitz-2')).headers.get('x-cf-html-cache'),
    ).toBe('MISS');
  });

  it('keeps a live match for 20 s and a finished match for hours', async () => {
    origin.fetch.mockImplementation(async (r: Request) =>
      new URL(r.url).pathname.includes('live')
        ? page(matchHtml('2H', NOW - 3000))
        : page(matchHtml('FT', NOW - 86400)),
    );
    await get(worker, 'https://dimascore.ma/en/match/live-1');
    await get(worker, 'https://dimascore.ma/en/match/done-2');
    expect(fc.store.get(activeHtmlKey('https://dimascore.ma/en/match/live-1'))).toBeDefined();
    const ttl = (u: string) => {
      const e = fc.store.get(activeHtmlKey(u))!;
      return e.expires - fc.clock.now;
    };
    expect(ttl('https://dimascore.ma/en/match/live-1')).toBe(20);
    expect(ttl('https://dimascore.ma/en/match/done-2')).toBe(21600);
    fc.clock.now = 21;
    expect(
      (await get(worker, 'https://dimascore.ma/en/match/live-1')).headers.get('x-cf-html-cache'),
    ).toBe('MISS');
    expect(
      (await get(worker, 'https://dimascore.ma/en/match/done-2')).headers.get('x-cf-html-cache'),
    ).toBe('HIT');
  });

  it('serves separately cached HTML to agents that need metadata in the head', async () => {
    const url = 'https://dimascore.ma/fr/match/test-home-vs-test-away-123';
    const body = matchHtml('FT', NOW - 86400);
    const canonical = `<link rel="canonical" href="${url}">`;
    const browserHtml = body.replace('</body>', `${canonical}</body>`);
    const crawlerHtml = body.replace('<html>', `<html><head>${canonical}</head>`);
    origin.fetch.mockResolvedValueOnce(page(browserHtml)).mockResolvedValueOnce(page(crawlerHtml));

    expect(await (await get(worker, url)).text()).toBe(browserHtml);
    expect(await (await get(worker, url, { 'user-agent': 'bingbot/2.0' })).text()).toBe(
      crawlerHtml,
    );

    const browser = await get(worker, url);
    const crawler = await get(worker, url, { 'user-agent': 'Slackbot-LinkExpanding 1.0' });
    expect(browser.headers.get('x-cf-html-cache')).toBe('HIT');
    expect(crawler.headers.get('x-cf-html-cache')).toBe('HIT');
    expect(await browser.text()).toBe(browserHtml);
    expect(await crawler.text()).toBe(crawlerHtml);
    expect(origin.fetch).toHaveBeenCalledTimes(2);
  });

  it('ignores player and match HTML cached by another deployment', async () => {
    origin.fetch.mockImplementation(async (request: Request) =>
      new URL(request.url).pathname.includes('/match/')
        ? page(matchHtml('FT', NOW - 86400))
        : page('current player HTML'),
    );
    const urls = [
      'https://dimascore.ma/en/player/a-hakimi-9',
      'https://dimascore.ma/en/match/psg-test-123',
    ];
    for (const url of urls) {
      for (const key of [url, `${url}?__cf_html_build=test-build-previous`]) {
        await fc.cache.put(
          new Request(key),
          page('older HTML referencing older scripts', {
            headers: { 'cache-control': 'public, max-age=600' },
          }),
        );
      }

      const response = await get(worker, `${url}?utm=ignored`);
      expect(response.headers.get('x-cf-html-cache')).toBe('MISS');
      expect(await response.text()).not.toContain('older HTML referencing older scripts');
      expect((await get(worker, url)).headers.get('x-cf-html-cache')).toBe('HIT');
    }
    expect(origin.fetch).toHaveBeenCalledTimes(2);
  });

  it('keeps the existing cache key for API requests', async () => {
    const url = 'https://dimascore.ma/api/v1/live?window=today';
    origin.fetch.mockImplementation(
      async () =>
        new Response('live payload', {
          headers: { 'content-type': 'application/json', 'cache-control': 'public, s-maxage=10' },
        }),
    );
    expect(await (await get(worker, url)).text()).toBe('live payload');
    expect(fc.store.get(url)).toBeDefined();
    expect(await (await get(worker, url)).text()).toBe('live payload');
    expect(origin.fetch).toHaveBeenCalledTimes(1);
  });

  it('never caches cookies, errors, redirects, RSC, markerless matches or unlisted paths', async () => {
    const cases: [string, () => Response][] = [
      ['https://dimascore.ma/en/player/a', () => page('x', { headers: { 'set-cookie': 'a=b' } })],
      ['https://dimascore.ma/en/player/b', () => page('x', { status: 404 })],
      [
        'https://dimascore.ma/en/player/c',
        () => new Response(null, { status: 308, headers: { location: '/en/player/d' } }),
      ],
      [
        'https://dimascore.ma/en/player/e',
        () => page('x', { headers: { 'content-type': 'text/x-component' } }),
      ],
      ['https://dimascore.ma/en/match/f', () => page('<html>no marker</html>')],
      ['https://dimascore.ma/en/equipe/g', () => page('team')],
    ];
    for (const [url, make] of cases) {
      origin.fetch.mockImplementation(async () => make());
      await get(worker, url);
      await get(worker, url);
    }
    expect(origin.fetch).toHaveBeenCalledTimes(cases.length * 2);
    expect(fc.store.size).toBe(0);
  });

  it('strips scheduler provenance from public HTTP requests', async () => {
    origin.fetch.mockResolvedValueOnce(new Response(null, { status: 401 }));
    await get(worker, 'https://dimascore.ma/api/cron/live-details', {
      'x-dimascore-scheduled': 'cloudflare-web',
    });
    const forwarded = origin.fetch.mock.calls[0][0] as Request;
    expect(forwarded.headers.has('x-dimascore-scheduled')).toBe(false);
  });

  it('dispatches player stats jobs away from fixture details', async () => {
    origin.fetch
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await worker.scheduled(
      { cron: '8,23,38,53 * * * *' },
      { CRON_SECRET: 'test-cron-only' },
      { waitUntil: () => {} },
    );
    const requests = origin.fetch.mock.calls.map(([request]) => request as Request);
    expect(requests.map((request) => new URL(request.url).pathname)).toEqual([
      '/api/cron/fixture-ratings',
      '/api/cron/lions-abroad-stats',
    ]);
    expect(requests.map((request) => request.headers.get('authorization'))).toEqual([
      'Bearer test-cron-only',
      'Bearer test-cron-only',
    ]);
  });

  it('dispatches the season refresh on its own provider time slot', async () => {
    origin.fetch
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await worker.scheduled(
      { cron: '5,20,35,50 * * * *' },
      { CRON_SECRET: 'test-cron-only' },
      { waitUntil: () => {} },
    );
    const requests = origin.fetch.mock.calls.map(([request]) => request as Request);
    expect(requests.map((request) => new URL(request.url).pathname)).toEqual([
      '/api/cron/finalize-stale',
      '/api/cron/lions-abroad-season-stats',
    ]);
    expect(
      requests.every((request) => request.headers.get('authorization') === 'Bearer test-cron-only'),
    ).toBe(true);
  });

  it('authenticates scheduled jobs and still runs the second job when the first fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    origin.fetch
      .mockResolvedValueOnce(new Response('private upstream body', { status: 500 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    try {
      await expect(
        worker.scheduled(
          { cron: '*/15 * * * *' },
          { CRON_SECRET: 'test-cron-only' },
          { waitUntil: () => {} },
        ),
      ).rejects.toThrow('1 scheduled ingestion dispatch(es) failed');
      const requests = origin.fetch.mock.calls.map(([request]) => request as Request);
      expect(requests.map((request) => new URL(request.url).pathname)).toEqual([
        '/api/cron/fixture-details',
        '/api/cron/live-details',
      ]);
      for (const request of requests) {
        expect(request.headers.get('authorization')).toBe('Bearer test-cron-only');
        expect(request.headers.get('x-dimascore-scheduled')).toBe('cloudflare-web');
      }
      expect(log).toHaveBeenCalledWith(
        JSON.stringify({ event: 'ingestion_dispatch_failed', job: 'fixture-details', status: 500 }),
      );
    } finally {
      log.mockRestore();
    }
  });
});
