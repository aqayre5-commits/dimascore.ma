import { isHomeDateKey } from '@/lib/home/date-routes';
import { SITE_TZ, toSiteDateKey } from '@/lib/utils/date';

export type ScheduleSearchParams = Record<string, string | string[] | undefined>;

export const tvScheduleLabelKeys = [
  'viewingCountry',
  'commentary',
  'anyLanguage',
  'competition',
  'allCompetitions',
  'all',
  'live',
  'upcoming',
  'onTv',
  'myMatches',
  'noListings',
  'noFixtures',
  'noFilterMatches',
  'showAll',
  'previousDay',
  'nextDay',
  'chooseDate',
  'browseByDate',
  'channels',
  'topMatches',
  'noTopMatches',
  'soccersApiAttribution',
  'goToToday',
  'showFewerChannels',
  'reset',
  'streaming',
  'matchStatus',
] as const;

export type TvScheduleLabels = Record<(typeof tvScheduleLabelKeys)[number], string>;

function positiveInteger(value: ScheduleSearchParams[string], maximum: number): number | undefined {
  if (typeof value !== 'string' || !/^\d{1,10}$/.test(value)) return undefined;
  const number = Number(value);
  return number > 0 && number <= maximum ? number : undefined;
}

function viewerTimeZone(value: ScheduleSearchParams[string]): string {
  if (typeof value !== 'string' || value.length > 64) return SITE_TZ;
  try {
    return new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return SITE_TZ;
  }
}

export function parseTvScheduleQuery(query: ScheduleSearchParams, now: Date) {
  const timeZone = viewerTimeZone(query.tz);
  const requestedDay =
    typeof query.date === 'string' && isHomeDateKey(query.date) ? query.date : undefined;
  const competition = positiveInteger(query.competition, 2_147_483_647);
  const season = positiveInteger(query.season, 2099);
  const matchweek = positiveInteger(query.matchweek, 100);
  const week =
    competition && season && season >= 1900 && matchweek
      ? { competition, season, matchweek }
      : null;
  return {
    requestedDay,
    date: requestedDay ?? toSiteDateKey(now, timeZone),
    timeZone,
    competition,
    week,
    onTv: query['on-tv'] === '1',
  };
}
