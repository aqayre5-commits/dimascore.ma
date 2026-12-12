'use client';

import { useId, useMemo, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { PeriodSelect } from '@/components/league/template/CompetitionBits';
import { TeamMark } from '@/components/shared/TeamMark';
import type { PlayerSeasonStat } from '@/lib/db/queries/player';
import type { Locale } from '@/lib/i18n/config';
import type { LinkedPlayerSeasonStat } from '@/lib/player/competition-stats-links';
import { PlayerCompetitionName } from './PlayerCompetitionName';
import {
  orderedPlayerStats,
  playerStatEdition,
  playerStatCompetition,
  playerStatKey,
  playerStatTeam,
} from './player-stat-labels';

interface PlayerSeasonStatsProps {
  stats: LinkedPlayerSeasonStat[];
  locale: Locale;
  currentTeamId?: number;
  goalkeeper: boolean;
}

type Scope = 'club' | 'national';

function statScope(stat: PlayerSeasonStat): Scope {
  return stat.teamIsNational ? 'national' : 'club';
}

function editionOption(stat: PlayerSeasonStat, locale: Locale) {
  return [
    playerStatCompetition(stat, locale),
    playerStatEdition(stat),
    playerStatTeam(stat, locale),
  ]
    .filter(Boolean)
    .join(' · ');
}

export function PlayerStatSummary({
  stat,
  locale,
  goalkeeper,
  compact = false,
}: {
  stat: LinkedPlayerSeasonStat;
  locale: Locale;
  goalkeeper: boolean;
  compact?: boolean;
}) {
  const t = useTranslations('playerPage');
  const format = useFormatter();
  const metrics = stat.metrics;
  const team = playerStatTeam(stat, locale);
  const competition = playerStatCompetition(stat, locale);
  const edition = playerStatEdition(stat);
  const competitionName = competition && (
    <PlayerCompetitionName name={competition} edition={edition} href={stat.competitionHref} />
  );
  const headline = [
    { label: t(compact ? 'appearanceTotal' : 'appearances'), value: metrics.appearances },
    ...(compact ? [{ label: t('minutes'), value: metrics.minutes }] : []),
    ...(goalkeeper
      ? [
          { label: t('saves'), value: metrics.saves },
          { label: t('conceded'), value: metrics.conceded },
        ]
      : [
          { label: t('goals'), value: metrics.goals },
          { label: t('assists'), value: metrics.assists },
        ]),
  ].filter(({ value }) => value != null);
  const details = [
    { label: t('minutes'), value: metrics.minutes },
    { label: t('rating'), value: metrics.rating?.toFixed(1) },
    { label: t('passes'), value: metrics.passesTotal },
    { label: t('yellowCards'), value: metrics.yellowCards },
    { label: t('redCards'), value: metrics.redCards },
  ].filter(({ value }) => value != null);
  const primary = headline.length ? headline : compact ? details.slice(0, 3) : [];

  return (
    <div
      className={compact ? 'player-stat-summary-compact' : 'player-data-card player-stat-summary'}
    >
      {compact ? (
        <p className="player-stat-scope player-muted">
          {competitionName && <>{competitionName} · </>}
          {team && (
            <>
              <bdi>{team}</bdi> ·{' '}
            </>
          )}
          <bdi>{edition}</bdi>
        </p>
      ) : (
        <div className="player-stat-identity">
          {team && (
            <TeamMark
              teamId={stat.teamId}
              src={stat.teamLogoUrl}
              countryCode={stat.teamCountryCode}
              isNational={stat.teamIsNational}
              name={team}
              size={32}
              className="player-affiliation-mark"
            />
          )}
          <div>
            {team && (
              <strong>
                <bdi>{team}</bdi>
              </strong>
            )}
            <div className="player-muted">
              {competitionName && <>{competitionName} · </>}
              <bdi>{edition}</bdi>
            </div>
          </div>
        </div>
      )}
      {primary.length > 0 && (
        <dl className={compact ? 'player-data-card player-stat-metrics' : 'player-stat-metrics'}>
          {primary.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <bdi>{typeof value === 'number' ? format.number(value) : value}</bdi>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {!compact && details.length > 0 && (
        <dl className="player-info-list">
          {details.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <bdi>{value}</bdi>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {!headline.length && !details.length && <p className="player-empty">{t('noSeasonData')}</p>}
    </div>
  );
}

export function PlayerSeasonStats({
  stats,
  locale,
  goalkeeper,
  currentTeamId,
}: PlayerSeasonStatsProps) {
  const t = useTranslations('playerPage');
  const tNavigation = useTranslations('topbar');
  const scopeLabel = useId();
  const editionLabel = useId();
  const ordered = useMemo(() => orderedPlayerStats(stats, currentTeamId), [stats, currentTeamId]);
  const scopes = [...new Set(ordered.map(statScope))];
  const [storedScope, setScope] = useState<Scope>(() =>
    scopes.includes('club') ? 'club' : 'national',
  );
  const [selectedKey, setSelection] = useState('');
  const scope = scopes.includes(storedScope) ? storedScope : (scopes[0] ?? storedScope);
  const editions = ordered.filter((record) => statScope(record) === scope);
  const current = editions.find((record) => playerStatKey(record) === selectedKey) ?? editions[0];
  const scopeText = { club: t('club'), national: tNavigation('nationalTeams') };

  if (!current) return <p className="player-empty">{t('noSeasonData')}</p>;

  return (
    <section className="player-section">
      <div className="player-stat-controls">
        {scopes.length > 1 && (
          <>
            <span className="sr-only" id={scopeLabel}>
              {t('teamCol')}
            </span>
            <PeriodSelect
              value={scope}
              display={scopeText[scope]}
              labelledBy={scopeLabel}
              onChange={(value) => {
                if (value !== 'club' && value !== 'national') return;
                setScope(value);
                setSelection('');
              }}
            >
              {scopes.map((item) => (
                <option key={item} value={item}>
                  {scopeText[item]}
                </option>
              ))}
            </PeriodSelect>
          </>
        )}
        {editions.length > 1 && (
          <>
            <span className="sr-only" id={editionLabel}>
              {t('competition')} · {t('season')}
            </span>
            <PeriodSelect
              value={playerStatKey(current)}
              onChange={setSelection}
              labelledBy={editionLabel}
              display={editionOption(current, locale)}
            >
              {editions.map((record) => (
                <option key={playerStatKey(record)} value={playerStatKey(record)}>
                  {editionOption(record, locale)}
                </option>
              ))}
            </PeriodSelect>
          </>
        )}
      </div>
      <PlayerStatSummary stat={current} locale={locale} goalkeeper={goalkeeper} />
    </section>
  );
}
