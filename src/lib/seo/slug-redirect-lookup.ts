import { eq } from 'drizzle-orm';
import { db } from '@/lib/db/client';
import { coaches, players } from '@/lib/db/schema';
import { entityLookupKey, type EntityRef } from '@/lib/seo/entity-http';
import { coachSlug, personDocumentPaths } from '@/lib/seo/person-paths';

/** Resolve the canonical and renderer in one lookup, before any HTML streams. */
export async function resolvePersonDocument(
  ref: EntityRef,
): Promise<ReturnType<typeof personDocumentPaths> | { error: 'missing' | 'unavailable' }> {
  const key = entityLookupKey(ref);
  if (key.by === 'impossible') return { error: 'missing' };

  try {
    if (ref.kind === 'coach' && key.by === 'id') {
      const [row] = await db
        .select({ name: coaches.name })
        .from(coaches)
        .where(eq(coaches.id, key.id))
        .limit(1);
      if (row) return personDocumentPaths(ref.locale, 'coach', coachSlug(row.name, key.id));
    }

    if (ref.kind === 'player') {
      const [row] = await db
        .select({ slug: players.slug })
        .from(players)
        .where(key.by === 'id' ? eq(players.id, key.id) : eq(players.slug, ref.slug))
        .limit(1);
      if (row) return personDocumentPaths(ref.locale, 'player', row.slug);
    }

    return { error: 'missing' };
  } catch {
    return { error: 'unavailable' };
  }
}
