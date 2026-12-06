import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  CompetitionMatchRow,
  PlayerRanking,
  StandingsTable,
} from '@/components/league/template/CompetitionBits';
import { LeagueNavigation } from '@/components/league/template/LeagueNavigation';
import { SeoBreadcrumb } from '@/components/chrome/SeoBreadcrumb';
import { LEAGUE_TAB_HASHES } from '@/lib/competitions/league-navigation';
import { getCachedCompetition } from '@/lib/competitions/cached-competition';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { competitionHubDisplayName } from '@/lib/competitions/display-name';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { isDomesticLeague } from '@/lib/constants/competitions-mega-menu';
import { competitionAlternates, competitionEditionPath } from '@/lib/seo/competition-canonical';
import { isCompetitionEditionIndexable } from '@/lib/seo/competition-season-indexability';
import { parseLeagueSection, type CompetitionTab } from '@/lib/seo/competition-tab-redirects';
import { getHomePlayerStats } from '@/lib/home/player-stats.server';
import { requireLocale } from '@/lib/i18n/require-locale';
import type { Locale } from '@/lib/i18n/config';
import { INTL_LOCALE, SITE_TZ, toSiteDateKey } from '@/lib/utils/date';
import {
  getCachedLeagueOverview,
  getCachedLeagueStats,
  LeagueStats,
} from '@/app/[locale]/(app)/competition/[country]/[tournament]/render-league-page';
import '@/components/league/competition-page.css';

interface Props {
  params: Promise<{ locale: string; tournament: string; tab: string; edition?: string[] }>;
}

const load = cache(
  async (locale: Locale, slug: string, tab: CompetitionTab, year: number | null) => {
    const entry = resolveCompetitionEntry(slug);
    if (!entry || !isDomesticLeague(entry)) notFound();
    const [competition, season, t, menu] = await Promise.all([
      getCachedCompetition(entry.competitionId),
      resolveCompetitionSeason(entry.competitionId, year),
      getTranslations({ locale, namespace: 'leaguePage' }),
      getTranslations({ locale, namespace: 'megaMenu' }),
    ]);
    const currentYear = season.currentSeasonYear;
    const seasonYear = season.seasonYear;
    if (
      competition?.type !== 'League' ||
      seasonYear == null ||
      (year != null && seasonYear !== year)
    ) {
      notFound();
    }
    const edition = {
      competitionId: competition.id,
      seasonYear,
      locale,
      finishedSeason: currentYear != null && seasonYear < currentYear,
    };
    const name = competitionHubDisplayName(
      competition.id,
      competition.name,
      locale,
      menu.has(entry.labelKey) ? menu(entry.labelKey) : null,
      slug,
    );
    const label = t(
      tab === 'fixtures' ? 'viewFixtures' : tab === 'standings' ? 'standings' : 'stats',
    );
    const seasonLabel = formatSeasonLabel(seasonYear);
    const heading = `${name} ${seasonLabel} · ${label}`;
    const hub = competitionEditionPath(entry, locale, seasonYear, currentYear);
    const [overview, stats, seasonIndexable, cards] = await Promise.all([
      tab === 'stats'
        ? null
        : getCachedLeagueOverview(competition.id, seasonYear, edition.finishedSeason),
      tab === 'stats' ? getCachedLeagueStats(edition) : null,
      isCompetitionEditionIndexable(competition.id, seasonYear),
      tab === 'stats'
        ? Promise.all([
            getHomePlayerStats(competition.id, seasonYear, locale, 'yellow'),
            getHomePlayerStats(competition.id, seasonYear, locale, 'red'),
          ])
        : null,
    ]);
    const hasRecords = Boolean(
      tab === 'fixtures'
        ? overview?.fixtures.length
        : tab === 'standings'
          ? overview?.standings.length
          : stats?.topScorers.length ||
            stats?.topAssists.length ||
            stats?.cleanSheets.leaders.length ||
            cards?.some((rows) => rows.length),
    );
    return {
      t,
      name,
      heading,
      label,
      hub,
      edition,
      cards,
      fixtures: overview?.fixtures ?? [],
      standings: overview?.standings ?? [],
      indexable: seasonIndexable && hasRecords,
      alternates: competitionAlternates(entry, locale, seasonYear, currentYear, `/${tab}`),
    };
  },
);

async function route(params: Props['params']) {
  const { locale: rawLocale, tournament, tab, edition = [] } = await params;
  const locale = requireLocale(rawLocale);
  const section = parseLeagueSection('/' + [...edition, tab].join('/'));
  if (!section) notFound();
  return {
    locale,
    tab: section.tab,
    data: await load(locale, tournament, section.tab, section.year),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { data } = await route(params);
  return {
    title: data.heading,
    alternates: data.alternates,
    robots: { index: data.indexable, follow: true },
  };
}

export default async function LeagueViewPage({ params }: Props) {
  const locale = requireLocale((await params).locale);
  setRequestLocale(locale);
  const { tab, data } = await route(params);
  const groups = new Map<string, typeof data.fixtures>();
  if (tab === 'fixtures') {
    const ordered = [...data.fixtures].sort(
      (first, second) => new Date(first.kickoffAt).getTime() - new Date(second.kickoffAt).getTime(),
    );
    for (const fixture of ordered) {
      const day = toSiteDateKey(new Date(fixture.kickoffAt));
      const group = groups.get(day);
      if (group) group.push(fixture);
      else groups.set(day, [fixture]);
    }
  }
  const dateLabel = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    dateStyle: 'full',
    timeZone: SITE_TZ,
  });

  return (
    <main className="pl pl-page mx-auto max-w-screen-xl px-4 py-3">
      <SeoBreadcrumb
        compact
        wrap
        segments={[{ label: data.name, href: data.hub }, { label: data.label }]}
      />
      <h1 className="mt-2 mb-3 text-2xl font-semibold">{data.heading}</h1>
      <LeagueNavigation
        locale={locale}
        name={data.name}
        hashes={LEAGUE_TAB_HASHES[locale]}
        active={tab}
        includeTeams={false}
        leagueHref={data.hub}
        sectionHrefs={{
          overview: data.hub,
          fixtures: `${data.hub}/fixtures`,
          standings: `${data.hub}/standings`,
          stats: `${data.hub}/stats`,
        }}
      />
      <div className="mt-4">
        {tab === 'fixtures' &&
          (groups.size ? (
            [...groups].map(([day, fixtures]) => (
              <section key={day} className="mb-4">
                <h2 className="ghead">{dateLabel.format(new Date(day + 'T12:00:00Z'))}</h2>
                {fixtures.map((fixture) => (
                  <CompetitionMatchRow key={fixture.id} fixture={fixture} locale={locale} />
                ))}
              </section>
            ))
          ) : (
            <p>{data.t('noFixtures')}</p>
          ))}
        {tab === 'standings' &&
          (data.standings.length ? (
            <StandingsTable
              standings={data.standings}
              fixtures={data.fixtures}
              locale={locale}
              split="overall"
              caption={data.heading}
            />
          ) : (
            <p>{data.t('comingSoon')}</p>
          ))}
        {tab === 'stats' && (
          <>
            <LeagueStats edition={data.edition} />
            {data.cards?.map((players, index) => {
              const title = data.t(index === 0 ? 'yellowCards' : 'redCards');
              return <PlayerRanking key={title} title={title} players={players} locale={locale} />;
            })}
          </>
        )}
      </div>
      <Link href={data.hub} className="mt-4 inline-block underline">
        {data.name}
      </Link>
    </main>
  );
}
