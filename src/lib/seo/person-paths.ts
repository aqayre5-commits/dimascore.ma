import { slugify } from '@/lib/ingestion/slug';

export type PersonKind = 'player' | 'coach';

export function coachSlug(name: string, id: number): string {
  const base = slugify(name);
  return base ? `${base}-${id}` : String(id);
}

export function personHref(locale: string, kind: PersonKind, slug: string): string {
  return `/${locale}/${kind}/${slugify(slug)}`;
}

export function playerHref(locale: string, slug: string): string {
  return personHref(locale, 'player', slug);
}

/** The framework folders stay in place while the public routes migrate. */
export function personDocumentPaths(locale: string, kind: PersonKind, storedSlug: string) {
  const segment = kind === 'coach' ? 'entraineur' : 'joueur';
  return {
    canonical: personHref(locale, kind, storedSlug),
    renderer: `/${locale}/${segment}/${encodeURIComponent(storedSlug)}`,
  };
}
