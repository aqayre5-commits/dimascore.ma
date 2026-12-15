import data from '@/lib/seo/botola-fixture-url-data.json';
import { botolaFixtureRenderPath } from '@/lib/seo/botola-fixture-pilot';
import { buildMatchSlug, matchHref, switchBotolaFixtureLocale } from '@/lib/seo/match-slug';
import { describe, expect, it, vi } from 'vitest';
import { parseEntityPath } from '@/lib/seo/entity-http';
import { createCachedSlugLookup, resolveMatchDocument } from '@/lib/seo/match-redirect';

describe('resolveMatchDocument', () => {
  it('consolidates bare and stale-slug links to the match in the same locale', async () => {
    const lookup = vi.fn(async (id: number) => buildMatchSlug('senegal-13', 'tunisia-28', id));
    for (const [request, locale] of [
      ['/match/42', 'en'],
      ['/ar/match/42', 'ar'],
      ['/fr/match/old-name-42', 'fr'],
      ['/en/match/senegal-tunisia-42', 'en'],
    ]) {
      expect(await resolveMatchDocument(parseEntityPath(request)!, lookup)).toEqual({
        canonical: `/${locale}/match/senegal-vs-tunisia-42`,
      });
    }
  });

  it('consolidates Arabic pilot aliases on the same stable fixture ID', async () => {
    const canonical = '/ar/match/wydad-ac-vs-maghreb-fes-1651759';
    const lookup = async (id: number) => buildMatchSlug('wydad-ac-968', 'maghreb-fes', id);
    const publishedArabic = '/ar/مباراة/الوداد-الرياضي-ضد-المغرب-الفاسي-1651759';
    for (const path of [
      '/ar/match/1651759',
      '/ar/match/wydad-ac-maghreb-fes-1651759',
      '/ar/match/wydad-ac-v-maghreb-fes-1651759',
      '/ar/match/الوداد-الرياضي-ضد-المغرب-الفاسي-1651759',
      encodeURI(publishedArabic),
      encodeURI(publishedArabic).toLowerCase(),
      canonical,
    ]) {
      expect(
        await resolveMatchDocument(parseEntityPath(botolaFixtureRenderPath(path))!, lookup),
      ).toEqual({ canonical });
    }
    for (const path of [
      '/fr/match/1651759',
      '/fr/match/wydad-ac-contre-maghreb-fes-1651759',
      '/fr/match/wydad-ac-v-maghreb-fes-1651759',
    ]) {
      expect(await resolveMatchDocument(parseEntityPath(path)!, lookup)).toEqual({
        canonical: '/fr/match/wydad-ac-vs-maghreb-fes-1651759',
      });
    }
  });

  it('uses a localized bare ID when the feed has no team slugs', async () => {
    expect(await resolveMatchDocument(parseEntityPath('/match/42')!, async () => '42')).toEqual({
      canonical: '/en/match/42',
    });
  });

  it('distinguishes missing matches from an unreachable database', async () => {
    const ref = parseEntityPath('/fr/match/42')!;
    expect(await resolveMatchDocument(ref, async () => null)).toEqual({ error: 'missing' });
    expect(
      await resolveMatchDocument(ref, async () => {
        throw new Error('db down');
      }),
    ).toEqual({ error: 'unavailable' });
  });

  it('avoids looking up impossible IDs', async () => {
    const lookup = vi.fn(async () => 'a-b-42');
    const ref = parseEntityPath('/en/match/99999999999')!;
    expect(await resolveMatchDocument(ref, lookup)).toEqual({ error: 'missing' });
    expect(lookup).not.toHaveBeenCalled();
  });
});

it('redirects every migrated snapshot fixture directly to its own language and stable ID', async () => {
  const locales = ['en', 'fr', 'ar'] as const;
  const tests = Object.keys(data.fixtures)
    .map(Number)
    .flatMap((id) =>
      locales.map(async (locale) => {
        const lookup = async (fixtureId: number) =>
          buildMatchSlug('former-home', 'former-away', fixtureId);
        const canonical = matchHref(locale, { id });
        expect(canonical).toMatch(new RegExp(`^/${locale}/match/[a-z0-9-]+-vs-[a-z0-9-]+-${id}$`));
        expect(canonical.slice(3)).toBe(matchHref('en', { id }).slice(3));
        expect(
          await resolveMatchDocument(parseEntityPath(`/${locale}/match/${id}`)!, lookup),
        ).toEqual({ canonical });
        expect(
          await resolveMatchDocument(
            parseEntityPath(`/${locale}/match/former-name-${id}`)!,
            lookup,
          ),
        ).toEqual({ canonical });
      }),
    );
  await Promise.all(tests);
});

describe('createCachedSlugLookup', () => {
  it('caches hits and expires misses sooner', async () => {
    let t = 0;
    const inner = vi.fn(async (id: number) => (id === 1 ? 'a-b-1' : null));
    const cached = createCachedSlugLookup(inner, () => t);
    await cached(1);
    await cached(1);
    await cached(2);
    await cached(2);
    expect(inner).toHaveBeenCalledTimes(2);
    t += 61 * 1000;
    await cached(1);
    await cached(2);
    expect(inner).toHaveBeenCalledTimes(3);
  });
});

it('switches the round-nine fixture to the correct same-ID URL in each language', () => {
  const match = '/ar/مباراة/المغرب-التطواني-ضد-اتحاد-تواركة-1651751';
  expect(switchBotolaFixtureLocale(match, 'en')).toBe(
    '/en/match/moghreb-tetouan-vs-uts-rabat-1651751',
  );
  expect(switchBotolaFixtureLocale(match, 'fr')).toBe(
    '/fr/match/moghreb-tetouan-vs-uts-rabat-1651751',
  );
  expect(switchBotolaFixtureLocale('/en/match/1651751', 'ar')).toBe(
    '/ar/match/moghreb-tetouan-vs-uts-rabat-1651751',
  );
  expect(switchBotolaFixtureLocale('/ar/match/1651748', 'ar')).toBe(
    '/ar/match/ittihad-tanger-vs-hassania-agadir-1651748',
  );
  expect(switchBotolaFixtureLocale('/ar/match/42', 'ar')).toBeNull();
});
