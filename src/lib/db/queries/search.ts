import { and, or, sql, inArray, notInArray, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from '../schema';
import { escapeLikePattern } from '@/lib/utils/sql';
import { resolveCompetitionLogo } from '@/lib/constants/competition-logos';
import { usableLogoUrl } from '@/lib/logos/status';
import { resolveTeamLogo } from '@/lib/constants/team-logos';
import { flagImageSrc, nationalFlagCountry } from '@/lib/logos/flag-src';
import { TEAM_IDS } from '@/lib/constants/canonical-ids';
import { REGISTERED_NATIONAL_TEAM_IDS, teamHubKind } from '@/lib/team/hub-paths';

// ── Types ──

export interface SearchResultTeam {
  type: 'team';
  id: number;
  slug: string;
  name: Record<string, string>;
  code: string | null;
  logoUrl: string | null;
  isNational: boolean | null;
  countryCode: string | null;
}

export interface SearchResultPlayer {
  type: 'player';
  id: number;
  slug: string;
  name: Record<string, string>;
  firstname: string | null;
  lastname: string | null;
  position: string | null;
  photoUrl: string | null;
  currentTeamName: Record<string, string> | null;
  currentTeamLogoUrl: string | null;
}

export interface SearchResultCompetition {
  type: 'competition';
  id: number;
  slug: string;
  name: Record<string, string>;
  logoUrl: string | null;
  countryCode: string | null;
}

export interface SearchResults {
  teams: SearchResultTeam[];
  players: SearchResultPlayer[];
  competitions: SearchResultCompetition[];
}

// ── Query ──

export type TeamSearchScope = 'clubs' | 'national-teams';

const teamSuggestions = {
  clubs: [TEAM_IDS.RAJA, TEAM_IDS.WYDAD, 969, 962, 541, 529],
  'national-teams': [TEAM_IDS.MOROCCO_MEN, TEAM_IDS.MOROCCO_WOMEN, 1532, 32, 6, 2],
} satisfies Record<TeamSearchScope, number[]>;

async function searchTeams(
  db: NeonHttpDatabase<typeof schema>,
  pattern: string | null,
  limit: number,
  scope?: TeamSearchScope,
): Promise<SearchResultTeam[]> {
  const team = schema.teams;
  const parent = alias(team, 'team_parent');
  const suggestions = !pattern && scope ? teamSuggestions[scope] : undefined;
  const matchingTeam = suggestions
    ? inArray(team.id, suggestions)
    : sql`(
        ${team.name}->>'en' ILIKE ${pattern} OR
        ${team.name}->>'fr' ILIKE ${pattern} OR
        ${team.name}->>'ar' ILIKE ${pattern} OR
        ${team.shortName}->>'en' ILIKE ${pattern} OR
        ${team.shortName}->>'fr' ILIKE ${pattern} OR
        ${team.shortName}->>'ar' ILIKE ${pattern} OR
        ${team.code} ILIKE ${pattern}
      )`;
  const scopedTeam =
    scope === 'national-teams'
      ? or(eq(team.isNational, true), inArray(team.id, REGISTERED_NATIONAL_TEAM_IDS))
      : scope === 'clubs'
        ? and(
            sql`${team.isNational} IS NOT TRUE`,
            notInArray(team.id, REGISTERED_NATIONAL_TEAM_IDS),
          )
        : undefined;

  const rows = await db
    .select({
      id: team.id,
      slug: team.slug,
      name: team.name,
      code: team.code,
      logoUrl: sql<string | null>`COALESCE(${team.logoUrl}, ${parent.logoUrl})`,
      logoStatus: sql<
        import('@/lib/logos/status').LogoStatus | null
      >`COALESCE(${team.logoStatus}, ${parent.logoStatus})`,
      isNational: team.isNational,
      countryCode: team.countryCode,
    })
    .from(team)
    .leftJoin(parent, eq(team.parentTeamId, parent.id))
    .where(and(matchingTeam, scopedTeam))
    .limit(suggestions?.length ?? limit);

  if (suggestions) rows.sort((a, b) => suggestions.indexOf(a.id) - suggestions.indexOf(b.id));

  return rows.slice(0, limit).map((row) => {
    const isNational = teamHubKind(row) === 'national' ? true : row.isNational;
    return {
      type: 'team',
      ...row,
      isNational,
      countryCode: nationalFlagCountry(row.id, isNational, row.countryCode) ?? row.countryCode,
      logoUrl: flagImageSrc({ ...row, isNational, teamId: row.id }),
    };
  });
}

export async function searchAll(
  db: NeonHttpDatabase<typeof schema>,
  query: string,
  limit = 5,
  teamScope?: TeamSearchScope,
): Promise<SearchResults> {
  const trimmed = query.trim();
  const clampedLimit = Math.min(Math.max(limit, 1), 20);
  const pattern = trimmed.length >= 2 ? `%${escapeLikePattern(trimmed)}%` : null;

  if (teamScope) {
    const teams = await searchTeams(db, pattern, clampedLimit, teamScope);
    return { teams, players: [], competitions: [] };
  }
  if (!pattern) return { teams: [], players: [], competitions: [] };

  const teamParent = alias(schema.teams, 'team_parent');
  const [teams, players, competitions] = await Promise.all([
    searchTeams(db, pattern, clampedLimit),

    // Players: search name (en/fr/ar), firstname, lastname
    db
      .select({
        id: schema.players.id,
        slug: schema.players.slug,
        name: schema.players.name,
        firstname: schema.players.firstname,
        lastname: schema.players.lastname,
        position: schema.players.position,
        photoUrl: schema.players.photoUrl,
        photoStatus: schema.players.photoStatus,
        currentTeamId: schema.players.currentTeamId,
      })
      .from(schema.players)
      .where(
        sql`(
          ${schema.players.name}->>'en' ILIKE ${pattern} OR
          ${schema.players.name}->>'fr' ILIKE ${pattern} OR
          ${schema.players.name}->>'ar' ILIKE ${pattern} OR
          ${schema.players.firstname} ILIKE ${pattern} OR
          ${schema.players.lastname} ILIKE ${pattern}
        )`,
      )
      .limit(clampedLimit),

    // Competitions: search name (en/fr/ar)
    db
      .select({
        id: schema.competitions.id,
        slug: schema.competitions.slug,
        name: schema.competitions.name,
        logoUrl: schema.competitions.logoUrl,
        countryCode: schema.competitions.countryCode,
      })
      .from(schema.competitions)
      .where(
        sql`(
          ${schema.competitions.name}->>'en' ILIKE ${pattern} OR
          ${schema.competitions.name}->>'fr' ILIKE ${pattern} OR
          ${schema.competitions.name}->>'ar' ILIKE ${pattern}
        )`,
      )
      .limit(clampedLimit),
  ]);

  // Hydrate player team names in batch
  const teamIds = [
    ...new Set(players.map((p) => p.currentTeamId).filter((id): id is number => id != null)),
  ];
  const teamMap = new Map<
    number,
    {
      name: Record<string, string>;
      logoUrl: string | null;
      logoStatus?: import('@/lib/logos/status').LogoStatus | null;
    }
  >();

  if (teamIds.length > 0) {
    const teamRows = await db
      .select({
        id: schema.teams.id,
        name: schema.teams.name,
        logoUrl: sql<string | null>`COALESCE(${schema.teams.logoUrl}, ${teamParent.logoUrl})`,
        logoStatus: sql<
          import('@/lib/logos/status').LogoStatus | null
        >`COALESCE(${schema.teams.logoStatus}, ${teamParent.logoStatus})`,
      })
      .from(schema.teams)
      .leftJoin(teamParent, eq(schema.teams.parentTeamId, teamParent.id))
      .where(inArray(schema.teams.id, teamIds));

    for (const t of teamRows)
      teamMap.set(t.id, { name: t.name, logoUrl: t.logoUrl, logoStatus: t.logoStatus });
  }

  return {
    teams,
    players: players.map((p) => {
      const team = p.currentTeamId ? teamMap.get(p.currentTeamId) : null;
      return {
        type: 'player' as const,
        id: p.id,
        slug: p.slug,
        name: p.name,
        firstname: p.firstname,
        lastname: p.lastname,
        position: p.position,
        photoUrl: usableLogoUrl(p.photoUrl, p.photoStatus ?? null),
        currentTeamName: team?.name ?? null,
        currentTeamLogoUrl: resolveTeamLogo(
          p.currentTeamId,
          team?.logoUrl ?? null,
          team?.logoStatus ?? null,
        ),
      };
    }),
    competitions: competitions.map((c) => ({
      type: 'competition',
      ...c,
      logoUrl: resolveCompetitionLogo(c.id, c.logoUrl),
    })),
  };
}
