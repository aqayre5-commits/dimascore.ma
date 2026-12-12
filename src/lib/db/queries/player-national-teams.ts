import { and, eq, exists, gt, inArray, lte, max, or, sql } from 'drizzle-orm';
import { cacheLife } from 'next/cache';
import { REGISTERED_NATIONAL_TEAM_IDS } from '@/lib/team/hub-paths';
import { db } from '../client';
import { fixtures, fixturePlayerStats, squadMembers, teams, tournamentSquads } from '../schema';
import { getTeamTournamentSquad } from './team';

const nationalTeam = or(
  eq(teams.isNational, true),
  inArray(teams.id, REGISTERED_NATIONAL_TEAM_IDS),
);
const teamFields = {
  id: teams.id,
  slug: teams.slug,
  name: teams.name,
  shortName: teams.shortName,
  countryCode: teams.countryCode,
  isNational: teams.isNational,
};

export async function getPlayerNationalTeams(playerId: number) {
  'use cache';
  cacheLife('minutes');

  const providerSquad = exists(
    db
      .select({ playerId: squadMembers.playerId })
      .from(squadMembers)
      .where(and(eq(squadMembers.teamId, teams.id), eq(squadMembers.playerId, playerId))),
  );
  const tournamentRoster = exists(
    db
      .select({ playerId: tournamentSquads.playerId })
      .from(tournamentSquads)
      .where(and(eq(tournamentSquads.teamId, teams.id), eq(tournamentSquads.playerId, playerId))),
  );
  const [squadCandidates, appearances] = await Promise.all([
    db
      .select({ ...teamFields, providerSquad })
      .from(teams)
      .where(and(nationalTeam, or(providerSquad, tournamentRoster)))
      .orderBy(teams.id),
    db
      .select({ ...teamFields, latestKickoff: max(fixtures.kickoffAt) })
      .from(fixturePlayerStats)
      .innerJoin(teams, eq(teams.id, fixturePlayerStats.teamId))
      .innerJoin(fixtures, eq(fixtures.id, fixturePlayerStats.fixtureId))
      .where(
        and(
          eq(fixturePlayerStats.playerId, playerId),
          nationalTeam,
          gt(fixturePlayerStats.minutesPlayed, 0),
          or(eq(fixtures.homeTeamId, teams.id), eq(fixtures.awayTeamId, teams.id)),
          inArray(fixtures.statusCode, ['FT', 'AET', 'PEN']),
          lte(fixtures.kickoffAt, sql`now()`),
        ),
      )
      .groupBy(teams.id)
      .orderBy(sql`max(${fixtures.kickoffAt}) desc`, teams.id),
  ]);

  // The squad page prefers its latest curated tournament roster to the provider roster.
  const squad = (
    await Promise.all(
      squadCandidates.map(async (team) => {
        const tournament = await getTeamTournamentSquad(db, team.id);
        const listed = tournament
          ? tournament.players.some((player) => player.id === playerId)
          : team.providerSquad;
        return listed
          ? {
              ...team,
              tournament: tournament && {
                competitionId: tournament.competitionId,
                competitionName: tournament.competitionName,
                seasonYear: tournament.seasonYear,
              },
            }
          : null;
      }),
    )
  ).filter((team) => team != null);
  const squadIds = new Set(squad.map((team) => team.id));

  return {
    squad,
    appearances: appearances.filter((team) => !squadIds.has(team.id)),
  };
}
