import Link from 'next/link';
import { PlayerPhoto } from '@/components/shared/PlayerPhoto';
import { ScorePair } from '@/components/shared/ScorePair';
import type { MoroccanPerformance } from '@/lib/db/queries/right-rail';
import type { Locale } from '@/lib/i18n/config';
import { matchHref } from '@/lib/seo/match-slug';
import { playerHref } from '@/lib/seo/person-paths';
import { formatShortDate, SITE_TZ } from '@/lib/utils/date';

interface Props {
  rows: MoroccanPerformance[];
  locale: Locale;
  labels: {
    empty: string;
    goal: (count: number) => string;
    assist: (count: number) => string;
    minutes: (count: number) => string;
    cleanSheet: string;
  };
}

export function LionsAbroadPerformances({ rows, locale, labels }: Props) {
  if (rows.length === 0) return <p className="lions-muted">{labels.empty}</p>;

  return (
    <ul className="lions-performances">
      {rows.map((row) => (
        <li key={`${row.playerId}-${row.fixtureId}`} className="lions-performance">
          <PlayerPhoto
            size={36}
            src={row.photoUrl}
            name={row.playerName}
            className="lions-performance-photo"
          />
          <div className="lions-performance-body">
            <Link
              href={playerHref(locale, row.playerSlug)}
              className="lions-person"
              prefetch={false}
            >
              {row.playerName}
            </Link>
            <div className="lions-muted">
              {row.clubName && (
                <>
                  <bdi>{row.clubName}</bdi> ·{' '}
                </>
              )}
              <time dateTime={row.kickoffAt}>
                {formatShortDate(row.kickoffAt, locale, SITE_TZ)}
              </time>
            </div>
            <Link
              href={matchHref(locale, {
                id: row.fixtureId,
                homeSlug: row.homeTeamSlug,
                awaySlug: row.awayTeamSlug,
              })}
              className="lions-performance-match"
              prefetch={false}
            >
              <bdi>{row.homeTeamName}</bdi> <ScorePair home={row.homeScore} away={row.awayScore} />{' '}
              <bdi>{row.awayTeamName}</bdi>
            </Link>
          </div>
          <div className="lions-contributions">
            {row.goals > 0 && <span>{labels.goal(row.goals)}</span>}
            {row.assists > 0 && <span>{labels.assist(row.assists)}</span>}
            {row.cleanSheet && <span>{labels.cleanSheet}</span>}
            {row.goals <= 0 && row.assists <= 0 && !row.cleanSheet && (
              <span className="lions-muted">{labels.minutes(row.minutesPlayed)}</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
