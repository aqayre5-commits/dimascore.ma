import { getDataProvider } from '@/lib/data';
import { db } from '@/lib/db/client';
import { syncLionsAbroadMatchStats } from '@/lib/ingestion/lions-abroad-match-stats';
import { observeCron } from '@/lib/ops/observe-cron';

export const GET = observeCron('lions-abroad-stats', async () => {
  try {
    const matches = await syncLionsAbroadMatchStats(getDataProvider(), db);
    const result = { ok: true, failed: matches.failed, matches };
    console.info(JSON.stringify({ event: 'lions_abroad_stats_sync', ...result }));
    return Response.json(result);
  } catch {
    console.error('Lions Abroad match stats refresh failed');
    return Response.json({ ok: false, error: 'Match refresh failed' }, { status: 500 });
  }
});
