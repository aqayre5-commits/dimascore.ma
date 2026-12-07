import { getDataProvider } from '@/lib/data';
import { db } from '@/lib/db/client';
import { syncLionsAbroadMatchStats } from '@/lib/ingestion/lions-abroad-match-stats';
import { refreshLionsAbroadSeasonStats } from '@/lib/ingestion/lions-abroad-season-stats';
import { observeCron } from '@/lib/ops/observe-cron';

export const GET = observeCron('lions-abroad-stats', async (request) => {
  const rawBatch = new URL(request.url).searchParams.get('seasonBatch');
  const batchIndex = rawBatch === null ? undefined : Number(rawBatch);
  if (rawBatch !== null && (!/^\d+$/.test(rawBatch) || !Number.isSafeInteger(batchIndex))) {
    return Response.json({ ok: false, error: 'Invalid season batch' }, { status: 400 });
  }

  const [match, season] = await Promise.allSettled([
    batchIndex === undefined ? syncLionsAbroadMatchStats(getDataProvider(), db) : null,
    refreshLionsAbroadSeasonStats({ batchIndex }),
  ]);
  const matches = match.status === 'fulfilled' ? match.value : { error: 'Match refresh failed' };
  const seasons = season.status === 'fulfilled' ? season.value : { error: 'Season refresh failed' };
  const failed =
    (match.status === 'rejected' ? 1 : (match.value?.failed ?? 0)) +
    (season.status === 'rejected' ? 1 : season.value.failed);
  const ok =
    season.status === 'fulfilled' || (match.status === 'fulfilled' && match.value !== null);
  const result = { ok, failed, matches, seasons };
  console.info(JSON.stringify({ event: 'lions_abroad_stats_sync', ...result }));
  return Response.json(result, { status: ok ? 200 : 500 });
});
