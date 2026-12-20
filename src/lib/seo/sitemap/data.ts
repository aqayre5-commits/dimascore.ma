import { playerHref } from '@/lib/seo/person-paths';
import type { MetadataRoute } from 'next';
import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/lib/db/client';
import { botolaRoundPath, BOTOLA_URL_SEASON } from '@/lib/seo/botola-round-urls';
import { botolaTrackerPath } from '@/lib/seo/botola-tracker-paths';
import { leagueTrackerHref } from '@/lib/competitions/league-navigation';
import { getSitemapTrackerEditions } from '@/lib/competitions/standings-tracker-data';
import { supportsLeagueStandingsTracker } from '@/lib/competitions/standings-tracker-policy';
import { buildMatchSlug, matchPathFromSlug } from '@/lib/seo/match-slug';
import {
  playerIndexableSitemapCondition,
  teamIndexableSitemapCondition,
  matchIndexableSitemapCondition,
  isMoroccoMatchesIndexingTarget,
  MOROCCO_MATCHES_INDEX_LOCALE,
} from '@/lib/seo/indexable';
import { defaultLocale, locales, type Locale } from '@/lib/i18n/config';
import { ALL_ENTRIES, isDomesticLeague } from '@/lib/constants/competitions-mega-menu';
import { findCupContentBySlug, findEditionYearBySlug } from '@/lib/constants/cup-content';
import { canonicalCompetitionPath, competitionEditionPath } from '@/lib/seo/competition-canonical';
import { competitionCalendarPath } from '@/lib/seo/competition-extra-sections';
import { calendarFixtureCondition } from '@/lib/seo/competition-calendar-policy';
import { championsLeagueStatsSeasonCondition } from '@/lib/seo/champions-league-section-data';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { indexableCompetitionEditions } from '@/lib/seo/competition-season-indexability';
import { competitionPublicSeasons } from '@/lib/seo/competition-http';
import { competitionRoundSlugs, supportsCompetitionBracket } from '@/lib/seo/competition-rounds';
import { pathSlot } from '@/lib/competitions/group-stage';
import { BASE_URL } from '@/lib/constants/site';
import { getDirectoryCountries } from '@/lib/directory/country';
import { countryDirectoryPath, lionsAbroadPath } from '@/lib/seo/country-directory-url';
import { hubPath, teamHref } from '@/lib/team/hub-paths';
import { resolveTeamRequest } from '@/lib/team/team-request';
import {
  BOTOLA_SEASON_OPENER_COMPETITION_ID,
  botolaSeasonOpenerPath,
} from '@/lib/seo/botola-season-opener';
import { botolaClassementPath } from '@/lib/seo/botola-classement';
import { botola2ClassementPath } from '@/lib/seo/botola-2-classement';
import { botolaMatchsPath } from '@/lib/seo/botola-matchs';
import { CHUNK_SIZE, monthRange, planChunks, type SitemapChunk } from './chunks';

/**
 * Sitemap data layer. Inclusion is exactly the indexable.ts conditions (the same SQL each page's
 * robots.index runs), so every sitemap URL is indexable and every indexable URL is in the sitemap.
 *
 * lastmod is a real data timestamp, never "now":
 *   - match:   GREATEST(updated_at, details_synced_at), capped at NOW()
 *   - team:    lastmod of the team's latest kicked-off fixture
 *   - player:  lastmod of their current team's latest kicked-off fixture (omitted if no team)
 *   - hubs:    lastmod of the latest kicked-off fixture in that competition (home: any fixture)
 *   - footer/legal pages: omitted (no reliable change date)
 */

type ChangeFreq = MetadataRoute.Sitemap[number]['changeFrequency'];
type Entry = MetadataRoute.Sitemap[number];

const baseUrl = BASE_URL;

/** Real per-fixture change time, never in the future. Unqualified columns → FROM fixtures. */
const FIXTURE_LASTMOD = sql`LEAST(GREATEST(updated_at, COALESCE(details_synced_at, updated_at)), NOW())`;

const COMPETITION_TIERS: { priority: number; ids: number[] }[] = [
  { priority: 1.0, ids: [1] }, // World Cup 2026
  { priority: 0.95, ids: [200, 201, 822] }, // Morocco — Botola Pro, Botola 2, Coupe du Trône
  { priority: 0.9, ids: [6, 922] }, // AFCON, WAFCON
  { priority: 0.85, ids: [2, 3, 848, 39, 140, 78, 135, 61] }, // UEFA cups + top European leagues
];

const FEATURED_TEAM_ID = 31;

const TRACKER_COMPETITIONS = new Map(
  ALL_ENTRIES.filter(({ competitionId }) => supportsLeagueStandingsTracker(competitionId)).map(
    (competition) => [competition.competitionId, competition],
  ),
);

const STATIC_ROUTES: { path: string; priority: number; changeFrequency: ChangeFreq }[] = [
  { path: 'tournaments', priority: 0.8, changeFrequency: 'daily' },
  { path: 'countries', priority: 0.8, changeFrequency: 'weekly' },
  { path: 'about', priority: 0.5, changeFrequency: 'monthly' },
  { path: 'faq', priority: 0.5, changeFrequency: 'monthly' },
  { path: 'contact', priority: 0.4, changeFrequency: 'yearly' },
  { path: 'privacy', priority: 0.3, changeFrequency: 'yearly' },
  { path: 'legal', priority: 0.3, changeFrequency: 'yearly' },
  { path: 'terms', priority: 0.3, changeFrequency: 'yearly' },
  { path: 'cookies', priority: 0.3, changeFrequency: 'yearly' },
];

function toDate(v: unknown): Date | undefined {
  if (v == null) return undefined;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/**
 * One <url> per locale (fr, en, ar), each with reciprocal hreflang alternates and
 * x-default on the default language URL. lastModified is the caller's data timestamp, shared
 * by the three locs — never "now".
 *
 * Match URLs use matchIndexableSitemapCondition, the same SQL as robots.index.
 * A finished match older than FINISHED_MATCH_MAX_AGE_MONTHS is included only when
 * it is on the allow-list and has events or lineups. The page still returns 200.
 */
export function entry(
  pathFor: (locale: Locale) => string,
  opts: { priority: number; changeFrequency: ChangeFreq; lastModified?: Date },
): Entry[] {
  const languages: Record<string, string> = {};
  for (const loc of locales) languages[loc] = new URL(pathFor(loc), baseUrl).href;
  languages['x-default'] = languages[defaultLocale];
  return locales.map((loc) => {
    const e: Entry = {
      url: languages[loc],
      changeFrequency: opts.changeFrequency,
      priority: opts.priority,
      alternates: { languages },
    };
    if (opts.lastModified) e.lastModified = opts.lastModified;
    return e;
  });
}

async function rows<T>(query: SQL): Promise<T[]> {
  const res = await db.execute(query);
  return res.rows as T[];
}

/**
 * team_id → lastmod of its latest kicked-off fixture (~1.5k rows). Joined in JS: a SQL join of
 * this aggregate onto players was planned as a nested loop (~3 s for one 10k chunk).
 */
async function getTeamLastmodMap(): Promise<Map<number, Date | undefined>> {
  const list = await rows<{ team_id: number | string; lm: string | Date | null }>(sql`
    SELECT team_id, MAX(lm) AS lm FROM (
      SELECT home_team_id AS team_id, ${FIXTURE_LASTMOD} AS lm FROM fixtures WHERE kickoff_at <= NOW()
      UNION ALL
      SELECT away_team_id AS team_id, ${FIXTURE_LASTMOD} AS lm FROM fixtures WHERE kickoff_at <= NOW()
    ) x WHERE team_id IS NOT NULL GROUP BY team_id`);
  return new Map(list.map((r) => [Number(r.team_id), toDate(r.lm)]));
}

// ── Counts → chunk plan ──

export async function getSitemapChunks(): Promise<SitemapChunk[]> {
  const [teamRows, playerRows, monthRows] = await Promise.all([
    rows<{ n: number | string }>(
      sql`SELECT COUNT(*) AS n FROM teams WHERE ${teamIndexableSitemapCondition}`,
    ),
    rows<{ n: number | string }>(
      sql`SELECT COUNT(*) AS n FROM players WHERE slug IS NOT NULL AND ${playerIndexableSitemapCondition}`,
    ),
    rows<{ month: string; n: number | string }>(sql`
      SELECT to_char(kickoff_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month, COUNT(*) AS n
      FROM fixtures
      WHERE ${matchIndexableSitemapCondition}
      GROUP BY 1`),
  ]);
  return planChunks({
    teams: Number(teamRows[0]?.n ?? 0),
    players: Number(playerRows[0]?.n ?? 0),
    matchesByMonth: monthRows.map((r) => ({ month: r.month, count: Number(r.n) })),
  });
}

/** Chunk list + a real lastmod per chunk, for the sitemap index. */
export async function getSitemapIndexEntries(): Promise<{ id: string; lastModified?: Date }[]> {
  const [chunks, monthLm, globalLm] = await Promise.all([
    getSitemapChunks(),
    rows<{ month: string; lm: string | Date | null }>(sql`
      SELECT to_char(kickoff_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month, MAX(${FIXTURE_LASTMOD}) AS lm
      FROM fixtures
      WHERE ${matchIndexableSitemapCondition}
      GROUP BY 1`),
    rows<{ lm: string | Date | null }>(
      sql`SELECT MAX(${FIXTURE_LASTMOD}) AS lm FROM fixtures WHERE kickoff_at <= NOW()`,
    ),
  ]);
  const byMonth = new Map(monthLm.map((r) => [r.month, toDate(r.lm)]));
  const global = toDate(globalLm[0]?.lm);
  return chunks.map((c) => ({
    id: c.id,
    // Paged match months share the month's lastmod; static/teams/players move with live data.
    lastModified: c.kind === 'matches' ? byMonth.get(c.month) : global,
  }));
}

// ── Chunk bodies ──

async function staticEntries(): Promise<Entry[]> {
  const [
    compLm,
    globalLm,
    editionRounds,
    eligibleEditions,
    availableTables,
    playerEditions,
    trackerEditions,
  ] = await Promise.all([
    rows<{ competition_id: number | string; lm: string | Date | null }>(sql`
      SELECT competition_id, MAX(${FIXTURE_LASTMOD}) AS lm
      FROM fixtures WHERE kickoff_at <= NOW() AND competition_id IS NOT NULL
      GROUP BY competition_id`),
    rows<{ lm: string | Date | null }>(
      sql`SELECT MAX(${FIXTURE_LASTMOD}) AS lm FROM fixtures WHERE kickoff_at <= NOW()`,
    ),
    rows<{
      competition_id: number | string;
      year: number;
      current: boolean | null;
      start_date: string | null;
      end_date: string | null;
      type: string;
      round: string | null;
      round_number: number | null;
      fixture_count: string | number;
      calendar_fixture_count: string | number;
      lm: string | Date | null;
    }>(sql`
      SELECT s.competition_id, s.year, s.is_current AS current,
        s.start_date::text AS start_date, s.end_date::text AS end_date, c.type,
        fixtures.round, fixtures.round_number, COUNT(fixtures.id) AS fixture_count,
        COUNT(fixtures.id) FILTER (WHERE ${calendarFixtureCondition}) AS calendar_fixture_count,
        MAX(LEAST(GREATEST(fixtures.updated_at, COALESCE(fixtures.details_synced_at, fixtures.updated_at)), NOW())) AS lm
      FROM seasons s
      JOIN competitions c ON c.id = s.competition_id
      LEFT JOIN fixtures ON fixtures.competition_id = s.competition_id AND fixtures.season_year = s.year
      GROUP BY s.competition_id, s.year, s.is_current, s.start_date, s.end_date,
        c.type, fixtures.round, fixtures.round_number
      ORDER BY s.year DESC`),
    rows<{ competition_id: number | string; year: number }>(indexableCompetitionEditions),
    rows<{ competition_id: number | string; season_year: number }>(sql`
      SELECT competition_id, season_year FROM standings
      WHERE team_id IS NOT NULL AND lower(trim(group_label)) <> 'group stage'
        AND lower(group_label) NOT LIKE '%ranking%'
      GROUP BY competition_id, season_year
      UNION
      SELECT competition_id, season_year FROM fixtures
      WHERE status_code IN ('FT', 'AET', 'PEN', 'AWD', 'WO')
        AND home_score IS NOT NULL AND away_score IS NOT NULL
        AND home_team_id IS NOT NULL AND away_team_id IS NOT NULL
      GROUP BY competition_id, season_year`),
    rows<{ competition_id: number | string; season_year: number }>(sql`
      SELECT competition_id, season_year FROM player_season_stats
      WHERE competition_id <> ${LEAGUE_IDS.CHAMPIONS_LEAGUE}
        AND (stats->>'goals' ~ '^[1-9][0-9]*$'
        OR stats->>'assists' ~ '^[1-9][0-9]*$'
        OR stats->>'yellowCards' ~ '^[1-9][0-9]*$'
        OR stats->>'redCards' ~ '^[1-9][0-9]*$')
      GROUP BY competition_id, season_year
      UNION
      SELECT competition_id, year AS season_year FROM seasons
      WHERE competition_id = ${LEAGUE_IDS.CHAMPIONS_LEAGUE} AND ${championsLeagueStatsSeasonCondition}
      UNION
      SELECT f.competition_id, f.season_year
      FROM fixtures f
      WHERE f.competition_id = ${BOTOLA_SEASON_OPENER_COMPETITION_ID}
        AND EXISTS (
          SELECT 1
          FROM fixture_events e
          WHERE e.fixture_id = f.id
            AND e.type = 'Goal'
            AND e.detail IN ('Normal Goal', 'Penalty')
            AND e.comments IS DISTINCT FROM 'Penalty Shootout'
            AND EXISTS (SELECT 1 FROM players p WHERE p.id IN (e.player_id, e.assist_player_id))
        )
      GROUP BY f.competition_id, f.season_year`),
    getSitemapTrackerEditions([...TRACKER_COMPETITIONS.keys()]),
  ]);
  const eligible = new Set(eligibleEditions.map((row) => `${row.competition_id}:${row.year}`));
  const tables = new Set(availableTables.map((row) => `${row.competition_id}:${row.season_year}`));
  const leaderboardEditions = new Set(
    playerEditions.map((row) => `${row.competition_id}:${row.season_year}`),
  );
  const comp = new Map(compLm.map((r) => [Number(r.competition_id), toDate(r.lm)]));
  const global = toDate(globalLm[0]?.lm);
  const botolaPro = comp.get(200) ?? global;
  const botola2 = comp.get(201) ?? global;

  const out: Entry[] = [];
  out.push(
    ...entry((l) => `/${l}`, { priority: 1.0, changeFrequency: 'daily', lastModified: global }),
  );

  const tierMap = new Map<number, number>();
  for (const t of COMPETITION_TIERS) for (const id of t.ids) tierMap.set(id, t.priority);
  const orderedIds = [
    ...COMPETITION_TIERS.flatMap((t) => t.ids),
    ...ALL_ENTRIES.map((e) => e.competitionId).filter((id) => !tierMap.has(id)),
  ];
  const byCompetition = new Map<number, typeof editionRounds>();
  for (const row of editionRounds) {
    const id = Number(row.competition_id);
    const list = byCompetition.get(id) ?? [];
    list.push(row);
    byCompetition.set(id, list);
  }
  const seen = new Set<number>();
  const seenCompetitionPaths = new Set<string>();
  const roundEntries: Entry[] = [];
  const addCompetitionPath = (
    pathFor: (locale: Locale) => string,
    opts: Parameters<typeof entry>[1],
    destination = out,
  ) => {
    // Named editions and edition pages can supply the same Arabic URL with different encoding.
    const key = new URL(pathFor(defaultLocale), baseUrl).href;
    if (seenCompetitionPaths.has(key)) return;
    seenCompetitionPaths.add(key);
    destination.push(...entry(pathFor, opts));
  };
  for (const id of orderedIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const entries = ALL_ENTRIES.filter((x) => x.competitionId === id);
    const primary = entries[0];
    if (!primary) continue;
    const seasons = new Map<number, typeof editionRounds>();
    for (const row of byCompetition.get(id) ?? []) {
      const list = seasons.get(row.year) ?? [];
      list.push(row);
      seasons.set(row.year, list);
    }
    const seasonOptions = Array.from(seasons, ([year, list]) => ({
      year,
      isCurrent: list[0].current === true,
      startDate: list[0].start_date,
      endDate: list[0].end_date,
      fixtureCount: list.reduce((n, row) => n + Number(row.fixture_count), 0),
    }));
    const seasonYear =
      seasonOptions.find((s) => s.isCurrent)?.year ??
      seasonOptions.find((s) => s.fixtureCount > 0)?.year ??
      null;
    const { currentYear, years } = competitionPublicSeasons(id, {
      currentSeasonYear: seasonYear,
      availableSeasons: seasonOptions,
    });
    for (const e of entries) {
      const namedEdition = findEditionYearBySlug(id, e.slugs.en);
      if (namedEdition !== undefined && !eligible.has(`${id}:${namedEdition}`)) continue;
      const currentHasFixtures = seasonOptions.some(
        (s) => s.year === currentYear && s.fixtureCount > 0,
      );
      if (!findCupContentBySlug(e.slugs.en) && !currentHasFixtures) continue;
      addCompetitionPath((l) => canonicalCompetitionPath(e, l), {
        priority: tierMap.get(id) ?? 0.8,
        changeFrequency: 'daily',
        lastModified: comp.get(id),
      });
    }
    for (const year of years) {
      if (!eligible.has(`${id}:${year}`)) continue;
      const seasonRows = seasons.get(year) ?? [];
      const stored = seasonRows.filter((row) => Number(row.fixture_count) > 0);
      if (!stored.length) continue;
      const lastModified = stored.reduce<Date | undefined>((latest, row) => {
        const date = toDate(row.lm);
        return date && (!latest || date > latest) ? date : latest;
      }, undefined);
      const editionPath = (loc: Locale) => competitionEditionPath(primary, loc, year, currentYear);
      addCompetitionPath(editionPath, { priority: 0.7, changeFrequency: 'weekly', lastModified });
      const hasDedicatedBotolaCalendar =
        id === BOTOLA_SEASON_OPENER_COMPETITION_ID && year === BOTOLA_URL_SEASON;
      if (
        !hasDedicatedBotolaCalendar &&
        stored.some((row) => Number(row.calendar_fixture_count) > 0)
      ) {
        addCompetitionPath((loc) => competitionCalendarPath(primary, loc, year), {
          priority: 0.7,
          changeFrequency: 'weekly',
          lastModified,
        });
      }
      if (isDomesticLeague(primary) || id === LEAGUE_IDS.CHAMPIONS_LEAGUE) {
        const sections = [];
        if (id !== 200 || year !== currentYear) sections.push('fixtures');
        if (
          isDomesticLeague(primary) &&
          tables.has(`${id}:${year}`) &&
          (![200, 201].includes(id) || year !== currentYear)
        ) {
          sections.push('standings');
        }
        if (leaderboardEditions.has(`${id}:${year}`)) sections.push('stats');
        for (const section of sections) {
          addCompetitionPath(
            (loc) => competitionEditionPath(primary, loc, year, currentYear, `/${section}`),
            {
              priority: 0.7,
              changeFrequency: 'daily',
              lastModified,
            },
          );
        }
      }
      const { indexable } = competitionRoundSlugs(id, year, {
        type: stored[0].type,
        rounds: stored.map((row) => ({ round: row.round, roundNumber: row.round_number })),
        groupLabels: [],
      });
      if (
        supportsCompetitionBracket(id) &&
        Array.from(indexable).some((slug) => pathSlot(slug) != null)
      ) {
        addCompetitionPath(
          (loc) => competitionEditionPath(primary, loc, year, currentYear, '/bracket'),
          {
            priority: 0.75,
            changeFrequency: 'daily',
            lastModified,
          },
        );
      }
      for (const round of indexable) {
        addCompetitionPath(
          (loc) =>
            id === BOTOLA_SEASON_OPENER_COMPETITION_ID
              ? botolaRoundPath(loc, round, year)
              : competitionEditionPath(primary, loc, year, currentYear, `/round/${round}`),
          {
            priority: 0.6,
            changeFrequency: 'weekly',
            lastModified,
          },
          roundEntries,
        );
      }
    }
  }

  const directoryCountries = await getDirectoryCountries('en');
  for (const country of directoryCountries) {
    out.push(
      ...entry((locale) => countryDirectoryPath(locale, country.code), {
        priority: country.code === 'MA' ? 0.8 : 0.75,
        changeFrequency: 'daily',
        lastModified: country.code === 'MA' ? global : undefined,
      }),
    );
  }

  out.push(
    ...entry(lionsAbroadPath, { priority: 0.85, changeFrequency: 'hourly', lastModified: global }),
  );
  for (const r of STATIC_ROUTES) {
    out.push(
      ...entry((l) => `/${l}/${r.path}`, {
        priority: r.priority,
        changeFrequency: r.changeFrequency,
      }),
    );
  }
  out.push(
    ...(eligible.has(`${BOTOLA_SEASON_OPENER_COMPETITION_ID}:${BOTOLA_URL_SEASON}`)
      ? entry((l) => encodeURI(botolaSeasonOpenerPath(l)), {
          priority: 0.9,
          changeFrequency: 'daily',
          lastModified: botolaPro,
        })
      : []),
    ...entry((l) => encodeURI(botolaClassementPath(l)), {
      priority: 0.9,
      changeFrequency: 'hourly',
      lastModified: botolaPro,
    }),
    ...entry((l) => botola2ClassementPath(l), {
      priority: 0.9,
      changeFrequency: 'hourly',
      lastModified: botola2,
    }),
    ...entry((l) => encodeURI(botolaMatchsPath(l)), {
      priority: 0.9,
      changeFrequency: 'hourly',
      lastModified: botolaPro,
    }),
  );
  // Trackers have their own edition coverage and remain indexable on the season query URL.
  for (const { competitionId, year } of trackerEditions) {
    const competition = TRACKER_COMPETITIONS.get(competitionId);
    if (!competition) continue;
    const path = (locale: Locale) =>
      competitionId === BOTOLA_SEASON_OPENER_COMPETITION_ID
        ? botolaTrackerPath(locale, year)
        : leagueTrackerHref(
            competitionEditionPath(competition, locale, null, null, '/tracker'),
            year,
          );
    out.push(
      ...entry((locale) => encodeURI(path(locale)), {
        priority: 0.7,
        changeFrequency: 'weekly',
      }),
    );
  }
  // Keep whole locale clusters and prioritize hubs and editions if a very large archive fills
  // the static shard. Older round pages remain reachable through their fixture/stage pickers.
  const roundCapacity = Math.max(
    0,
    Math.floor((50_000 - out.length) / locales.length) * locales.length,
  );
  return [...out, ...roundEntries.slice(0, roundCapacity)];
}

async function teamEntries(page: number): Promise<Entry[]> {
  const [list, lastmod] = await Promise.all([
    rows<{
      id: number | string;
      slug: string;
      is_national: boolean | null;
      country_code: string | null;
    }>(sql`
      SELECT teams.id AS id, teams.slug AS slug, teams.is_national, teams.country_code
      FROM teams
      WHERE ${teamIndexableSitemapCondition}
      ORDER BY teams.id
      LIMIT ${CHUNK_SIZE} OFFSET ${page * CHUNK_SIZE}`),
    getTeamLastmodMap(),
  ]);
  const out = list.flatMap((t) =>
    entry(
      (l) => teamHref(l, { slug: t.slug, isNational: t.is_national, countryCode: t.country_code }),
      {
        priority: Number(t.id) === FEATURED_TEAM_ID ? 0.95 : 0.7,
        changeFrequency: 'weekly',
        lastModified: lastmod.get(Number(t.id)),
      },
    ),
  );
  const locale = MOROCCO_MATCHES_INDEX_LOCALE;
  const matches = list.find((team) =>
    isMoroccoMatchesIndexingTarget(
      { id: Number(team.id), isNational: team.is_national },
      locale,
      'matches',
    ),
  );
  if (matches) {
    const route = await resolveTeamRequest({
      locale,
      kind: 'national',
      slug: matches.slug,
      tab: 'matches',
      alias: false,
    });
    if (route.status === 'found' && !route.destination) {
      out.push({
        url: `${baseUrl}${hubPath(locale, 'national', matches.slug, 'matches')}`,
        changeFrequency: 'daily',
        lastModified: lastmod.get(Number(matches.id)),
      });
    }
  }
  return out;
}

async function playerEntries(page: number): Promise<Entry[]> {
  const [list, lastmod] = await Promise.all([
    rows<{ slug: string; team_id: number | string | null }>(sql`
      SELECT players.slug AS slug, players.current_team_id AS team_id
      FROM players
      WHERE players.slug IS NOT NULL AND ${playerIndexableSitemapCondition}
      ORDER BY players.id
      LIMIT ${CHUNK_SIZE} OFFSET ${page * CHUNK_SIZE}`),
    getTeamLastmodMap(),
  ]);
  return list.flatMap((p) =>
    entry((l) => playerHref(l, p.slug), {
      priority: 0.6,
      changeFrequency: 'weekly',
      lastModified: p.team_id == null ? undefined : lastmod.get(Number(p.team_id)),
    }),
  );
}

function matchMonth(month: string): SQL {
  const { start, end } = monthRange(month);
  return sql`fixtures.kickoff_at >= ${start.toISOString()}::timestamptz
    AND fixtures.kickoff_at < ${end.toISOString()}::timestamptz`;
}

async function matchEntries(window: SQL, page: number): Promise<Entry[]> {
  const list = await rows<{
    id: number | string;
    home_slug: string | null;
    away_slug: string | null;
    lm: string | Date | null;
  }>(sql`
    SELECT fixtures.id AS id, ht.slug AS home_slug, aw.slug AS away_slug, ${FIXTURE_LASTMOD} AS lm
    FROM fixtures
    LEFT JOIN teams ht ON ht.id = fixtures.home_team_id
    LEFT JOIN teams aw ON aw.id = fixtures.away_team_id
    WHERE ${window} AND ${matchIndexableSitemapCondition}
    ORDER BY fixtures.id
    LIMIT ${CHUNK_SIZE} OFFSET ${page * CHUNK_SIZE}`);
  return list.flatMap((m) => {
    const slug = buildMatchSlug(m.home_slug, m.away_slug, Number(m.id));
    return entry((l) => matchPathFromSlug(l, slug), {
      priority: 0.5,
      changeFrequency: 'weekly',
      lastModified: toDate(m.lm),
    });
  });
}

export async function getChunkEntries(chunk: SitemapChunk): Promise<Entry[]> {
  switch (chunk.kind) {
    case 'static':
      return staticEntries();
    case 'teams':
      return teamEntries(chunk.page);
    case 'players':
      return playerEntries(chunk.page);
    case 'matches':
      return matchEntries(matchMonth(chunk.month), chunk.page);
  }
}
