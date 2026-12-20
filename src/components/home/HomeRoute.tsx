import type { Metadata } from 'next';
import { Suspense } from 'react';
import { JsonLd } from '@/components/seo/JsonLd';
import { hubOgImage } from '@/lib/seo/hub-og-image';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cacheLife } from 'next/cache';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { locales, defaultLocale, type Locale } from '@/lib/i18n/config';
import { requireLocale } from '@/lib/i18n/require-locale';
import { BASE_URL } from '@/lib/constants/site';
import { db } from '@/lib/db/client';
import { getStandings } from '@/lib/db/queries';
import { getCurrentSeasonYear } from '@/lib/db/queries/league';
import { getHomeWindowFixtures } from '@/lib/db/queries/home-page';
import { getHomeFeaturedSnapshot } from '@/lib/home/editorial';
import { getHomePlayerStats } from '@/lib/home/player-stats.server';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { directoryEntries, POPULAR_ORDER } from '@/lib/constants/competition-directory';
import { findEntryByCompetitionId } from '@/lib/constants/competitions-mega-menu';
import { resolveCompetitionLogo } from '@/lib/constants/competition-logos';
import { getLeagueCountryName } from '@/lib/constants/league-content';
import { competitionDisplayName } from '@/lib/competitions/display-name';
import { getCachedCompetitionDirectoryLogos } from '@/components/match/centre/rail-props';
import { formatMatchDate, toSiteDateKey } from '@/lib/utils/date';
import { canShowHomeDate, homeDateHref, isHomeDateIndexable } from '@/lib/home/date-routes';
import {
  groupByCompetition,
  homeDayKey,
  pickStandingsLeague,
  rankFrom,
  shiftDayKey,
  type HomeFixture,
} from '@/lib/home/model';
import { competitionEditionPath } from '@/lib/seo/competition-canonical';
import { buildFixtureItemList, buildGraph, buildWebPage } from '@/lib/seo/jsonld';
import { matchHref } from '@/lib/seo/match-slug';
import type { TeamSnapshot } from '@/lib/db/queries-hydrate';
import { mcFont } from '@/components/match/centre/font';
import {
  HomePage as HomeView,
  type HomeCompetitionMeta,
  type HomeStandingsOption,
} from '@/components/home/HomePage';
import '@/components/match/centre/match-centre.css';

interface PageProps {
  params: Promise<{ locale: string; date?: string }>;
}

const baseUrl = BASE_URL;

function dateLabel(date: string, locale: Locale): string {
  return formatMatchDate(new Date(date + 'T12:00:00Z'), locale, { dateStyle: 'long' }, 'UTC');
}

export async function generateHomeMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale: rawLocale, date } = await params;
  const locale = requireLocale(rawLocale);
  const [t, window] = await Promise.all([
    getTranslations({ locale, namespace: 'homepage' }),
    date ? getCachedHomeWindow(date) : undefined,
  ]);
  if (window === null) notFound();

  const datedPage = date && window && date !== window.todayKey;
  const label = datedPage ? dateLabel(date, locale) : '';
  const heading = datedPage ? t('datedHeading', { date: label }) : t('metaTitle');
  const title = heading.endsWith(' | DimaScore') ? heading : `${heading} | DimaScore`;
  const description = datedPage ? t('datedDescription', { date: label }) : t('metaDescription');
  const indexable = datedPage
    ? isHomeDateIndexable(
        date,
        window.todayKey,
        window.fixtures.some((f) => homeDayKey(f) === date),
      )
    : true;
  const urlFor = (loc: Locale) => `${baseUrl}${datedPage ? homeDateHref(loc, date) : `/${loc}`}`;
  const pageUrl = urlFor(locale);
  const languages: Record<string, string> = Object.fromEntries(
    locales.map((loc) => [loc, urlFor(loc)]),
  );
  languages['x-default'] = urlFor(defaultLocale);

  const ogImage = hubOgImage('home', locale, title);

  return {
    title,
    description,
    alternates: { canonical: pageUrl, languages },
    robots: { index: indexable, follow: true },
    openGraph: {
      title,
      description,
      url: pageUrl,
      siteName: 'DimaScore',
      locale: locale === 'fr' ? 'fr_FR' : locale === 'ar' ? 'ar_MA' : 'en_US',
      type: 'website',
      images: ogImage.og,
    },
    twitter: {
      card: 'summary_large_image' as const,
      title,
      description,
      images: ogImage.twitter,
    },
  };
}

// ── Data ──

/** Friendlies show only as matches on Home: they have no competition page of their own. */
const NO_PAGE_IDS = new Set([10, 667]);
/** Leagues always offered in "Live standings" (the reference's popular leagues, in its order). */
const STANDINGS_LEAGUES = [200, 39, 140, 61, 135, 78];
const STANDINGS_MAX = 12;

function slimName(record: Record<string, string> | null | undefined, locale: Locale) {
  const r = record ?? {};
  const en = r.en ?? Object.values(r)[0] ?? '';
  return locale === 'en' ? { en } : { [locale]: r[locale] ?? en, en };
}

function slimTeam(t: TeamSnapshot | null, locale: Locale): TeamSnapshot | null {
  if (!t) return null;
  return {
    id: t.id,
    slug: t.slug,
    name: slimName(t.name, locale),
    shortName: slimName(t.shortName, locale),
    code: t.code,
    countryCode: t.countryCode,
    logoUrl: t.logoUrl,
    logoStatus: t.logoStatus ?? null,
    primaryColor: t.primaryColor ?? null,
    secondaryColor: t.secondaryColor ?? null,
    isNational: t.isNational,
  };
}

/**
 * Yesterday, today and tomorrow (Morocco calendar days) plus the next two days, so "Coming up"
 * can reach the following matchday. Every competition, friendlies included.
 */
async function getCachedHomeWindow(date?: string) {
  'use cache';
  cacheLife('minutes');
  const now = Date.now();
  const todayKey = toSiteDateKey(new Date(now));
  // Morocco is UTC+0/+1: a UTC window one day wider on each side covers the site days; the
  // fixtures are then kept by their site-day key.
  const selectedDay = date ?? todayKey;
  if (!canShowHomeDate(selectedDay, todayKey)) return null;
  const yesterday = shiftDayKey(todayKey, -1);
  const upcomingEnd = shiftDayKey(todayKey, 3);
  const withinHomeWindow = selectedDay >= yesterday && selectedDay <= upcomingEnd;
  const first = withinHomeWindow ? yesterday : selectedDay;
  const last = withinHomeWindow ? upcomingEnd : selectedDay;
  const from = new Date(`${shiftDayKey(first, -1)}T00:00:00Z`);
  const to = new Date(`${shiftDayKey(last, 2)}T00:00:00Z`);
  const { fixtures, competitions } = await getHomeWindowFixtures(db, from, to);
  return {
    now,
    todayKey,
    selectedDay,
    fixtures: fixtures.filter((f) => {
      const key = homeDayKey(f);
      return key >= first && key <= last;
    }),
    competitions,
  };
}

async function getCachedStandings(ids: number[], seasons: Record<number, number>) {
  'use cache';
  cacheLife('minutes');
  const out = await Promise.all(
    ids.map(async (id) => {
      const season = seasons[id] ?? (await getCurrentSeasonYear(db, id));
      if (season == null) return null;
      const rows = await getStandings(db, id, season);
      return rows.length > 0 ? { id, season, rows } : null;
    }),
  );
  return out.filter(
    (x): x is { id: number; season: number; rows: Awaited<ReturnType<typeof getStandings>> } => !!x,
  );
}

// ── Page ──

export function HomeRoute({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="ds-route-fallback" aria-hidden="true" />}>
      <HomeContent params={params} />
    </Suspense>
  );
}

async function getInitialFeatured() {
  await connection();
  try {
    return await getHomeFeaturedSnapshot();
  } catch {
    // An unavailable feature refresh must never take the daily fixtures off the homepage.
    console.error('[homepage ranking] initial selection unavailable');
    return null;
  }
}

async function HomeContent({ params }: PageProps) {
  const { locale: rawLocale, date } = await params;
  const locale = requireLocale(rawLocale);
  setRequestLocale(locale);
  const typedLocale: Locale = locale;
  const [win, featured, t, tHome, tMenu, tMatch, tLeague] = await Promise.all([
    getCachedHomeWindow(date),
    date ? null : getInitialFeatured(),
    getTranslations({ locale, namespace: 'homepage' }),
    getTranslations({ locale, namespace: 'home' }),
    getTranslations({ locale, namespace: 'megaMenu' }),
    getTranslations({ locale, namespace: 'matchDetail' }),
    getTranslations({ locale, namespace: 'leaguePage' }),
  ]);

  if (!win) notFound();

  const directory = new Map(directoryEntries(typedLocale).map((e) => [e.competitionId, e]));
  const compRows = new Map(win.competitions.map((c) => [c.id, c]));
  const competitions: Record<number, HomeCompetitionMeta> = {};
  for (const c of win.competitions) {
    const entry = directory.get(c.id);
    const menu = entry && tMenu.has(entry.labelKey) ? tMenu(entry.labelKey) : null;
    competitions[c.id] = {
      name: competitionDisplayName(c.name, typedLocale, menu, c.slug),
      href: entry && !NO_PAGE_IDS.has(c.id) ? entry.href : null,
      country: getLeagueCountryName(c.countryCode, typedLocale),
      logo: c.logoUrl,
      priority: c.displayPriority,
    };
  }

  const fixtures: HomeFixture[] = win.fixtures.map(({ updatedAt: _updatedAt, ...f }) => {
    void _updatedAt;
    return {
      ...f,
      homeTeam: slimTeam(f.homeTeam, typedLocale),
      awayTeam: slimTeam(f.awayTeam, typedLocale),
    };
  });

  // Live standings: the popular leagues, then every other league playing in the window.
  const seasons: Record<number, number> = {};
  for (const f of fixtures) seasons[f.competitionId] ??= f.seasonYear;
  const playingLeagues = [...new Set(fixtures.map((f) => f.competitionId))]
    .filter((id) => compRows.get(id)?.type === 'League' && directory.has(id))
    .sort(
      (a, b) =>
        (POPULAR_ORDER as readonly number[]).indexOf(a) -
          (POPULAR_ORDER as readonly number[]).indexOf(b) || a - b,
    );
  const leagueIds = [...new Set([...STANDINGS_LEAGUES, ...playingLeagues])].slice(0, STANDINGS_MAX);
  const leagueSeasons = Object.fromEntries(
    leagueIds.filter((id) => seasons[id] != null).map((id) => [id, seasons[id]]),
  );
  const [tables, directoryLogos] = date
    ? [[], []]
    : await Promise.all([
        getCachedStandings(leagueIds, leagueSeasons),
        getCachedCompetitionDirectoryLogos().catch(() => []),
      ]);
  const marks = new Map(directoryLogos.map((row) => [row.id, row]));
  const standings: HomeStandingsOption[] = tables.flatMap(({ id, season, rows }) => {
    const entry = directory.get(id);
    const competition = findEntryByCompetitionId(id);
    if (!entry || !competition) return [];
    const mark = marks.get(id);
    return [
      {
        id,
        season,
        label: tMenu.has(entry.labelKey) ? tMenu(entry.labelKey) : String(id),
        href: competitionEditionPath(competition, locale, null, null, '/standings'),
        logo: resolveCompetitionLogo(
          id,
          mark?.logo ?? compRows.get(id)?.logoUrl ?? null,
          mark?.status,
        ),
        rows: rows.map((r) => ({ ...r, team: slimTeam(r.team, typedLocale) })),
      },
    ];
  });

  const dayKeys = [
    ...new Set([...[-1, 0, 1].map((n) => shiftDayKey(win.todayKey, n)), win.selectedDay]),
  ].sort();
  const dayFixtures = fixtures.filter((fixture) => homeDayKey(fixture) === win.selectedDay);
  const statsCompetitionId =
    standings.find((entry) => entry.id === LEAGUE_IDS.BOTOLA_PRO_1)?.id ??
    pickStandingsLeague(
      standings.map((entry) => entry.id),
      dayFixtures,
      new Date(win.now),
    );
  const statsLeague = standings.find((entry) => entry.id === statsCompetitionId);
  const players = statsLeague
    ? await getHomePlayerStats(statsLeague.id, statsLeague.season, typedLocale, 'goals').catch(
        () => undefined,
      )
    : undefined;
  const initialTopScorers =
    statsLeague && players
      ? { competitionId: statsLeague.id, season: statsLeague.season, players }
      : undefined;
  const heading = date ? t('datedHeading', { date: dateLabel(date, typedLocale) }) : t('pageHeading');
  const indexablePage = !date || isHomeDateIndexable(date, win.todayKey, dayFixtures.length > 0);
  const pageUrl = `${baseUrl}${date ? homeDateHref(locale, date) : `/${locale}`}`;
  const list = indexablePage
    ? buildFixtureItemList(
        pageUrl,
        heading,
        groupByCompetition(
          dayFixtures,
          new Set(),
          rankFrom(POPULAR_ORDER),
          (id) => competitions[id]?.priority ?? 100,
        ).flatMap(({ fixtures }) =>
          fixtures.flatMap(({ id, homeTeam, awayTeam }) => {
            if (!homeTeam?.slug || !awayTeam?.slug) return [];
            return [
              `${baseUrl}${matchHref(locale, { id, homeSlug: homeTeam.slug, awaySlug: awayTeam.slug })}`,
            ];
          }),
        ),
      )
    : null;

  return (
    <>
      {indexablePage && (
        <JsonLd
          graph={buildGraph(
            buildWebPage({
              url: pageUrl,
              name: heading,
              locale,
              baseUrl,
              type: 'CollectionPage',
              mainEntityId: list?.['@id'],
            }),
            list,
          )}
        />
      )}
      <div className={`mc ${mcFont.variable}`}>
        <div className="mc-mainarea">
          <HomeView
            locale={typedLocale}
            todayKey={win.todayKey}
            selectedDay={win.selectedDay}
            datedView={Boolean(date)}
            now={win.now}
            dayKeys={dayKeys}
            fixtures={fixtures}
            competitions={competitions}
            editorialOrder={[...POPULAR_ORDER]}
            standings={standings}
            initialTopScorers={initialTopScorers}
            featured={featured}
            labels={{
              heading,
              featuredMatch: tLeague('featuredMatch'),
              comingUp: tHome('comingUp'),
              todaysMatches: tHome('todaysMatches'),
              chooseDay: tHome('chooseDay'),
              all: tHome('all'),
              live: tHome('live'),
              upcoming: tHome('upcoming'),
              finished: tHome('finished'),
              liveStandings: tHome('liveStandings'),
              chooseLeague: tHome('chooseLeague'),
              playerStats: {
                heading: tHome('playerStats'),
                chooseStat: tHome('chooseStat'),
                loading: tHome('loadingStats'),
                error: tHome('statsError'),
                retry: tHome('retryStats'),
              },
              matchCentre: tHome('matchCentre'),
              today: t('today'),
              yesterday: t('yesterday'),
              tomorrow: t('tomorrow'),
              liveTag: tMatch('live'),
              halfTime: tMatch('halfTime'),
              fullTime: tMatch('fullTime'),
              noMatchesDay: tHome('noMatchesDay'),
              noMatchesFilter: tHome('noMatchesFilter'),
              showAll: tHome('showAll'),
            }}
          />
        </div>
      </div>
    </>
  );
}
