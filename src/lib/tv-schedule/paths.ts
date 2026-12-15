import type { Locale } from '@/lib/i18n/config';

interface TvScheduleLinkFilters {
  date?: string;
  competition?: number;
  season?: number;
  matchweek?: number;
  onTv?: boolean;
  timeZone?: string;
}

export function tvScheduleHref(locale: Locale, filters?: TvScheduleLinkFilters): string {
  const path = `/${locale}/tv-schedule`;
  if (!filters) return path;

  const query = new URLSearchParams();
  const { date, competition, season, matchweek, onTv, timeZone } = filters;
  if (date) query.set('date', date);
  if (competition !== undefined) query.set('competition', String(competition));
  if (season !== undefined) query.set('season', String(season));
  if (matchweek !== undefined) query.set('matchweek', String(matchweek));
  if (onTv) query.set('on-tv', '1');
  if (timeZone) query.set('tz', timeZone);

  const search = query.toString();
  return search ? `${path}?${search}` : path;
}
