import { and, eq } from 'drizzle-orm';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import type { DataProvider } from '@/lib/data/provider';
import type { NormalizedStandingEntry } from '@/lib/data/types';
import { expectedProviderStandingsTeams } from '@/lib/standings/provider-snapshot';
import * as schema from '@/lib/db/schema';
import type { SyncStats } from './types';

// ─── Mapper (exported for testing) ───

export function mapStandingToInsert(
  entry: NormalizedStandingEntry,
  competitionId: number,
  seasonYear: number,
  groupLabelOverride?: string,
) {
  return {
    competitionId,
    seasonYear,
    groupLabel: (groupLabelOverride ?? entry.group ?? '').trim(),
    teamId: entry.team.id,
    rank: entry.rank,
    points: entry.points,
    played: entry.all.played,
    won: entry.all.win,
    drawn: entry.all.draw,
    lost: entry.all.lose,
    goalsFor: entry.all.goalsFor,
    goalsAgainst: entry.all.goalsAgainst,
    goalDiff: entry.goalsDiff,
    form: entry.form,
    description: entry.description,
    providerUpdatedAt:
      entry.providerUpdatedAt && Number.isFinite(Date.parse(entry.providerUpdatedAt))
        ? new Date(entry.providerUpdatedAt)
        : null,
  };
}

/**
 * Some multi-group cups (e.g. UEFA Nations League) come back as separate 4-team group arrays whose
 * `group` label repeats across leagues ("Group 1" in League A, B, C, D…). Left as-is they collapse
 * into one table per label. When labels collide across the group arrays, disambiguate by
 * reconstructing the league (reset the counter each time the group number returns to 1) →
 * "League A · Group 1". Cups with already-distinct labels ("Group A"/"Group B") are unchanged.
 */
export function disambiguateGroupLabels(groups: NormalizedStandingEntry[][]): string[] {
  const raw = groups.map((g) => (g[0]?.group ?? '').trim());
  const counts = new Map<string, number>();
  for (const l of raw) counts.set(l, (counts.get(l) ?? 0) + 1);
  const collides = [...counts.values()].some((c) => c > 1);
  if (!collides) return raw;
  const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  let leagueIdx = -1;
  return raw.map((l) => {
    const n = /(\d+)/.exec(l)?.[1];
    if (n === '1') leagueIdx += 1;
    const letter = LETTERS[leagueIdx] ?? String(leagueIdx + 1);
    return `League ${letter} · ${l}`;
  });
}

// ─── Sync ───

export async function syncStandings(
  provider: DataProvider,
  db: NeonHttpDatabase<typeof schema>,
  params: { leagueId: number; season: number },
): Promise<SyncStats> {
  const groups = await provider.getStandings({
    league: params.leagueId,
    season: params.season,
  });
  const groupLabels = disambiguateGroupLabels(groups);
  const incoming = groups.flatMap((group, i) =>
    group.map((entry) =>
      mapStandingToInsert(entry, params.leagueId, params.season, groupLabels[i]),
    ),
  );
  const rows = [
    ...new Map(incoming.map((row) => [JSON.stringify([row.groupLabel, row.teamId]), row])).values(),
  ];
  if (rows.length === 0) return { inserted: 0, updated: 0 };

  const edition = and(
    eq(schema.standings.competitionId, params.leagueId),
    eq(schema.standings.seasonYear, params.season),
  );
  const existing = await db
    .select({ teamId: schema.standings.teamId })
    .from(schema.standings)
    .where(edition);
  const teams = new Set(rows.map((row) => row.teamId));
  const expectedTeams = expectedProviderStandingsTeams(params.leagueId);
  if (
    expectedTeams &&
    params.season === 2026 &&
    (groups.length !== 1 || incoming.length !== expectedTeams || teams.size !== expectedTeams)
  ) {
    throw new Error(
      `Incomplete standings snapshot for league ${params.leagueId}, season ${params.season}`,
    );
  }
  if (existing.some((row) => row.teamId != null && !teams.has(row.teamId))) {
    throw new Error('Standings response is missing teams from the previous snapshot');
  }
  // Record provenance only on this validated provider write, never on synthetic or legacy rows.
  const observedAt = new Date();
  await db.batch([
    db.delete(schema.standings).where(edition),
    db
      .insert(schema.standings)
      .values(rows.map((row) => ({ ...row, providerObservedAt: observedAt }))),
  ]);
  return { inserted: 0, updated: rows.length };
}
