import { providerLogoMime } from '@/lib/logos/provider-proxy';
import { proxyProviderLogo } from '@/lib/logos/provider-image-response';

function inaccessible() {
  return new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } });
}

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const assetPath = '/' + path.join('/');
  const mime = providerLogoMime(assetPath);
  const requestUrl = new URL(request.url);
  if (!mime || requestUrl.search || requestUrl.pathname !== `/logos${assetPath}`) {
    return inaccessible();
  }

  return proxyProviderLogo(assetPath, mime);
}
