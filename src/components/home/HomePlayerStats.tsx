'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { PeriodSelect, PlayerRanking } from '@/components/league/template/CompetitionBits';
import {
  HOME_PLAYER_METRICS,
  type HomePlayerMetric,
  type HomePlayerStat,
  type HomePlayerStatsSnapshot,
} from '@/lib/home/player-stats';
import type { Locale } from '@/lib/i18n/config';

export interface HomePlayerStatsLabels {
  heading: string;
  chooseStat: string;
  loading: string;
  error: string;
  retry: string;
}

export function HomePlayerStats({
  competitionId,
  competitionName,
  season,
  locale,
  labels,
  initialTopScorers,
}: {
  competitionId: number;
  competitionName: string;
  season: number;
  locale: Locale;
  labels: HomePlayerStatsLabels;
  initialTopScorers?: HomePlayerStatsSnapshot;
}) {
  const tLeague = useTranslations('leaguePage');
  const tCards = useTranslations('teamHub');
  const section = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [metric, setMetric] = useState<HomePlayerMetric>('goals');

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setVisible(true);
        observer.disconnect();
      },
      { rootMargin: '240px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { data, isError, isFetching, refetch } = useQuery<HomePlayerStat[]>({
    queryKey: ['home-player-stats', competitionId, season, locale, metric],
    initialData:
      metric === 'goals' &&
      initialTopScorers?.competitionId === competitionId &&
      initialTopScorers.season === season
        ? initialTopScorers.players
        : undefined,
    enabled: visible,
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        competition: String(competitionId),
        season: String(season),
        locale,
        metric,
      });
      const response = await fetch(`/api/v1/home/player-stats?${params}`, { signal });
      if (!response.ok) throw new Error(`Player stats request failed (${response.status})`);
      return response.json();
    },
  });

  const metricLabels = {
    goals: tLeague('topScorers'),
    assists: tLeague('topAssists'),
    yellow: tCards('yellow'),
    red: tCards('red'),
  };
  const valueLabels = {
    goals: tLeague('goals'),
    assists: tLeague('assists'),
    yellow: tLeague('yellowCards'),
    red: tLeague('redCards'),
  };

  return (
    <section ref={section} className="home-stats" aria-labelledby="home-stats-title">
      <h2 id="home-stats-title">{labels.heading}</h2>
      <div className="home-stats-controls">
        <span className="home-stats-edition">
          <bdi>{competitionName}</bdi> · <bdi>{season}</bdi>
        </span>
        <span id="home-stats-metric" className="ds-home-vh">
          {labels.chooseStat}
        </span>
        <PeriodSelect
          value={metric}
          display={metricLabels[metric]}
          labelledBy="home-stats-metric"
          onChange={(value) => {
            setVisible(true);
            setMetric(value as HomePlayerMetric);
          }}
        >
          {HOME_PLAYER_METRICS.map((option) => (
            <option key={option} value={option}>
              {metricLabels[option]}
            </option>
          ))}
        </PeriodSelect>
      </div>
      {data ? (
        <PlayerRanking
          title={metricLabels[metric]}
          valueLabel={valueLabels[metric]}
          tableLabel={`${metricLabels[metric]} · ${competitionName} · ${season}`}
          players={data}
          locale={locale}
          emptyMessage={tLeague('noDataForCompetition')}
          hideTitle
        />
      ) : isError ? (
        <p className="empty" role="status">
          {labels.error}{' '}
          <button type="button" className="link" onClick={() => void refetch()}>
            {labels.retry}
          </button>
        </p>
      ) : (
        <p className="empty" role="status" aria-busy={isFetching}>
          {labels.loading}
        </p>
      )}
    </section>
  );
}
