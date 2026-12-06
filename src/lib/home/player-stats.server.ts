import 'server-only';

import { cacheLife } from 'next/cache';
import { db } from '@/lib/db/client';
import {
  getResolvedTopAssists,
  getResolvedTopScorers,
  getTopCardsForLeague,
  type TopPlayerRow,
} from '@/lib/db/queries/league';
import type { HomePlayerMetric, HomePlayerStat } from '@/lib/home/player-stats';
import type { Locale } from '@/lib/i18n/config';

const LIMIT = 10;

function toStat(
  player: Pick<TopPlayerRow, 'playerId' | 'playerSlug' | 'playerName' | 'teamName' | 'teamLogo'>,
  value: number,
): HomePlayerStat {
  return {
    id: player.playerId,
    slug: player.playerSlug,
    name: player.playerName,
    team: player.teamName,
    teamLogo: player.teamLogo,
    value,
  };
}

export async function getHomePlayerStats(
  competitionId: number,
  season: number,
  locale: Locale,
  metric: HomePlayerMetric,
): Promise<HomePlayerStat[]> {
  'use cache';
  cacheLife('minutes');
  if (metric === 'yellow' || metric === 'red') {
    const key = metric === 'yellow' ? 'yellowCards' : 'redCards';
    const rows = await getTopCardsForLeague(db, competitionId, season, LIMIT, locale, key);
    return rows.filter((p) => p[key] > 0).map((p) => toStat(p, p[key]));
  }
  const getLeaders = metric === 'goals' ? getResolvedTopScorers : getResolvedTopAssists;
  const rows = await getLeaders(db, competitionId, season, locale, LIMIT);
  return rows.map((p) => toStat(p, p[metric]));
}
