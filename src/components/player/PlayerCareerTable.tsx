import { useTranslations } from 'next-intl';
import { IntentLink } from '@/components/shared/IntentLink';
import type { LinkedPlayerSeasonStat } from '@/lib/player/competition-stats-links';
import type { Locale } from '@/lib/i18n/config';
import { teamHref } from '@/lib/team/hub-paths';
import { PlayerCompetitionName } from './PlayerCompetitionName';
import {
  playerStatEdition,
  playerStatCompetition,
  playerStatKey,
  playerStatTeam,
} from './player-stat-labels';

interface PlayerCareerTableProps {
  stats: LinkedPlayerSeasonStat[];
  locale: Locale;
}

export function PlayerCareerTable({ stats, locale }: PlayerCareerTableProps) {
  const t = useTranslations('playerPage');

  if (stats.length === 0) return <p className="player-empty">{t('noSeasonData')}</p>;

  return (
    <>
      {[
        { title: t('clubCareer'), national: false },
        { title: t('internationalCareer'), national: true },
      ].map(({ title, national }) => {
        const rows = stats.filter((stat) => stat.teamIsNational === national);
        return (
          <section key={title} className="player-section">
            <h2>{title}</h2>
            {rows.length > 0 ? (
              <CareerTable rows={rows} locale={locale} title={title} />
            ) : (
              <p className="player-empty">{t('noSeasonData')}</p>
            )}
          </section>
        );
      })}
    </>
  );
}

function CareerTable({
  rows,
  locale,
  title,
}: {
  rows: LinkedPlayerSeasonStat[];
  locale: Locale;
  title: string;
}) {
  const t = useTranslations('playerPage');

  return (
    <div className="player-data-card player-table-scroll">
      <table className="player-career-table">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr>
            <th scope="col">{t('season')}</th>
            <th scope="col">{t('teamCol')}</th>
            <th scope="col">{t('competition')}</th>
            <th scope="col">{t('appearances')}</th>
            <th scope="col">{t('goals')}</th>
            <th scope="col">{t('assists')}</th>
            <th scope="col">{t('rating')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((record) => {
            const team = playerStatTeam(record, locale);
            const edition = playerStatEdition(record);
            return (
              <tr key={playerStatKey(record)}>
                <td>
                  <bdi>{edition}</bdi>
                </td>
                <td>
                  {record.teamSlug ? (
                    <IntentLink
                      href={teamHref(locale, {
                        slug: record.teamSlug,
                        isNational: record.teamIsNational,
                        countryCode: record.teamCountryCode,
                      })}
                    >
                      <bdi>{team || '—'}</bdi>
                    </IntentLink>
                  ) : (
                    <bdi>{team || '—'}</bdi>
                  )}
                </td>
                <td>
                  <PlayerCompetitionName
                    name={playerStatCompetition(record, locale)}
                    href={record.competitionHref}
                    edition={edition}
                  />
                </td>
                <td>
                  <bdi>{record.metrics.appearances ?? '—'}</bdi>
                </td>
                <td>
                  <bdi>{record.metrics.goals ?? '—'}</bdi>
                </td>
                <td>
                  <bdi>{record.metrics.assists ?? '—'}</bdi>
                </td>
                <td>
                  <bdi>{record.metrics.rating?.toFixed(1) ?? '—'}</bdi>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
