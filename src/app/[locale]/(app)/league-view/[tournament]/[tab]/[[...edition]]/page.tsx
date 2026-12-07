import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CompetitionMatchRow, PlayerRanking } from '@/components/league/template/CompetitionBits';
import { getCachedCompetition } from '@/lib/competitions/cached-competition';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { competitionHubDisplayName } from '@/lib/competitions/display-name';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import {
  MATCHWEEK_QUERY_PARAM,
  type MatchweekQuery,
  parseMatchweekQueryValue,
} from '@/lib/competitions/matchweek-query';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { isDomesticLeague } from '@/lib/constants/competitions-mega-menu';
import { competitionAlternates } from '@/lib/seo/competition-canonical';
import { isCompetitionEditionIndexable } from '@/lib/seo/competition-season-indexability';
import { parseLeagueSection, type CompetitionTab } from '@/lib/seo/competition-tab-redirects';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';
import { getHomePlayerStats } from '@/lib/home/player-stats.server';
import { requireLocale } from '@/lib/i18n/require-locale';
import type { Locale } from '@/lib/i18n/config';
import { INTL_LOCALE, SITE_TZ } from '@/lib/utils/date';
import { groupFixturesByDay } from '@/lib/competitions/template-model';
import {
  getCachedLeagueOverview,
  getCachedLeagueStats,
  renderLeaguePage,
} from '@/app/[locale]/(app)/competition/[country]/[tournament]/render-league-page';
import '@/components/league/competition-page.css';

interface Props {
  params: Promise<{ locale: string; tournament: string; tab: string; edition?: string[] }>;
  searchParams: Promise<MatchweekQuery>;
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
      heading,
      competition,
      entry,
      seasonYear,
      cards,
      fixtures: tab === 'fixtures' ? (overview?.fixtures ?? []) : [],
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

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { data } = await route(params);
  return {
    title: data.heading,
    alternates: data.alternates,
    robots: { index: data.indexable, follow: true },
    openGraph: {
      title: data.heading,
      url: data.alternates.canonical,
      siteName: 'DimaScore',
      type: 'website',
      images: [DEFAULT_SHARE_IMAGE],
    },
  };
}

export default async function LeagueViewPage({ params, searchParams }: Props) {
  const locale = requireLocale((await params).locale);
  setRequestLocale(locale);
  const { tab, data } = await route(params);
  const selectedMatchweek =
    tab === 'fixtures'
      ? parseMatchweekQueryValue((await searchParams)[MATCHWEEK_QUERY_PARAM])
      : undefined;
  const statsExtras = data.cards?.map((players, index) => {
    const title = data.t(index === 0 ? 'yellowCards' : 'redCards');
    return <PlayerRanking key={title} title={title} players={players} locale={locale} />;
  });
  const dateLabel = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    dateStyle: 'full',
    timeZone: SITE_TZ,
  });
  const fixtureDays = groupFixturesByDay(data.fixtures);
  const fixtureList = fixtureDays.length ? (
    <details className="pl px-4 py-2 text-sm">
      <summary className="cursor-pointer">{data.t('seasonFixtures')}</summary>
      {fixtureDays.map(({ key, fixtures }) => (
        <section key={key} className="mb-4">
          <h2 className="ghead">{dateLabel.format(new Date(key + 'T12:00:00Z'))}</h2>
          {fixtures.map((fixture) => (
            <CompetitionMatchRow key={fixture.id} fixture={fixture} locale={locale} />
          ))}
        </section>
      ))}
    </details>
  ) : null;
  return renderLeaguePage(
    data.competition,
    data.entry,
    locale,
    locale,
    String(data.seasonYear),
    undefined,
    { section: tab, statsExtras, fixtureList, selectedMatchweek },
  );
}
