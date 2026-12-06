import { PROVIDER_LOGO_ORIGIN, providerLogoMime } from '@/lib/logos/provider-proxy';

const MAX_LOGO_SIZE = 1024 * 1024;
const LOGO_CACHE_CONTROL = 'public, max-age=2592000, s-maxage=31536000';

function inaccessible(status: 404 | 502) {
  return new Response(null, { status, headers: { 'cache-control': 'no-store' } });
}

async function readLogoBytes(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    length += next.value.length;
    if (length > MAX_LOGO_SIZE) {
      await reader.cancel();
      return null;
    }
    chunks.push(next.value);
  }
  if (!length) return null;

  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const assetPath = '/' + path.join('/');
  const mime = providerLogoMime(assetPath);
  const requestUrl = new URL(request.url);
  if (!mime || requestUrl.search || requestUrl.pathname !== `/logos${assetPath}`) {
    return inaccessible(404);
  }

  try {
    const upstream = await fetch(PROVIDER_LOGO_ORIGIN + assetPath, {
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      headers: { Accept: mime },
      // The custom Cloudflare worker caches successful responses by s-maxage.
      cache: 'no-store',
    });
    const contentType = upstream.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    const length = Number(upstream.headers.get('content-length'));
    if (upstream.status === 404) {
      await upstream.body?.cancel();
      return inaccessible(404);
    }
    if (
      upstream.status !== 200 ||
      contentType !== mime ||
      length > MAX_LOGO_SIZE ||
      !upstream.body
    ) {
      await upstream.body?.cancel();
      return inaccessible(502);
    }
    const bytes = await readLogoBytes(upstream.body);
    if (!bytes) return inaccessible(502);

    return new Response(bytes, {
      headers: {
        'content-type': mime,
        'content-length': String(bytes.byteLength),
        'cache-control': LOGO_CACHE_CONTROL,
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        'x-content-type-options': 'nosniff',
        ...(mime === 'image/svg+xml' && { 'content-disposition': 'attachment' }),
      },
    });
  } catch {
    return inaccessible(502);
  }
}
