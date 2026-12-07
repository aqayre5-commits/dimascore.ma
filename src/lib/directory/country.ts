import {
  and,
  asc,
  desc,
  eq,
  exists,
  gt,
  gte,
  inArray,
  isNotNull,
  lt,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { cacheLife } from 'next/cache';
import { getTranslations } from 'next-intl/server';
import { db } from '@/lib/db/client';
import { competitions, countries, fixtures, seasons, teams } from '@/lib/db/schema';
import type { FixtureWithTeams } from '@/lib/db/queries';
import { hydrateFixtures } from '@/lib/db/queries-hydrate';
import { ALL_ENTRIES, findEntryByCompetitionId } from '@/lib/constants/competitions-mega-menu';
import { getLocalizedCompetitionName } from '@/lib/constants/competition-names-i18n';
import { resolveCompetitionLogo } from '@/lib/constants/competition-logos';
import { resolveTeamLogo } from '@/lib/constants/team-logos';
import {
  FIFA_RANKING_META,
  FIFA_RANKING_SNAPSHOT,
  FIFA_TO_ISO2,
} from '@/lib/constants/fifa-ranking';
import { classifyNationalTeamName } from '@/lib/competitions/national-category';
import { competitionEditionPath } from '@/lib/seo/competition-canonical';
import {
  namedCountryDirectorySlug,
  normalizeCountryDirectoryCode,
} from '@/lib/seo/country-directory-url';
import { competitionPublicSeasons } from '@/lib/seo/competition-http';
import type { SeasonSnapshot } from '@/lib/seo/competition-season-redirect';
import type { Locale } from '@/lib/i18n/config';
import { isLiveObservationStale, SCORED_STATUSES_ARRAY } from '@/lib/match-status';
import { flagImageSrc } from '@/lib/logos/flag-src';
import { hubPath, registeredCountrySquadIds, teamHubKind } from '@/lib/team/hub-paths';
import { SITE_TZ, toSiteDateKey } from '@/lib/utils/date';
import { getTeamDisplayName } from '@/lib/utils/team-name';
import { countryBroadcastFixtureIds } from './country-broadcasts';
import { countryHighlightCandidates } from './country-highlights';

const MOROCCO = 'MA';
const RECENT_DAYS = 90;
const WINDOW_LIMIT = 96;
const DAY_LIMIT = 48;
const INTERNATIONAL_COUNTRY_KEYS = new Set(['fifa', 'uefa', 'caf', 'afc', 'ioc']);
const registeredDomesticIds = [
  ...new Set(
    ALL_ENTRIES.filter((entry) => !INTERNATIONAL_COUNTRY_KEYS.has(entry.countryKey)).map(
      (entry) => entry.competitionId,
    ),
  ),
];

export interface DirectoryCountry {
  code: string;
  name: string;
  /** Country calendar timezone. For other countries the supported default is UTC. */
  timeZone: string;
  flagUrl: string | null;
}

const HOME_NATION_NAMES: Record<string, Record<Locale, string>> = {
  'GB-ENG': { en: 'England', fr: 'Angleterre', ar: 'إنجلترا' },
  'GB-SCT': { en: 'Scotland', fr: 'Écosse', ar: 'اسكتلندا' },
  'GB-WLS': { en: 'Wales', fr: 'Pays de Galles', ar: 'ويلز' },
  'GB-NIR': { en: 'Northern Ireland', fr: 'Irlande du Nord', ar: 'أيرلندا الشمالية' },
};

export { normalizeCountryDirectoryCode as normalizeDirectoryCountryCode };

export function directoryTimeZone(code: string) {
  return code === MOROCCO ? SITE_TZ : 'UTC';
}

function domesticCompetitionScope(countryCode: string | typeof countries.code) {
  return and(
    eq(competitions.countryCode, countryCode),
    inArray(competitions.type, ['League', 'Cup']),
    inArray(competitions.id, registeredDomesticIds),
  );
}

function domesticCompetitionFilter(countryCode: string | typeof countries.code) {
  // A published domestic league or cup must have fixture data in a recorded edition.
  // The route registry also distinguishes a domestic competition from a hosted international cup.
  const hasFixture = sql<boolean>`EXISTS (
    SELECT 1 FROM ${fixtures} AS f
    INNER JOIN ${seasons} AS edition
      ON edition.competition_id = f.competition_id AND edition.year = f.season_year
    WHERE f.competition_id = ${competitions.id}
      AND f.home_team_id IS NOT NULL AND f.away_team_id IS NOT NULL
  )`;
  return and(domesticCompetitionScope(countryCode), hasFixture);
}

function coveredCountryRows(code?: string) {
  return db
    .select()
    .from(countries)
    .where(
      and(
        code ? eq(countries.code, code) : undefined,
        exists(
          db
            .select({ id: competitions.id })
            .from(competitions)
            .where(domesticCompetitionFilter(countries.code)),
        ),
      ),
    );
}

async function getCoveredCountryRows() {
  'use cache';
  cacheLife('minutes');
  return coveredCountryRows();
}

/** The early request gate can call this without a Cache Components context. */
export async function directoryCountryExists(rawCode: string): Promise<boolean> {
  const code = normalizeCountryDirectoryCode(rawCode);
  return code !== null && (await coveredCountryRows(code).limit(1)).length > 0;
}

function directoryCountry(
  row: typeof countries.$inferSelect,
  locale: Locale,
  displayNames: Intl.DisplayNames,
): DirectoryCountry {
  const code = row.code;
  return {
    code,
    name:
      row.name[locale] ??
      HOME_NATION_NAMES[code]?.[locale] ??
      (code.length === 2 ? displayNames.of(code) : undefined) ??
      row.name.en ??
      code,
    timeZone: directoryTimeZone(code),
    flagUrl: code === MOROCCO ? '/flags/ma.svg' : flagImageSrc({ countryCode: code }),
  };
}

export async function getDirectoryCountries(locale: Locale): Promise<DirectoryCountry[]> {
  const rows = await getCoveredCountryRows();
  const displayNames = new Intl.DisplayNames(locale, { type: 'region', fallback: 'none' });
  return rows
    .filter(({ code }) => normalizeCountryDirectoryCode(code) === code)
    .map((row) => directoryCountry(row, locale, displayNames))
    .sort((a, b) => a.name.localeCompare(b.name, locale) || a.code.localeCompare(b.code));
}

export async function getDirectoryCountry(
  rawCode: string,
  locale: Locale,
): Promise<DirectoryCountry | null> {
  const code = normalizeCountryDirectoryCode(rawCode);
  if (!code) return null;
  const row = (await getCoveredCountryRows()).find((candidate) => candidate.code === code);
  if (!row) return null;
  return directoryCountry(
    row,
    locale,
    new Intl.DisplayNames(locale, { type: 'region', fallback: 'none' }),
  );
}

// Decree 2.26.530 restored GMT at 02:00 local time on 20 September 2026.
// Keep this transition explicit for hosts with timezone data older than IANA 2026c.
// https://www.cg.gov.ma/en/node/13036
const GMT_SINCE = '2026-09-20T01:00:00Z';
const FIRST_GMT_MIDNIGHT = '2026-09-21';
const casablancaKickoff = sql`${fixtures.kickoffAt} AT TIME ZONE (
  CASE WHEN ${fixtures.kickoffAt} >= ${GMT_SINCE}::timestamptz THEN 'UTC' ELSE ${SITE_TZ} END
)`;

function casablancaMidnight(day: string, daysAfter: 0 | 1) {
  const date = sql`(${day}::date + ${daysAfter}::integer)`;
  return sql`${date}::timestamp AT TIME ZONE (
    CASE WHEN ${date} >= ${FIRST_GMT_MIDNIGHT}::date THEN 'UTC' ELSE ${SITE_TZ} END
  )`;
}

interface CompetitionDetails {
  id: number;
  name: Record<string, string>;
  slug: string;
  countryCode: string | null;
  logoUrl: string | null;
  displayPriority: number;
}

function directoryCompetitionLabel(
  competition: Pick<CompetitionDetails, 'id' | 'name' | 'slug'>,
  locale: Locale,
  labels: Awaited<ReturnType<typeof getTranslations<'megaMenu'>>>,
) {
  const label = findEntryByCompetitionId(competition.id)?.labelKey;
  return label && labels.has(label)
    ? labels(label)
    : getLocalizedCompetitionName(competition, locale);
}

export interface CountryDirectoryFixture extends FixtureWithTeams {
  competitionId: number;
  competition: CompetitionDetails;
  competitionLabel: string;
  competitionHref: string | null;
  seasonYear: number;
  localDay: string;
  localKickoff: string;
  squadIds: number[];
  scoreRevision: number;
  eventsRevision: number;
}

export interface CountryDirectoryTeam {
  id: number;
  name: string;
  href: string;
  logoUrl: string | null;
  isWomen: boolean;
  ageGroup: number | null;
  category: 'senior' | 'youth' | 'olympic' | 'home-based';
}

export interface CountryDirectoryCompetition {
  id: number;
  name: string;
  href: string | null;
  seasonYear: number | null;
  logoUrl: string | null;
  kind: 'league' | 'cup';
}

export interface CountryDirectoryData {
  country: DirectoryCountry;
  now: number;
  fixtures: CountryDirectoryFixture[];
  teams: CountryDirectoryTeam[];
  domesticCompetitions: CountryDirectoryCompetition[];
  ranking: { rank: number; publishedAt: string; sourceHref: string } | null;
}

export function countryDirectoryDay(day: string | undefined): string | undefined {
  if (!day || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day)) return undefined;
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day
    ? day
    : undefined;
}

function nationalTeamFilter(code: string) {
  const countrySlug = namedCountryDirectorySlug(code);
  const registeredIds = countrySlug ? registeredCountrySquadIds(countrySlug) : [];
  return or(
    and(eq(teams.countryCode, code), eq(teams.isNational, true)),
    registeredIds.length ? inArray(teams.id, registeredIds) : undefined,
  );
}

export function countrySquadIds(
  countryCode: string,
  ...participants: ({ id: number; countryCode: string | null; isNational: boolean | null } | null)[]
): number[] {
  return [
    ...new Set(
      participants.flatMap((team) =>
        team?.countryCode === countryCode && teamHubKind(team) === 'national' ? [team.id] : [],
      ),
    ),
  ];
}

export function countryTeamCategory(team: {
  englishName: string;
  nationalCategory: 'men' | 'women' | null;
  isWomen: boolean | null;
  ageGroup: number | null;
}): Pick<CountryDirectoryTeam, 'isWomen' | 'ageGroup' | 'category'> {
  const inferred = classifyNationalTeamName(team.englishName, team.isWomen ?? false);
  const ageGroup = team.ageGroup ?? inferred.ageGroup;
  const isWomen = (team.nationalCategory ?? inferred.category) === 'women';
  // A′ is a separate provider team only when the stored name explicitly identifies it.
  // A borrowed club or an arbitrary second team is never used as a national-side alias.
  const homeBased = /(?:\bA['’′]|\bhome[- ]based|\blocal(?:s)?\b)/i.test(team.englishName);
  const olympic = /\bOlympic\b/i.test(team.englishName) || (ageGroup === 23 && !isWomen);
  const category = homeBased ? 'home-based' : olympic ? 'olympic' : ageGroup ? 'youth' : 'senior';
  return { isWomen, ageGroup, category };
}

export function countryRanking(countryCode: string, now: number): CountryDirectoryData['ranking'] {
  const day = toSiteDateKey(new Date(now), directoryTimeZone(countryCode));
  if (day < FIFA_RANKING_META.updatedAt || day >= FIFA_RANKING_META.nextUpdateAt) return null;
  const row = FIFA_RANKING_SNAPSHOT.find(
    ({ code }) => FIFA_TO_ISO2[code]?.toUpperCase() === countryCode,
  );
  return row
    ? {
        rank: row.rank,
        publishedAt: FIFA_RANKING_META.updatedAt,
        sourceHref: 'https://inside.fifa.com/fifa-rankings/world-ranking/men',
      }
    : null;
}

const competitionFields = {
  id: competitions.id,
  name: competitions.name,
  slug: competitions.slug,
  countryCode: competitions.countryCode,
  logoUrl: competitions.logoUrl,
  logoStatus: competitions.logoStatus,
  displayPriority: competitions.displayPriority,
};

async function getCountryTeams(countryCode: string) {
  'use cache';
  cacheLife('minutes');
  return db.select().from(teams).where(nationalTeamFilter(countryCode));
}

async function getCountryCompetitions(countryCode: string) {
  'use cache';
  cacheLife('hours');
  return db
    .select({ ...competitionFields, type: competitions.type })
    .from(competitions)
    .where(domesticCompetitionFilter(countryCode))
    .orderBy(asc(competitions.displayPriority), asc(competitions.id));
}

async function getFixtureWindow(countryCode: string, day?: string, domestic = false) {
  'use cache';
  cacheLife('match');

  const now = new Date();
  const timeZone = directoryTimeZone(countryCode);
  const localClock =
    countryCode === MOROCCO
      ? casablancaKickoff
      : sql`${fixtures.kickoffAt} AT TIME ZONE ${timeZone}`;
  const midnight = (key: string, daysAfter: 0 | 1) =>
    countryCode === MOROCCO
      ? casablancaMidnight(key, daysAfter)
      : sql`(${key}::date + ${daysAfter}::integer)::timestamp AT TIME ZONE ${timeZone}`;
  const recentCutoff = new Date(now.getTime() - RECENT_DAYS * 86_400_000);
  const nationalIds = db
    .select({ id: teams.id })
    .from(teams)
    .where(nationalTeamFilter(countryCode));
  const eligible = and(
    isNotNull(fixtures.homeTeamId),
    isNotNull(fixtures.awayTeamId),
    domestic
      ? and(
          domesticCompetitionScope(countryCode),
          exists(
            db
              .select({ year: seasons.year })
              .from(seasons)
              .where(
                and(
                  eq(seasons.competitionId, fixtures.competitionId),
                  eq(seasons.year, fixtures.seasonYear),
                ),
              ),
          ),
        )
      : or(inArray(fixtures.homeTeamId, nationalIds), inArray(fixtures.awayTeamId, nationalIds)),
  );
  const select = (within: SQL | undefined, order: typeof asc, limit: number) =>
    db
      .select({
        match: fixtures,
        competition: competitionFields,
        // Use the same civil-time rules as the SQL date filter so SSR and browsers
        // agree even when their timezone databases have different Morocco rules.
        localDay: sql<string>`to_char(${localClock}, 'YYYY-MM-DD')`,
        localKickoff: sql<string>`to_char(${localClock}, 'HH24:MI')`,
      })
      .from(fixtures)
      .innerJoin(competitions, eq(competitions.id, fixtures.competitionId))
      .where(and(eligible, within))
      .orderBy(order(fixtures.kickoffAt), asc(fixtures.id))
      .limit(limit);

  // Past and future caps are independent, so a packed future schedule cannot hide recent scores.
  const broadcastIds = countryBroadcastFixtureIds(countryCode);
  const [recent, upcoming, requested, televised] = await Promise.all([
    select(
      and(lte(fixtures.kickoffAt, now), gte(fixtures.kickoffAt, recentCutoff)),
      desc,
      WINDOW_LIMIT,
    ),
    select(gt(fixtures.kickoffAt, now), asc, WINDOW_LIMIT),
    day
      ? select(
          sql`${fixtures.kickoffAt} >= (${midnight(day, 0)})
            AND ${fixtures.kickoffAt} < (${midnight(day, 1)})`,
          asc,
          DAY_LIMIT,
        )
      : [],
    broadcastIds.length ? select(inArray(fixtures.id, broadcastIds), asc, broadcastIds.length) : [],
  ]);

  const scoredStatuses = new Set<string>(SCORED_STATUSES_ARRAY);
  const fallback = recent.some(
    ({ match }) =>
      scoredStatuses.has(match.statusCode) && match.homeScore != null && match.awayScore != null,
  )
    ? []
    : await select(
        and(
          lt(fixtures.kickoffAt, recentCutoff),
          inArray(fixtures.statusCode, [...SCORED_STATUSES_ARRAY]),
          isNotNull(fixtures.homeScore),
          isNotNull(fixtures.awayScore),
        ),
        desc,
        1,
      );
  const rows = [
    ...new Map(
      [...recent, ...upcoming, ...requested, ...televised, ...fallback].map((row) => [
        row.match.id,
        row,
      ]),
    ).values(),
  ];
  rows.sort(
    (a, b) => a.match.kickoffAt.getTime() - b.match.kickoffAt.getTime() || a.match.id - b.match.id,
  );
  const hydrated = await hydrateFixtures(
    db,
    rows.map(({ match }) => match),
  );
  const matchFixtures = rows.flatMap(({ match, competition, localDay, localKickoff }, index) => {
    const fixture = hydrated[index];
    const squadIds = countrySquadIds(countryCode, fixture.homeTeam, fixture.awayTeam);
    if (!fixture.homeTeam || !fixture.awayTeam || (!domestic && !squadIds.length)) return [];
    return [
      {
        ...fixture,
        competition: {
          ...competition,
          logoUrl: resolveCompetitionLogo(
            competition.id,
            competition.logoUrl,
            competition.logoStatus,
          ),
          displayPriority: competition.displayPriority ?? 100,
        },
        squadIds,
        localDay,
        localKickoff,
        seasonYear: match.seasonYear,
        minute: match.minute,
        extraMinute: match.extraMinute,
        liveRevision: match.liveRevision,
        awaitingUpdate: isLiveObservationStale(
          match.statusCode,
          match.minute,
          match.updatedAt,
          now.getTime(),
        ),
        scoreRevision: match.scoreRevision,
        eventsRevision: match.eventsRevision,
      },
    ];
  });
  return { now: now.getTime(), matchFixtures };
}

async function getDirectorySeasons(ids: number[]) {
  'use cache';
  cacheLife('minutes');
  const rows = await db
    .select({
      id: seasons.competitionId,
      year: seasons.year,
      isCurrent: seasons.isCurrent,
      // The route policy only needs to know whether the edition has fixtures.
      hasFixtures: sql<boolean>`EXISTS (
        SELECT 1 FROM ${fixtures} AS f
        WHERE f.competition_id = ${seasons}.competition_id
          AND f.season_year = ${seasons}.year
      )`,
    })
    .from(seasons)
    .where(inArray(seasons.competitionId, ids))
    .orderBy(desc(seasons.year));
  const snapshots = new Map<number, SeasonSnapshot>();
  for (const row of rows) {
    if (!row.isCurrent && !row.hasFixtures) continue;
    const snapshot = snapshots.get(row.id) ?? { availableSeasons: [], currentSeasonYear: null };
    snapshot.availableSeasons.push({
      year: row.year,
      isCurrent: row.isCurrent === true,
      fixtureCount: Number(row.hasFixtures),
    });
    if (row.isCurrent && snapshot.currentSeasonYear == null) snapshot.currentSeasonYear = row.year;
    snapshots.set(row.id, snapshot);
  }
  for (const snapshot of snapshots.values()) {
    snapshot.currentSeasonYear ??= snapshot.availableSeasons[0]?.year ?? null;
  }
  return snapshots;
}

export function countryCompetitionHref(
  locale: Locale,
  competitionId: number,
  seasonYear: number,
  snapshot?: SeasonSnapshot,
  now?: Date,
): string | null {
  const entry = findEntryByCompetitionId(competitionId);
  if (!entry || !snapshot) return null;
  const { currentYear, years } = competitionPublicSeasons(competitionId, snapshot, now);
  return years.includes(seasonYear)
    ? competitionEditionPath(entry, locale, seasonYear, currentYear)
    : null;
}

export async function getCountryDirectory(
  rawCode: string,
  locale: Locale,
  day?: string,
): Promise<CountryDirectoryData | null> {
  const country = await getDirectoryCountry(rawCode, locale);
  return country ? loadCountryDirectory(country, locale, day) : null;
}

export async function loadCountryDirectoryFixtures(
  code: string,
  locale: Locale,
  {
    day,
    highlightsOnly,
    includeDomestic,
  }: { day?: string; highlightsOnly?: boolean; includeDomestic?: boolean } = {},
): Promise<Pick<CountryDirectoryData, 'now' | 'fixtures'>> {
  const selectedDay = countryDirectoryDay(day);
  const [national, domestic, competitionLabels] = await Promise.all([
    getFixtureWindow(code, selectedDay),
    includeDomestic ? getFixtureWindow(code, selectedDay, true) : null,
    getTranslations({ locale, namespace: 'megaMenu' }),
  ]);
  const { now } = national;
  const allFixtures = [...national.matchFixtures, ...(domestic?.matchFixtures ?? [])];
  const visibleFixtures = highlightsOnly
    ? countryHighlightCandidates(allFixtures, now)
    : allFixtures;
  const linkedIds = [
    ...new Set(
      visibleFixtures.map(({ competition }) => competition.id).filter(findEntryByCompetitionId),
    ),
  ].sort((a, b) => a - b);
  const snapshots = linkedIds.length
    ? await getDirectorySeasons(linkedIds)
    : new Map<number, SeasonSnapshot>();
  const editionDate = new Date(now);

  return {
    now,
    fixtures: visibleFixtures.map((fixture) => {
      const competitionId = fixture.competition.id;
      return {
        ...fixture,
        competitionId,
        competitionLabel: directoryCompetitionLabel(fixture.competition, locale, competitionLabels),
        competitionHref: countryCompetitionHref(
          locale,
          competitionId,
          fixture.seasonYear,
          snapshots.get(competitionId),
          editionDate,
        ),
      };
    }),
  };
}

function directoryTeams(
  nationalTeams: (typeof teams.$inferSelect)[],
  locale: Locale,
): CountryDirectoryTeam[] {
  const order = { senior: 0, olympic: 1, youth: 2, 'home-based': 3 } as const;
  return nationalTeams
    .map((row): CountryDirectoryTeam => {
      const team = { ...row, isNational: true };
      const name = getTeamDisplayName(team, locale);
      return {
        id: team.id,
        name,
        href: hubPath(locale, 'national', team.slug),
        logoUrl: flagImageSrc({
          ...team,
          logoUrl: resolveTeamLogo(team.id, team.logoUrl, team.logoStatus),
        }),
        ...countryTeamCategory({
          englishName: team.name.en ?? name,
          nationalCategory: team.nationalCategory,
          isWomen: team.isWomen,
          ageGroup: team.ageGroup,
        }),
      };
    })
    .sort(
      (a, b) =>
        order[a.category] - order[b.category] ||
        Number(a.isWomen) - Number(b.isWomen) ||
        (b.ageGroup ?? 0) - (a.ageGroup ?? 0) ||
        a.name.localeCompare(b.name, locale) ||
        a.id - b.id,
    );
}

export async function loadCountryDirectoryTeams(
  code: string,
  locale: Locale,
): Promise<CountryDirectoryTeam[]> {
  return directoryTeams(await getCountryTeams(code), locale);
}

export async function loadCountryDirectoryCompetitions(
  code: string,
  locale: Locale,
): Promise<CountryDirectoryCompetition[]> {
  const domestic = await getCountryCompetitions(code);
  if (!domestic.length) return [];
  const [snapshots, competitionLabels] = await Promise.all([
    getDirectorySeasons(domestic.map(({ id }) => id).sort((a, b) => a - b)),
    getTranslations({ locale, namespace: 'megaMenu' }),
  ]);
  return domestic.flatMap((competition): CountryDirectoryCompetition[] => {
    const snapshot = snapshots.get(competition.id);
    if (!snapshot) return [];
    const { currentYear, years } = competitionPublicSeasons(competition.id, snapshot);
    const withFixtures = snapshot.availableSeasons.filter(
      (edition) => edition.fixtureCount > 0 && years.includes(edition.year),
    );
    const season = withFixtures.find((edition) => edition.year === currentYear) ?? withFixtures[0];
    if (!season) return [];
    const href = countryCompetitionHref(locale, competition.id, season.year, snapshot);
    if (!href) return [];
    return [
      {
        id: competition.id,
        name: directoryCompetitionLabel(competition, locale, competitionLabels),
        href,
        seasonYear: season.year,
        logoUrl: resolveCompetitionLogo(
          competition.id,
          competition.logoUrl,
          competition.logoStatus,
        ),
        kind: competition.type === 'League' ? 'league' : 'cup',
      },
    ];
  });
}

export async function loadCountryDirectory(
  country: DirectoryCountry,
  locale: Locale,
  day?: string,
  includeDomestic = false,
): Promise<CountryDirectoryData> {
  const { code } = country;
  const [{ now, fixtures }, teams, domesticCompetitions] = await Promise.all([
    loadCountryDirectoryFixtures(code, locale, { day, includeDomestic }),
    loadCountryDirectoryTeams(code, locale),
    loadCountryDirectoryCompetitions(code, locale),
  ]);

  return {
    country,
    now,
    fixtures,
    teams,
    domesticCompetitions,
    ranking: countryRanking(code, now),
  };
}
