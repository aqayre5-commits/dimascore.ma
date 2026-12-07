// All schedules and freshness windows use UTC. Age budgets include time for execution and jitter.
export const SCHEDULE_HEADER = 'x-dimascore-scheduled';
export const SCHEDULED_SOURCE = 'cloudflare-web';
export const LIVE_JOB = 'live-poller';
export const LIVE_SOURCE = 'node-live-poller';

export const scheduledJobs = {
  'reference-data': { cron: '0 3 * * *', maxAgeMinutes: 26 * 60 },
  teams: { cron: '15 3 * * *', maxAgeMinutes: 26 * 60 },
  'fixtures-schedule': { cron: '0,30 * * * *', maxAgeMinutes: 50 },
  standings: { cron: '15,45 * * * *', maxAgeMinutes: 50 },
  'top-scorers': { cron: '0 5 * * *', maxAgeMinutes: 26 * 60 },
  'fixture-details': { cron: '*/15 * * * *', maxAgeMinutes: 35 },
  'live-details': { cron: '*/15 * * * *', maxAgeMinutes: 35 },
  // Run player ratings between the regular fixture and standings batches.
  'fixture-ratings': { cron: '8,23,38,53 * * * *', maxAgeMinutes: 35 },
  'lions-abroad-stats': { cron: '8,23,38,53 * * * *', maxAgeMinutes: 35 },
  'finalize-stale': { cron: '5,20,35,50 * * * *', maxAgeMinutes: 35 },
  'lions-abroad-season-stats': { cron: '5,20,35,50 * * * *', maxAgeMinutes: 35 },
  'squads-refresh': { cron: '0 4 * * SUN', maxAgeMinutes: 8 * 24 * 60 },
} as const;

export type ScheduledJob = keyof typeof scheduledJobs;
export type IngestionOutcome = 'ok' | 'partial' | 'failed';
export const LIVE_HEARTBEAT_MINUTES = 3;
export const LIVE_FIXTURE_STALE_MINUTES = 10;
export const minute = 60_000;

interface Heartbeat {
  job: string;
  source: string;
  outcome: IngestionOutcome;
  completedAt: Date;
  lastSuccessAt: Date | null;
}

export function assessIngestion(rows: Heartbeat[], staleLiveFixtures: number, now: number) {
  const expected = [
    ...Object.entries(scheduledJobs).map(([job, { maxAgeMinutes }]) => ({
      job,
      source: SCHEDULED_SOURCE,
      maxAgeMinutes,
    })),
    { job: LIVE_JOB, source: LIVE_SOURCE, maxAgeMinutes: LIVE_HEARTBEAT_MINUTES },
  ];
  const alerts: string[] = [];
  const jobs = expected.map(({ job, source, maxAgeMinutes }) => {
    const row = rows.find((entry) => entry.job === job && entry.source === source);
    const expired = (date: Date | null) => !date || now - date.getTime() > maxAgeMinutes * minute;
    if (!row || expired(row.completedAt)) alerts.push(`missed_job:${job}`);
    if (row && row.outcome !== 'ok') alerts.push(`${row.outcome}_job:${job}`);
    if (row && expired(row.lastSuccessAt)) alerts.push(`stale_job:${job}`);
    return {
      job,
      source,
      maxAgeMinutes,
      lastOutcome: row?.outcome ?? null,
      lastCompletedAt: row?.completedAt ?? null,
      lastSuccessAt: row?.lastSuccessAt ?? null,
    };
  });
  if (staleLiveFixtures > 0) alerts.push('stuck_live_fixtures');
  return { status: alerts.length ? 'not_ready' : 'ready', alerts, staleLiveFixtures, jobs };
}
