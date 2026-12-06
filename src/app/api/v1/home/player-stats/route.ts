import { cacheLife } from 'next/cache';
import { directoryEntries } from '@/lib/constants/competition-directory';
import { db } from '@/lib/db/client';
import { getAvailableSeasons } from '@/lib/db/queries/league';
import { HOME_PLAYER_METRICS } from '@/lib/home/player-stats';
import { getHomePlayerStats } from '@/lib/home/player-stats.server';
import { locales } from '@/lib/i18n/config';

const competitions = new Set(directoryEntries('en').map((entry) => entry.competitionId));

async function competitionSeasons(competitionId: number) {
  'use cache';
  cacheLife('minutes');
  return (await getAvailableSeasons(db, competitionId, false)).map(({ year }) => year);
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get('competition') ?? '';
  const year = params.get('season') ?? '';
  const competitionId = Number(id);
  const season = Number(year);
  const locale = locales.find((value) => value === params.get('locale'));
  const metric = HOME_PLAYER_METRICS.find((value) => value === params.get('metric'));
  if (
    !/^\d{1,9}$/.test(id) ||
    !competitions.has(competitionId) ||
    !/^\d{4}$/.test(year) ||
    !locale ||
    !metric
  ) {
    return Response.json(
      { error: 'Invalid competition, season, locale or metric' },
      { status: 400 },
    );
  }

  if (!(await competitionSeasons(competitionId)).includes(season)) {
    return Response.json({ error: 'Competition season not found' }, { status: 404 });
  }

  const rows = await getHomePlayerStats(competitionId, season, locale, metric);
  return Response.json(rows, {
    headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' },
  });
}
