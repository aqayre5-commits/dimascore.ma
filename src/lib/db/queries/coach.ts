import { cache } from 'react';
import { eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from '../schema';
import { usableLogoUrl } from '@/lib/logos/status';
import { resolveTeamLogo } from '@/lib/constants/team-logos';

export interface CareerEntry {
  team: { id: number; name: string; logo: string | null };
  start: string | null;
  end: string | null;
}

export interface CoachDetail {
  id: number;
  name: string;
  firstname: string | null;
  lastname: string | null;
  birthDate: string | null;
  nationalityCode: string | null;
  photoUrl: string | null;
  currentTeamId: number | null;
  career: CareerEntry[];
  currentTeam: {
    id: number;
    slug: string;
    isNational: boolean | null;
    countryCode: string | null;
    name: Record<string, string>;
    logoUrl: string | null;
  } | null;
}

// Cached per-request so generateMetadata and the page body share one DB query.
export const getCoachById = cache(getCoachByIdImpl);
async function getCoachByIdImpl(
  db: NeonHttpDatabase<typeof schema>,
  id: number,
): Promise<CoachDetail | null> {
  const coachTeamParent = alias(schema.teams, 'coach_team_parent');
  const rows = await db
    .select({
      id: schema.coaches.id,
      name: schema.coaches.name,
      firstname: schema.coaches.firstname,
      lastname: schema.coaches.lastname,
      birthDate: schema.coaches.birthDate,
      nationalityCode: schema.coaches.nationalityCode,
      photoUrl: schema.coaches.photoUrl,
      photoStatus: schema.coaches.photoStatus,
      currentTeamId: schema.coaches.currentTeamId,
      career: schema.coaches.career,
      teamId: schema.teams.id,
      teamSlug: schema.teams.slug,
      teamIsNational: schema.teams.isNational,
      teamCountryCode: schema.teams.countryCode,
      teamName: schema.teams.name,
      // own logo ?? parent club's logo (Phase 16 · Task G).
      teamLogoUrl: sql<
        string | null
      >`COALESCE(${schema.teams.logoUrl}, ${coachTeamParent.logoUrl})`,
      teamLogoStatus: sql<
        import('@/lib/logos/status').LogoStatus | null
      >`COALESCE(${schema.teams.logoStatus}, ${coachTeamParent.logoStatus})`,
    })
    .from(schema.coaches)
    .leftJoin(schema.teams, eq(schema.coaches.currentTeamId, schema.teams.id))
    .leftJoin(coachTeamParent, eq(schema.teams.parentTeamId, coachTeamParent.id))
    .where(eq(schema.coaches.id, id))
    .limit(1);

  if (rows.length === 0) return null;

  const row = rows[0];
  const rawCareer = (row.career ?? []) as CareerEntry[];

  return {
    id: row.id,
    name: row.name,
    firstname: row.firstname,
    lastname: row.lastname,
    birthDate: row.birthDate,
    nationalityCode: row.nationalityCode,
    photoUrl: usableLogoUrl(row.photoUrl, row.photoStatus ?? null),
    currentTeamId: row.currentTeamId,
    career: rawCareer,
    currentTeam:
      row.teamId && row.teamSlug
        ? {
            id: row.teamId,
            slug: row.teamSlug,
            isNational: row.teamIsNational,
            countryCode: row.teamCountryCode,
            name: row.teamName as Record<string, string>,
            logoUrl: resolveTeamLogo(row.teamId, row.teamLogoUrl, row.teamLogoStatus ?? null),
          }
        : null,
  };
}
