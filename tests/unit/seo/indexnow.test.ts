import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INDEXNOW_KEY, submitToIndexNow } from '@/lib/seo/indexnow';

vi.mock('@/lib/constants/site', () => ({ BASE_URL: 'https://dimascore.ma' }));

const match = 'https://dimascore.ma/en/match/home-vs-away-123';
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('IndexNow delivery', () => {
  it.each([200, 202])(
    'returns the HTTP %s receipt and sends unique absolute URLs',
    async (status) => {
      fetchMock.mockResolvedValue(new Response(null, { status }));
      const arabic = 'https://dimascore.ma/ar/مباراة/home-vs-away-123';

      await expect(submitToIndexNow([match, arabic, encodeURI(arabic), match])).resolves.toEqual({
        kind: 'accepted',
        status,
      });

      expect(fetchMock).toHaveBeenCalledOnce();
      const [[endpoint, init]] = fetchMock.mock.calls;
      expect(endpoint).toBe('https://api.indexnow.org/indexnow');
      expect(init).toMatchObject({
        method: 'POST',
        cache: 'no-store',
        redirect: 'manual',
        signal: expect.any(AbortSignal),
      });
      expect(JSON.parse(String(init?.body))).toEqual({
        host: 'dimascore.ma',
        key: INDEXNOW_KEY,
        keyLocation: `https://dimascore.ma/${INDEXNOW_KEY}.txt`,
        urlList: [match, encodeURI(arabic)],
      });
    },
  );

  it('does not send from preview', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    await expect(submitToIndexNow([match])).resolves.toEqual({ kind: 'disabled' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    'https://www.dimascore.ma/en/match/home-vs-away-123',
    'http://dimascore.ma/en/match/home-vs-away-123',
    'https://user@dimascore.ma/en/match/home-vs-away-123',
    'https://dimascore.ma/',
    `${match}?view=2`,
    `${match}#events`,
    '/en/match/home-vs-away-123',
  ])('rejects an invalid URL without sending a partial batch (%s)', async (invalid) => {
    await expect(submitToIndexNow([match, invalid])).resolves.toEqual({
      kind: 'rejected',
      status: null,
      reason: 'invalid-url',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a batch beyond the protocol cap without silently dropping URLs', async () => {
    const urls = Array.from(
      { length: 10_001 },
      (_, index) => `https://dimascore.ma/en/match/home-vs-away-${index}`,
    );
    await expect(submitToIndexNow(urls)).resolves.toEqual({
      kind: 'rejected',
      status: null,
      reason: 'batch-too-large',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([301, 400, 403, 422])('reports HTTP %s as a rejection', async (status) => {
    fetchMock.mockResolvedValue(new Response(null, { status }));
    await expect(submitToIndexNow([match])).resolves.toEqual({ kind: 'rejected', status });
  });

  it.each([
    ['90', 90_000],
    ['Mon, 07 Dec 2026 20:00:30 GMT', 30_000],
    ['Mon, 07 Dec 2026 19:59:30 GMT', 0],
    ['-1', undefined],
  ])('honors rate-limiting Retry-After %s', async (retryAfter, retryAfterMs) => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-07T20:00:00Z'));
    fetchMock.mockResolvedValue(
      new Response(null, { status: 429, headers: { 'Retry-After': retryAfter } }),
    );
    await expect(submitToIndexNow([match])).resolves.toEqual({
      kind: 'retry',
      status: 429,
      retryAfterMs,
    });
  });

  it('retries a server error or a failed connection', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }));
    fetchMock.mockRejectedValueOnce(new Error('connection closed'));
    await expect(submitToIndexNow([match])).resolves.toMatchObject({ kind: 'retry', status: 503 });
    await expect(submitToIndexNow([match])).resolves.toEqual({ kind: 'retry', status: null });
  });
});
