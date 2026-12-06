import { entityLookupKey, type EntityRef } from '@/lib/seo/entity-http';

import { matchPathFromSlug } from './match-slug';

type SlugLookup = (fixtureId: number) => Promise<string | null>;

interface CacheEntry {
  slug: string | null;
  expires: number;
}

const TTL_MS = 60 * 60 * 1000; // 1h — team slugs essentially never change
const NEG_TTL_MS = 60 * 1000; // Newly ingested fixtures should become available promptly.
const MAX_ENTRIES = 5_000;

/** Per-instance LRU-ish cache in front of the DB slug lookup. */
export function createCachedSlugLookup(lookup: SlugLookup, now: () => number = Date.now) {
  const cache = new Map<number, CacheEntry>();
  return async function cachedLookup(fixtureId: number): Promise<string | null> {
    const hit = cache.get(fixtureId);
    if (hit && hit.expires > now()) return hit.slug;
    let slug: string | null;
    try {
      slug = await lookup(fixtureId);
    } catch (error) {
      if (hit?.slug) return hit.slug;
      throw error;
    }
    if (cache.size >= MAX_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(fixtureId, { slug, expires: now() + (slug ? TTL_MS : NEG_TTL_MS) });
    return slug;
  };
}

/** Resolve the actual match document before the App Router streams any HTML. */
export async function resolveMatchDocument(
  ref: EntityRef,
  lookup: SlugLookup,
): Promise<{ canonical: string } | { error: 'missing' | 'unavailable' }> {
  const key = entityLookupKey(ref);
  if (key.by !== 'id') return { error: 'missing' };
  let slug: string | null;
  try {
    slug = await lookup(key.id);
  } catch {
    return { error: 'unavailable' };
  }
  return slug ? { canonical: matchPathFromSlug(ref.locale, key.id, slug) } : { error: 'missing' };
}
