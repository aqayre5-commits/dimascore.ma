import { getTranslations } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { locales } from '@/lib/i18n/config';
import { BASE_URL } from '@/lib/constants/site';
import { botolaTrackerPath } from '@/lib/seo/botola-tracker-paths';
import { botolaTrackerSelection } from '@/components/league/tracker/BotolaTrackerRoute';
import {
  CompetitionTrackerPage,
  type TrackerSearchParams,
} from '@/components/league/tracker/CompetitionTrackerPage';

type Params = Promise<{ locale: string; country: string; tournament: string }>;

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: TrackerSearchParams;
}) {
  const { locale, tournament } = await params;
  if (!hasLocale(locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: 'standingsTracker' });
  if (tournament === 'botola-pro' && process.env.NODE_ENV === 'production') {
    const { year, trackerYears } = await botolaTrackerSelection(searchParams);
    if (year != null && trackerYears.includes(year)) {
      return {
        title: t('title'),
        alternates: { canonical: new URL(botolaTrackerPath(locale, year), BASE_URL).href },
      };
    }
  }
  return { title: t('title') };
}

export default function TrackerPage(props: { params: Params; searchParams: TrackerSearchParams }) {
  return <CompetitionTrackerPage {...props} />;
}
