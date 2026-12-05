import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { expect, it, vi } from 'vitest';
import { getPlayerTransfers, getPlayerTrophies } from '@/lib/db/queries/player';
import * as schema from '@/lib/db/schema';

function mockPlayerRecords(rows: (string | null)[][]) {
  const client = neon('postgres://test:test@example.invalid/test', {
    arrayMode: true,
    fullResults: true,
  });
  const query = vi.spyOn(client, 'query').mockResolvedValue({
    command: 'SELECT',
    rowAsArray: true,
    rowCount: rows.length,
    fields: [],
    rows,
  });
  return { db: drizzle(client, { schema }), query };
}

it('groups only transfers with all the same details', async () => {
  const { db, query } = mockPlayerRecords([
    ['10', '2026-07-01', 'Loan', null, null, null],
    ['12', '2026-07-01', 'Loan', '€1m', null, null],
  ]);
  const rows = await getPlayerTransfers(db, 42);

  expect(query).toHaveBeenCalledTimes(1);
  expect(query.mock.calls[0][0]).toContain(
    'group by "transfers"."date", "transfers"."type", "transfers"."fee", "transfers"."from_team_id", "transfers"."to_team_id"',
  );
  expect(rows.map(({ id, fee }) => [id, fee])).toEqual([
    [10, null],
    [12, '€1m'],
  ]);
});

it('keeps different trophy finishes in the same competition and season', async () => {
  const { db, query } = mockPlayerRecords([
    ['20', 'Cup', null, '2026', 'Winner'],
    ['21', 'Cup', null, '2026', 'Runner-up'],
  ]);
  const rows = await getPlayerTrophies(db, 42);

  expect(query).toHaveBeenCalledTimes(1);
  expect(query.mock.calls[0][0]).toContain(
    'group by "player_trophies"."league", "player_trophies"."country", "player_trophies"."season", "player_trophies"."place"',
  );
  expect(rows.map(({ id, place }) => [id, place])).toEqual([
    [20, 'Winner'],
    [21, 'Runner-up'],
  ]);
});
