import { NextResponse } from 'next/server';
import { db } from '@/lib/db/client';
import { getDataProvider } from '@/lib/data';
import { observeCron } from '@/lib/ops/observe-cron';
import { finalizeStaleFixtures } from '@/lib/ingestion/finalize-stale';
import { submitToIndexNow } from '@/lib/seo/indexnow';
import { matchPathFromSlug } from '@/lib/seo/match-slug';
import { lookupMatchSlug } from '@/lib/seo/match-slug-lookup';
import { BASE_URL } from '@/lib/constants/site';
import { locales } from '@/lib/i18n/config';

/**
 * Finalizes matches the live poller lost track of (stuck in a live/NS status
 * past kickoff). Safety net for the poller's "drops off the live feed → never
 * written to FT" gap. Dispatched by the Cloudflare web Worker.
 */
export const GET = observeCron('finalize-stale', async () => {
  try {
    const provider = getDataProvider();
    const result = await finalizeStaleFixtures(provider, db);

    // Notify IndexNow of canonical match URLs without affecting the fixture finalization result.
    if (process.env.VERCEL_ENV === 'production' && result.finalizedIds.length > 0) {
      const lookups = await Promise.allSettled(result.finalizedIds.map(lookupMatchSlug));
      const urls = lookups.flatMap((lookup) => {
        if (lookup.status !== 'fulfilled' || !lookup.value) return [];
        const slug = lookup.value;
        return locales.map((locale) => `${BASE_URL}${matchPathFromSlug(locale, slug)}`);
      });
      await submitToIndexNow(urls);
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
});
