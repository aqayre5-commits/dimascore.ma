import { getTranslations } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { locales } from '@/lib/i18n/config';
import { BASE_URL } from '@/lib/constants/site';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { leagueTrackerHref } from '@/lib/competitions/league-navigation';
import { competitionAlternates } from '@/lib/seo/competition-canonical';
import { buildTrackerMeta } from '@/lib/seo/hub-metadata';
import { getCachedCompetition } from '@/lib/competitions/cached-competition';
import { competitionHubDisplayName } from '@/lib/competitions/display-name';
import { supportsLeagueStandingsTracker } from '@/lib/competitions/standings-tracker-policy';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';
import { botolaTrackerPath } from '@/lib/seo/botola-tracker-paths';
import { botolaTrackerSelection } from '@/components/league/tracker/BotolaTrackerRoute';
import {
  CompetitionTrackerPage,
  resolveTrackerSelection,
  trackerRequestedSeason,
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
  const entry = resolveCompetitionEntry(tournament);
  if (entry && supportsLeagueStandingsTracker(entry.competitionId)) {
    const [{ year, trackerYears }, competition, menu] = await Promise.all([
      resolveTrackerSelection(
        entry.competitionId,
        trackerRequestedSeason((await searchParams).season),
      ),
      getCachedCompetition(entry.competitionId),
      getTranslations({ locale, namespace: 'megaMenu' }),
    ]);
    const season = year != null && trackerYears.includes(year) ? year : null;
    const base = competitionAlternates(entry, locale, null, null, '/tracker');
    const languages = Object.fromEntries(
      Object.entries(base.languages).map(([key, url]) => [key, leagueTrackerHref(url, season)]),
    );
    const competitionName = competitionHubDisplayName(
      entry.competitionId,
      competition?.name,
      locale,
      menu(entry.labelKey),
      tournament,
    );
    const { title, description } = buildTrackerMeta({
      competition: competitionName,
      locale,
      seasonLabel: season == null ? '' : formatSeasonLabel(season),
    });
    return {
      title: `${title} | DimaScore`,
      description,
      alternates: { canonical: languages[locale], languages },
      robots: { index: season != null, follow: true },
      openGraph: {
        title,
        description,
        url: languages[locale],
        images: [DEFAULT_SHARE_IMAGE],
        type: 'website',
      },
    };
  }
  return { title: t('title') };
}

export default function TrackerPage(props: { params: Params; searchParams: TrackerSearchParams }) {
  return <CompetitionTrackerPage {...props} />;
}
