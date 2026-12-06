import type { Locale } from '../i18n/config';
import { botolaFixtureRenderPath, botolaFixtureTeamSlugs } from './botola-fixture-pilot';

/**
 * Match URLs use `/{locale}/match/{home}-vs-{away}-{id}`.
 *
 * The trailing numeric ID is the stable, canonical key (resolution is by ID, so a stale/renamed
 * name-part redirects to the canonical slug).
 * The name-part is transliterated-Latin and identical across locales, so the ID stays byte-identical
 * in all three hreflang trees. Team slugs are stored as `name-id` (e.g. `real-betis-543`); the base
 * (`real-betis`) is the keyword part.
 */

/** Drop the trailing `-<id>` from a stored team slug → the keyword base (`real-betis-543` → `real-betis`). */
function teamSlugBase(teamSlug: string | null | undefined): string {
  return (teamSlug ?? '').replace(/-\d+$/, '');
}

/**
 * Keep the published team names for the Botola migration fixtures. A fixture with an unresolved
 * participant can still be reached by ID until both team slugs are available.
 */
export function buildMatchSlug(
  homeSlug: string | null | undefined,
  awaySlug: string | null | undefined,
  fixtureId: number,
): string {
  const [home, away] = botolaFixtureTeamSlugs(fixtureId) ?? [
    teamSlugBase(homeSlug),
    teamSlugBase(awaySlug),
  ];
  return home && away ? `${home}-vs-${away}-${fixtureId}` : `${fixtureId}`;
}

/**
 * Build hrefs for matches so internal links resolve directly to the canonical URL. Degrades to
 * `/{locale}/match/{id}` when team slugs aren't in scope — still resolvable, self-heals to canonical.
 */
export function matchHref(
  locale: string,
  fixture: { id: number; homeSlug?: string | null; awaySlug?: string | null },
): string {
  return matchPathFromSlug(locale, buildMatchSlug(fixture.homeSlug, fixture.awaySlug, fixture.id));
}

export function matchPathFromSlug(locale: string, slug: string): string {
  return `/${locale}/match/${encodeURIComponent(slug)}`;
}

export function switchBotolaFixtureLocale(pathname: string, locale: Locale): string | null {
  const path = new URL(pathname, 'https://dimascore.invalid').pathname;
  const legacyPath = botolaFixtureRenderPath(path);
  const id = /^\/(?:ar|en|fr)\/match\/(?:[^/]+-)?(\d+)\/?$/.exec(legacyPath)?.[1];
  if (!id) return null;
  const fixtureId = Number(id);
  const slug = buildMatchSlug(null, null, fixtureId);
  return slug === String(fixtureId) ? null : matchPathFromSlug(locale, slug);
}
