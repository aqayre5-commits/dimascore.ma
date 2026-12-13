import { and, desc, eq, gt, inArray } from 'drizzle-orm';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from '../schema';

type Db = NeonHttpDatabase<typeof schema>;

type CurrentTeam = {
  id: number;
  teamId: number | null;
  isNational: boolean | null;
};

/** The same current-club rule for a single profile and a whole squad. */
export async function resolvePlayerClubIds(db: Db, players: readonly CurrentTeam[]) {
  const clubIds = new Map<number, number>();
  const needsClub: number[] = [];
  for (const player of players) {
    if (player.teamId != null && player.isNational === false) {
      clubIds.set(player.id, player.teamId);
    } else {
      needsClub.push(player.id);
    }
  }
  if (needsClub.length === 0) return clubIds;

  const { squadMembers, teams, fixtures, fixturePlayerStats } = schema;
  const memberships = await db
    .select({ playerId: squadMembers.playerId, teamId: squadMembers.teamId })
    .from(squadMembers)
    .innerJoin(teams, eq(teams.id, squadMembers.teamId))
    .where(and(inArray(squadMembers.playerId, needsClub), eq(teams.isNational, false)));
  const multiple = new Set<number>();
  for (const { playerId, teamId } of memberships) {
    if (clubIds.has(playerId)) multiple.add(playerId);
    else clubIds.set(playerId, teamId);
  }
  if (multiple.size === 0) return clubIds;

  // A national-team sync may overwrite a player's raw club. If multiple club squads
  // still list the player, use the most recent completed appearance for one of those clubs.
  for (const id of multiple) clubIds.delete(id);
  const latest = await db
    .selectDistinctOn([fixturePlayerStats.playerId], {
      playerId: fixturePlayerStats.playerId,
      teamId: fixturePlayerStats.teamId,
    })
    .from(fixturePlayerStats)
    .innerJoin(fixtures, eq(fixtures.id, fixturePlayerStats.fixtureId))
    .innerJoin(
      squadMembers,
      and(
        eq(squadMembers.playerId, fixturePlayerStats.playerId),
        eq(squadMembers.teamId, fixturePlayerStats.teamId),
      ),
    )
    .innerJoin(teams, eq(teams.id, squadMembers.teamId))
    .where(
      and(
        inArray(fixturePlayerStats.playerId, [...multiple]),
        eq(teams.isNational, false),
        inArray(fixtures.statusCode, ['FT', 'AET', 'PEN']),
        gt(fixturePlayerStats.minutesPlayed, 0),
      ),
    )
    .orderBy(fixturePlayerStats.playerId, desc(fixtures.kickoffAt), desc(fixtures.id));
  for (const { playerId, teamId } of latest) clubIds.set(playerId, teamId);
  return clubIds;
}

/** Confirm only members whose profile resolves to the requesting club. */
export async function getVerifiedClubSquadIds(db: Db, teamId: number, playerIds: number[]) {
  if (playerIds.length === 0) return [];
  const { players, teams } = schema;
  const records = await db
    .select({ id: players.id, teamId: teams.id, isNational: teams.isNational })
    .from(players)
    .leftJoin(teams, eq(teams.id, players.currentTeamId))
    .where(inArray(players.id, playerIds));
  const clubs = await resolvePlayerClubIds(db, records);
  return playerIds.filter((id) => clubs.get(id) === teamId);
}
