import { eq } from 'drizzle-orm';
import { db } from '@/lib/db/client';
import { teams } from '@/lib/db/schema';
import {
  getPlayersById,
  getTeamMatchSheets,
  getTeamTransfers,
  getTeamWindowRows,
  teamMatchSheetPlayerIds,
} from '@/lib/db/queries/team-page';
import { getTeamSquad, getTeamTournamentSquad } from '@/lib/db/queries/team';
import { createExistenceCache, entityLookupKey, type Existence } from '@/lib/seo/entity-http';
import { clubCountryCode, clubCountrySlug } from './club-countries';
import {
  hubPath,
  requestedTeamSlug,
  teamHubKind,
  teamHubRenderPath,
  type PathTab,
  type TeamRequest,
} from './hub-paths';
import { buildTallies, hubName, teamFixtureScope } from './page-model';

type RoutedTeam = {
  id: number;
  slug: string;
  isNational: boolean | null;
  countryCode: string | null;
};

const teamsByUrl = new Map<string, { team: RoutedTeam | null; expires: number }>();
const sectionExists = createExistenceCache();

async function findTeam(key: ReturnType<typeof entityLookupKey>, slug: string) {
  if (key.by === 'impossible') return null;
  const cacheKey = key.by === 'id' ? `id:${key.id}` : `slug:${slug}`;
  const hit = teamsByUrl.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.team;
  try {
    const [row] = await db
      .select({
        id: teams.id,
        slug: teams.slug,
        isNational: teams.isNational,
        countryCode: teams.countryCode,
      })
      .from(teams)
      .where(key.by === 'id' ? eq(teams.id, key.id) : eq(teams.slug, slug))
      .limit(1);
    if (teamsByUrl.size >= 5_000) {
      const oldest = teamsByUrl.keys().next().value;
      if (oldest !== undefined) teamsByUrl.delete(oldest);
    }
    teamsByUrl.set(cacheKey, {
      team: row ?? null,
      expires: Date.now() + (row ? 5 * 60_000 : 60_000),
    });
    return row ?? null;
  } catch (error) {
    if (hit?.team) return hit.team;
    throw error;
  }
}

async function hasSection(team: RoutedTeam, tab: PathTab): Promise<boolean> {
  const national = teamHubKind(team) === 'national';
  if (tab === 'squad') {
    const [squad, tournament] = await Promise.all([
      getTeamSquad(db, team.id),
      national ? getTeamTournamentSquad(db, team.id) : null,
    ]);
    return Boolean(squad.length || tournament?.players.length);
  }
  if (tab === 'transfers' && national) return false;
  const now = Date.now();
  const rows = await getTeamWindowRows(db, team.id, new Date(now).getUTCFullYear() - 2);
  const { season, fixtures, tallyScope } = teamFixtureScope(rows, national, now);
  if (tab === 'matches') return fixtures.length > 0;
  if (tab === 'transfers') {
    const moves = await getTeamTransfers(db, team.id, `${season}-06-01`);
    const players = await getPlayersById(db, [
      ...new Set(moves.flatMap((m) => (m.playerId == null ? [] : [m.playerId]))),
    ]);
    return players.size > 0;
  }

  const sheets = await getTeamMatchSheets(
    db,
    team.id,
    tallyScope.map((fixture) => fixture.id),
  );
  const players = await getPlayersById(db, [...teamMatchSheetPlayerIds(sheets)]);
  return (
    buildTallies(
      team.id,
      tallyScope,
      sheets.events,
      sheets.lineups,
      (id) => hubName(players.get(id)?.name, 'en') || null,
    ).length > 0
  );
}

export async function resolveTeamRequest(
  ref: TeamRequest,
): Promise<{ status: Existence; destination?: string; renderer?: string }> {
  if (!ref.tab || !ref.slug) return { status: 'missing' };
  const tab = ref.tab;
  try {
    const lookupSlug = requestedTeamSlug(ref.slug);
    const team = await findTeam(
      entityLookupKey({ ...ref, kind: 'team', slug: lookupSlug }),
      lookupSlug,
    );
    if (!team) return { status: 'missing' };
    const kind = teamHubKind(team);
    const countryCode = kind === 'club' ? clubCountryCode(team.id, team.countryCode) : null;
    if (ref.clubCountry && ref.clubCountry !== clubCountrySlug(countryCode)) {
      return { status: 'missing' };
    }
    if (tab !== 'overview') {
      const status = await sectionExists(`team:${team.id}:${tab}`, async () =>
        (await hasSection(team, tab)) ? 'found' : 'missing',
      );
      if (status !== 'found') return { status };
    }
    const canonical = hubPath(ref.locale, kind, team.slug, tab, countryCode);
    if (ref.alias || ref.kind !== kind || (ref.pathname != null && ref.pathname !== canonical))
      return { status: 'found', destination: canonical };
    const renderer = teamHubRenderPath(ref.locale, kind, team.slug, tab);
    return { status: 'found', ...(renderer !== canonical && { renderer }) };
  } catch {
    return { status: 'unavailable' };
  }
}
