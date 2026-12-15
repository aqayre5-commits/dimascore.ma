import { NextResponse } from 'next/server';
import { db } from '@/lib/db/client';
import { getDataProvider } from '@/lib/data';
import { observeCron } from '@/lib/ops/observe-cron';
import { finalizeStaleFixtures } from '@/lib/ingestion/finalize-stale';
import { SCHEDULE_HEADER, SCHEDULED_SOURCE } from '@/lib/ops/ingestion-policy';
import { drainIndexNowMatchChanges } from '@/lib/seo/indexnow-match-queue';

/**
 * Finalizes matches the live poller lost track of (stuck in a live/NS status
 * past kickoff). Safety net for the poller's "drops off the live feed → never
 * written to FT" gap. Dispatched by the Cloudflare web Worker.
 */
export const GET = observeCron('finalize-stale', async (request) => {
  try {
    const provider = getDataProvider();
    const result = await finalizeStaleFixtures(provider, db);

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  } finally {
    if (request.headers.get(SCHEDULE_HEADER) === SCHEDULED_SOURCE) {
      try {
        await drainIndexNowMatchChanges();
      } catch {
        console.error(JSON.stringify({ event: 'indexnow_match_queue_error' }));
      }
    }
  }
});
