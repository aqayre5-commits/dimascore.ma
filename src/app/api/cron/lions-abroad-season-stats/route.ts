import { refreshLionsAbroadSeasonStats } from '@/lib/ingestion/lions-abroad-season-stats';
import { observeCron } from '@/lib/ops/observe-cron';

export const GET = observeCron('lions-abroad-season-stats', async () => {
  try {
    const seasons = await refreshLionsAbroadSeasonStats();
    const result = { ok: true, failed: seasons.failed, seasons };
    console.info(JSON.stringify({ event: 'lions_abroad_season_stats_sync', ...result }));
    return Response.json(result);
  } catch {
    console.error('Lions Abroad season stats refresh failed');
    return Response.json({ ok: false, error: 'Season refresh failed' }, { status: 500 });
  }
});
