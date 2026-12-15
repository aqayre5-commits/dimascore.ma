import { getTranslations } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { locales } from '@/lib/i18n/config';
import { BASE_URL } from '@/lib/constants/site';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { leagueTrackerHref } from '@/lib/competitions/league-navigation';
import { competitionAlternates } from '@/lib/seo/competition-canonical';
import { regionalLeagueContent } from '@/lib/seo/regional-league-content';
import { usesLocalizedFootballRoute } from '@/lib/seo/regional-league-routes';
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
  if (entry && usesLocalizedFootballRoute(entry.competitionId)) {
    const { year, trackerYears } = await resolveTrackerSelection(
      entry.competitionId,
      trackerRequestedSeason((await searchParams).season),
    );
    const season = year != null && trackerYears.includes(year) ? year : null;
    const base = competitionAlternates(entry, locale, null, null, '/tracker');
    const languages = Object.fromEntries(
      Object.entries(base.languages).map(([key, url]) => [key, leagueTrackerHref(url, season)]),
    );
    const competition = regionalLeagueContent(
      entry.competitionId,
      locale,
      season != null ? formatSeasonLabel(season) : '',
    );
    return {
      title: competition ? `${t('title')} · ${competition.heading}` : t('title'),
      alternates: { canonical: languages[locale], languages },
    };
  }
  return { title: t('title') };
}

export default function TrackerPage(props: { params: Params; searchParams: TrackerSearchParams }) {
  return <CompetitionTrackerPage {...props} />;
}
