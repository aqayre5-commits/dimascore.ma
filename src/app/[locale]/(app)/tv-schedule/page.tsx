import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { Tv } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { JsonLd } from '@/components/seo/JsonLd';
import { TvSchedule } from '@/components/tv-schedule/TvSchedule';
import { competitionHubDisplayName } from '@/lib/competitions/display-name';
import { findEntryByCompetitionId } from '@/lib/constants/competitions-mega-menu';
import { BASE_URL } from '@/lib/constants/site';
import { getCachedNow } from '@/lib/cached-now';
import type { Locale } from '@/lib/i18n/config';
import { requireLocale } from '@/lib/i18n/require-locale';
import { buildGraph, buildWebPage } from '@/lib/seo/jsonld';
import { buildStaticPageMetadata } from '@/lib/seo/static-page-metadata';
import { loadTvSchedule } from '@/lib/tv-schedule/data';
import {
  parseTvScheduleQuery,
  tvScheduleLabelKeys,
  type ScheduleSearchParams,
  type TvScheduleLabels,
} from '@/lib/tv-schedule/query';
import '@/components/league/competition-page.css';
import '@/components/tv-schedule/tv-schedule.css';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<ScheduleSearchParams>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'tvSchedule' });
  return buildStaticPageMetadata(locale, 'tv-schedule', {
    title: t('title'),
    description: t('description'),
  });
}

async function ScheduleContent({
  locale,
  searchParams,
  heading,
}: {
  locale: Locale;
  searchParams: Props['searchParams'];
  heading: ReactNode;
}) {
  const [now, rawQuery, t, menu] = await Promise.all([
    getCachedNow(),
    searchParams,
    getTranslations({ locale, namespace: 'tvSchedule' }),
    getTranslations({ locale, namespace: 'megaMenu' }),
  ]);
  const query = parseTvScheduleQuery(rawQuery, new Date(now));
  const schedule = await loadTvSchedule({
    date: query.date,
    timeZone: query.timeZone,
    competition: query.competition,
    season: query.week?.season,
    matchweek: query.week?.matchweek,
    bzzoiroOnly: true,
  });
  const competitions = schedule.competitions.map((competition) => {
    const entry = findEntryByCompetitionId(competition.id);
    return {
      id: competition.id,
      name: competitionHubDisplayName(
        competition.id,
        competition.name,
        locale,
        entry ? menu(entry.labelKey) : undefined,
        competition.slug,
      ),
      logoUrl: competition.logoUrl,
      displayPriority: competition.displayPriority,
    };
  });
  const labels = Object.fromEntries(
    tvScheduleLabelKeys.map((key) => [key, t(key)]),
  ) as TvScheduleLabels;
  return (
    <TvSchedule
      {...schedule}
      competitions={competitions}
      heading={heading}
      locale={locale}
      now={now}
      query={query}
      labels={labels}
      formatMessages={{
        channelsIn: t.raw('channelsIn'),
        allChannelsIn: t.raw('allChannelsIn'),
        listingsUpdated: t.raw('listingsUpdated'),
        matchweek: t.raw('matchweek'),
      }}
      matchweekLabel={query.week ? t('matchweek', { number: query.week.matchweek }) : undefined}
    />
  );
}

export default async function TvSchedulePage({ params, searchParams }: Props) {
  const locale = requireLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'tvSchedule' });
  const heading = (
    <div className="tv-header__copy">
      <h1>
        <Tv size={36} aria-hidden="true" />
        {t('title')}
      </h1>
      <p>{t('subtitle')}</p>
    </div>
  );
  return (
    <div className="pl tv-schedule">
      <JsonLd
        graph={buildGraph(
          buildWebPage({
            url: `${BASE_URL}/${locale}/tv-schedule`,
            name: t('title'),
            locale,
            baseUrl: BASE_URL,
            type: 'CollectionPage',
          }),
        )}
      />
      <Suspense
        fallback={
          <p className="tv-schedule__message" role="status">
            {t('loading')}
          </p>
        }
      >
        <ScheduleContent locale={locale} searchParams={searchParams} heading={heading} />
      </Suspense>
    </div>
  );
}
