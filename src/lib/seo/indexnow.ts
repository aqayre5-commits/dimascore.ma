import { BASE_URL } from '@/lib/constants/site';

/**
 * IndexNow — instantly notify Bing / Yandex / Seznam / etc. that URLs changed, so fresh results
 * get crawled fast (valuable for a livescore site). The key is public by design: it's hosted at
 * `${BASE_URL}/${INDEXNOW_KEY}.txt` (see public/…txt) and echoed here so submissions can prove
 * ownership. The caller records the outcome and decides whether to retry.
 */
export const INDEXNOW_KEY = 'a3f1c9d740e84b26b8e05c7d21f9a6c4';

// The documented batch endpoint distributes notifications to participating search engines.
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const MAX_URLS = 10_000; // IndexNow per-request cap
const REQUEST_TIMEOUT_MS = 8_000;
const MAX_RETRY_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

export type IndexNowOutcome =
  | { kind: 'disabled' }
  | { kind: 'accepted'; status: 200 | 202 }
  | { kind: 'retry'; status: number | null; retryAfterMs?: number }
  | { kind: 'rejected'; status: number }
  | {
      kind: 'rejected';
      status: null;
      reason: 'invalid-origin' | 'invalid-url' | 'batch-too-large' | 'empty-batch';
    };

function retryAfterMs(header: string | null): number | undefined {
  const value = header?.trim();
  if (!value) return;
  if (/^\d+$/.test(value)) {
    const milliseconds = Number(value) * 1000;
    return Number.isFinite(milliseconds) ? Math.min(milliseconds, MAX_RETRY_AFTER_MS) : undefined;
  }
  if (!/^[a-z]/i.test(value)) return;
  const time = Date.parse(value);
  if (Number.isFinite(time)) return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, time - Date.now()));
}

export async function submitToIndexNow(urls: readonly string[]): Promise<IndexNowOutcome> {
  if (process.env.VERCEL_ENV !== 'production') return { kind: 'disabled' };

  const base = URL.canParse(BASE_URL) ? new URL(BASE_URL) : null;
  if (base?.protocol !== 'https:' || base.username || base.password) {
    return { kind: 'rejected', status: null, reason: 'invalid-origin' };
  }

  const urlList = new Set<string>();
  for (const value of urls) {
    const url = URL.canParse(value) ? new URL(value) : null;
    if (
      url?.origin !== base.origin ||
      url.username ||
      url.password ||
      url.pathname === '/' ||
      /[?#]/.test(value)
    ) {
      return { kind: 'rejected', status: null, reason: 'invalid-url' };
    }
    urlList.add(url.href);
    if (urlList.size > MAX_URLS) {
      return { kind: 'rejected', status: null, reason: 'batch-too-large' };
    }
  }
  if (urlList.size === 0) return { kind: 'rejected', status: null, reason: 'empty-batch' };

  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        host: base.host,
        key: INDEXNOW_KEY,
        keyLocation: new URL(`/${INDEXNOW_KEY}.txt`, base).href,
        urlList: [...urlList],
      }),
    });
    // The response status is the receipt. Release its body without reading it.
    await response.body?.cancel().catch(() => {});

    const { status } = response;
    if (status === 200 || status === 202) return { kind: 'accepted', status };
    if (status === 408 || status === 429 || status >= 500) {
      return {
        kind: 'retry',
        status,
        retryAfterMs: retryAfterMs(response.headers.get('Retry-After')),
      };
    }
    return { kind: 'rejected', status };
  } catch {
    return { kind: 'retry', status: null };
  }
}
