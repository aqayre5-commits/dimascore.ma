import { compactTeamLogoSrc, resolveTeamLogo } from '@/lib/constants/team-logos';
import { isKnownPlaceholderHash } from '@/lib/logos/status';
import { teamCrestUrl } from '@/lib/utils/crest';

const MAX_CREST_BYTES = 1024 * 1024;
const CREST_SIZE = 128;
// The production proxy redirects these provider crests. Load the bundled originals for exports.
const LOCAL_EXPORT_CRESTS = new Set([965, 968, 3449]);

type Asset = { path: string; mime: 'image/png' | 'image/webp' | 'image/svg+xml' };

function crestAssets(id: number): Asset[] {
  const curated = resolveTeamLogo(id, teamCrestUrl(id));
  const compact = compactTeamLogoSrc(curated, 32);
  const assets: Asset[] = [];
  if (LOCAL_EXPORT_CRESTS.has(id)) {
    assets.push({ path: `/logos/teams/${id}.png`, mime: 'image/png' });
  }
  for (const path of new Set([compact, curated])) {
    if (path === `/logos/teams/${id}.svg`) {
      assets.push({ path, mime: 'image/svg+xml' });
    } else if (path === `/logos/teams/${id}-64.webp` || path === `/logos/teams/${id}-96.webp`) {
      assets.push({ path, mime: 'image/webp' });
    }
  }
  assets.push({ path: `/logos/football/teams/${id}.png`, mime: 'image/png' });
  return assets;
}

async function bytesForCrest({ path, mime }: Asset) {
  const response = await fetch(path, {
    mode: 'same-origin',
    redirect: 'error',
    signal: AbortSignal.timeout(4_000),
  });
  const contentType = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (
    !response.ok ||
    !response.body ||
    contentType !== mime ||
    Number(response.headers.get('content-length')) > MAX_CREST_BYTES
  ) {
    await response.body?.cancel();
    return null;
  }

  const chunks: Uint8Array[] = [];
  const reader = response.body.getReader();
  let length = 0;
  for (;;) {
    const result = await reader.read();
    if (result.done) break;
    length += result.value.byteLength;
    if (length > MAX_CREST_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(result.value);
  }
  if (!length) return null;

  const bytes = new Uint8Array(length);
  let cursor = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  return bytes;
}

async function usableProviderCrest(bytes: Uint8Array<ArrayBuffer>) {
  // API-Sports uses small PNGs. Inspect the fixed header before the browser decodes the body.
  if (bytes.byteLength < 24) return false;
  const header = new DataView(bytes.buffer);
  if (
    header.getUint32(0) !== 0x89504e47 ||
    header.getUint32(4) !== 0x0d0a1a0a ||
    header.getUint32(12) !== 0x49484452
  ) {
    return false;
  }
  const width = header.getUint32(16);
  const height = header.getUint32(20);
  if (!width || !height || width > 1024 || height > 1024) return false;

  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(hash), (value) => value.toString(16).padStart(2, '0')).join(
    '',
  );
  return !isKnownPlaceholderHash(hex);
}

async function rasterizeCrest(bytes: Uint8Array<ArrayBuffer>, mime: Asset['mime']) {
  const crest = new Image();
  crest.src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([bytes], { type: mime }));
  });
  await crest.decode();
  if (!crest.naturalWidth || !crest.naturalHeight) return null;

  const canvas = document.createElement('canvas');
  canvas.width = CREST_SIZE;
  canvas.height = CREST_SIZE;
  const context = canvas.getContext('2d');
  if (!context) return null;

  const scale = CREST_SIZE / Math.max(crest.naturalWidth, crest.naturalHeight);
  const width = crest.naturalWidth * scale;
  const height = crest.naturalHeight * scale;
  context.drawImage(crest, (CREST_SIZE - width) / 2, (CREST_SIZE - height) / 2, width, height);
  const png = canvas.toDataURL('image/png');
  return png.startsWith('data:image/png;base64,') ? png : null;
}

async function loadCrest(id: number) {
  for (const asset of crestAssets(id)) {
    try {
      const bytes = await bytesForCrest(asset);
      if (!bytes || (asset.mime === 'image/png' && !(await usableProviderCrest(bytes)))) continue;
      const crest = await rasterizeCrest(bytes, asset.mime);
      if (crest) return crest;
    } catch {
      // A crest is optional. Try the next same-origin asset without blocking image sharing.
    }
  }
  return null;
}

export async function loadTrackerShareCrests(
  clubIds: readonly number[],
): Promise<ReadonlyMap<number, string>> {
  const ids = [...new Set(clubIds)].filter(
    (id) => Number.isSafeInteger(id) && id > 0 && id <= 9_999_999_999,
  );
  const entries = await Promise.all(ids.map(async (id) => [id, await loadCrest(id)] as const));
  return new Map(entries.filter((entry): entry is readonly [number, string] => entry[1] !== null));
}
