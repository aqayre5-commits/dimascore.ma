import type { Metadata, ResolvingMetadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { BASE_URL } from '@/lib/constants/site';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { defaultLocale, locales, type Locale } from '@/lib/i18n/config';
import { botolaTrackerPath } from '@/lib/seo/botola-tracker-paths';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';
import { getBotolaTrackerShare } from '@/lib/og/botola-tracker-share';
import {
  CompetitionTrackerPage,
  resolveTrackerSelection,
  trackerRequestedSeason,
  type TrackerSearchParams,
} from './CompetitionTrackerPage';

type Props = { params: Promise<{ locale: string }>; searchParams: TrackerSearchParams };

const OG_LOCALE = { ar: 'ar_MA', en: 'en_US', fr: 'fr_FR' } as const;

export async function botolaTrackerSelection(searchParams: TrackerSearchParams) {
  const { season } = await searchParams;
  return resolveTrackerSelection(LEAGUE_IDS.BOTOLA_PRO_1, trackerRequestedSeason(season));
}

export function botolaTrackerRoute(routeLocale: Locale) {
  async function ensureRouteLocale(params: Props['params']) {
    if ((await params).locale !== routeLocale) {
      notFound();
    }
  }

  async function generateMetadata(
    { params, searchParams }: Props,
    parent: ResolvingMetadata,
  ): Promise<Metadata> {
    await ensureRouteLocale(params);
    const [{ year, trackerYears }, t] = await Promise.all([
      botolaTrackerSelection(searchParams),
      getTranslations({ locale: routeLocale, namespace: 'standingsTracker' }),
    ]);
    const isProduction = process.env.NODE_ENV === 'production';
    const robots = {
      index: isProduction && year != null && trackerYears.includes(year),
      follow: isProduction,
    };
    if (year == null) return { title: t('title'), robots };

    const season = formatSeasonLabel(year);
    const languages: Record<string, string> = Object.fromEntries(
      locales.map((locale) => [locale, new URL(botolaTrackerPath(locale, year), BASE_URL).href]),
    );
    languages['x-default'] = languages[defaultLocale];
    const canonical = languages[routeLocale];
    const title = t('botolaSeasonTitle', { season });
    const description = t('botolaSeasonDescription', { season });
    const [parentMetadata, share] = await Promise.all([
      parent,
      trackerYears.includes(year)
        ? getBotolaTrackerShare(routeLocale, year, await searchParams).catch(() => null)
        : null,
    ]);
    const images = parentMetadata.openGraph?.images;
    return {
      title,
      description,
      alternates: { canonical, languages },
      robots,
      openGraph: {
        title,
        description,
        url: share?.url ?? canonical,
        siteName: 'DimaScore',
        locale: OG_LOCALE[routeLocale],
        type: 'website',
        images: share ? [share.image] : images?.length ? images : [DEFAULT_SHARE_IMAGE],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        ...(share && { images: [share.image] }),
      },
    };
  }

  async function Page({ params, searchParams }: Props) {
    await ensureRouteLocale(params);
    return (
      <CompetitionTrackerPage
        params={Promise.resolve({ locale: routeLocale, tournament: 'botola-pro' })}
        searchParams={searchParams}
        localizedBotola
      />
    );
  }

  return { generateMetadata, Page };
}
