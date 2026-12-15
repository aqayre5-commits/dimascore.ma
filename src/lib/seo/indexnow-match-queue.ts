import { sql } from 'drizzle-orm';
import { BASE_URL } from '@/lib/constants/site';
import { db } from '@/lib/db/client';
import { locales } from '@/lib/i18n/config';
import { matchIndexableSitemapCondition, TOP_TIER_FUTURE_DAYS } from '@/lib/seo/indexable';
import { submitToIndexNow, type IndexNowOutcome } from '@/lib/seo/indexnow';
import { buildMatchSlug, matchPathFromSlug } from '@/lib/seo/match-slug';

const MATCHES_PER_BATCH = 100;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

type MatchChange = {
  fixture_id: string;
  revision: string;
  attempts: number;
  changed_ms: number;
  kickoff_ms: number;
  home_slug: string | null;
  away_slug: string | null;
  indexable: boolean;
  full_time: boolean;
};

type Settlement = {
  fixture_id: string;
  revision: string;
  next_attempt_at: string | null;
  attempts: number;
};

async function claimMatchChanges(leaseToken: string): Promise<MatchChange[]> {
  const result = await db.execute<MatchChange>(sql`
    WITH lease AS (
      UPDATE indexnow_match_delivery
      SET lease_token = ${leaseToken}, available_at = now() + INTERVAL '3 minutes'
      WHERE singleton AND available_at <= now()
        AND EXISTS (SELECT 1 FROM indexnow_match_changes WHERE next_attempt_at <= now())
      RETURNING singleton
    ),
    due AS MATERIALIZED (
      SELECT changes.*
      FROM lease CROSS JOIN indexnow_match_changes AS changes
      JOIN fixtures ON fixtures.id = changes.fixture_id
      WHERE changes.next_attempt_at <= now()
      ORDER BY (fixtures.status_code = 'FT' AND fixtures.kickoff_at > now() - INTERVAL '1 day') DESC,
        changes.next_attempt_at, changes.fixture_id
      LIMIT ${MATCHES_PER_BATCH}
    )
    SELECT due.fixture_id::text, due.revision::text, due.attempts,
      (extract(epoch FROM due.changed_at) * 1000)::float8 AS changed_ms,
      (extract(epoch FROM fixtures.kickoff_at) * 1000)::float8 AS kickoff_ms,
      home_team.slug AS home_slug, away_team.slug AS away_slug,
      COALESCE(${matchIndexableSitemapCondition}, false) AS indexable,
      (fixtures.status_code = 'FT' AND fixtures.home_score IS NOT NULL
        AND fixtures.away_score IS NOT NULL) AS full_time
    FROM due
    JOIN fixtures ON fixtures.id = due.fixture_id
    LEFT JOIN teams AS home_team ON home_team.id = fixtures.home_team_id
    LEFT JOIN teams AS away_team ON away_team.id = fixtures.away_team_id
  `);
  return result.rows;
}

function waitForEligibility(change: MatchChange, now: number): string | null {
  const entersUpcomingWindow = change.kickoff_ms - TOP_TIER_FUTURE_DAYS * DAY;
  if (entersUpcomingWindow > now) return new Date(entersUpcomingWindow).toISOString();
  // Events, lineups and team slugs can arrive after a fixture is first saved.
  const lastChance = Math.max(change.changed_ms, entersUpcomingWindow) + 2 * DAY;
  return now < lastChance ? new Date(now + HOUR).toISOString() : null;
}

async function settleChanges(leaseToken: string, settlements: Settlement[], pauseMs: number) {
  await db.execute(sql`
    WITH lease AS (
      UPDATE indexnow_match_delivery
      SET lease_token = NULL, available_at = now() + ${pauseMs} * INTERVAL '1 millisecond'
      WHERE singleton AND lease_token = ${leaseToken}
      RETURNING singleton
    ),
    settled AS MATERIALIZED (
      SELECT data.*
      FROM lease CROSS JOIN jsonb_to_recordset(${JSON.stringify(settlements)}::jsonb)
        AS data(fixture_id bigint, revision bigint, next_attempt_at timestamptz, attempts integer)
    ),
    removed AS (
      DELETE FROM indexnow_match_changes AS changes
      USING settled
      WHERE changes.fixture_id = settled.fixture_id AND changes.revision = settled.revision
        AND settled.next_attempt_at IS NULL
    )
    UPDATE indexnow_match_changes AS changes
    SET next_attempt_at = settled.next_attempt_at, attempts = settled.attempts
    FROM settled
    WHERE changes.fixture_id = settled.fixture_id AND changes.revision = settled.revision
      AND settled.next_attempt_at IS NOT NULL
  `);
}

export async function drainIndexNowMatchChanges(): Promise<void> {
  if (process.env.VERCEL_ENV !== 'production' || process.env.DB_READ_ONLY === '1') return;

  const leaseToken = crypto.randomUUID();
  const changes = await claimMatchChanges(leaseToken);
  if (!changes.length) return;

  const ready = new Map<string, string[]>();
  for (const change of changes) {
    if (!change.indexable) continue;
    const slug = buildMatchSlug(change.home_slug, change.away_slug, Number(change.fixture_id));
    if (slug === change.fixture_id) continue;
    ready.set(
      change.fixture_id,
      locales.map((locale) => `${BASE_URL}${matchPathFromSlug(locale, slug)}`),
    );
  }

  const urls = [...ready.values()].flat();
  const outcome: IndexNowOutcome | undefined = urls.length
    ? await submitToIndexNow(urls)
    : undefined;
  const now = Date.now();
  // Rate limits and key failures apply to the sender, including newly queued matches.
  const pauseMs =
    outcome?.kind === 'retry'
      ? Math.max(outcome.status === 429 ? 15 * MINUTE : 0, outcome.retryAfterMs ?? 0)
      : outcome?.kind === 'rejected' && outcome.status === 403
        ? DAY
        : 0;
  const settlements = changes.map((change): Settlement => {
    const settlement = {
      fixture_id: change.fixture_id,
      revision: change.revision,
      attempts: change.attempts,
      next_attempt_at: null,
    };
    if (!ready.has(change.fixture_id)) {
      return { ...settlement, next_attempt_at: waitForEligibility(change, now) };
    }
    if (outcome?.kind === 'accepted') return settlement;
    if (outcome?.kind === 'rejected' && outcome.status !== 403) {
      // Keep rejected revisions visible without resending them on every cron run.
      return { ...settlement, attempts: change.attempts + 1, next_attempt_at: 'infinity' };
    }
    const backoff = 15 * MINUTE * 2 ** Math.min(change.attempts, 4);
    const retryAfter = outcome?.kind === 'retry' ? (outcome.retryAfterMs ?? 0) : 0;
    return {
      ...settlement,
      attempts: change.attempts + 1,
      next_attempt_at: new Date(now + Math.max(backoff, retryAfter, pauseMs)).toISOString(),
    };
  });

  if (outcome) {
    const receipt = {
      event: 'indexnow_match_delivery',
      batchId: leaseToken,
      outcome: outcome.kind,
      status: 'status' in outcome ? outcome.status : null,
      reason: 'reason' in outcome ? outcome.reason : undefined,
      urlCount: urls.length,
      fixtureIds: [...ready.keys()],
      fullTimeFixtureIds: changes
        .filter((change) => change.full_time && ready.has(change.fixture_id))
        .map((change) => change.fixture_id),
      pauseMs,
    };
    if (outcome.kind === 'accepted') console.info(JSON.stringify(receipt));
    else console.warn(JSON.stringify(receipt));
  }
  // A newer fixture revision must survive this delivery, even if it arrived during the POST.
  await settleChanges(leaseToken, settlements, pauseMs);
}
