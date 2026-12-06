export const HOME_PLAYER_METRICS = ['goals', 'assists', 'yellow', 'red'] as const;

export type HomePlayerMetric = (typeof HOME_PLAYER_METRICS)[number];

export interface HomePlayerStat {
  id: number;
  slug: string;
  name: string;
  team: string;
  teamLogo: string | null;
  value: number;
}

export interface HomePlayerStatsSnapshot {
  competitionId: number;
  season: number;
  players: HomePlayerStat[];
}
