import { playerHref } from '@/lib/seo/person-paths';
import Link from 'next/link';
import type { MoroccanPerformance } from '@/lib/db/queries/right-rail';
import type { Locale } from '@/lib/i18n/config';
import { PlayerPhoto } from '@/components/shared/PlayerPhoto';
import { ScorePair } from '@/components/shared/ScorePair';

interface Props {
  performances: MoroccanPerformance[];
  locale: Locale;
  labels: {
    goal: string;
    assist: string;
    cleanSheet: string;
  };
}

export function HomeLionsAbroad({ performances, locale, labels }: Props) {
  if (performances.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-xl border border-border-subtle bg-bg-surface">
      {/* Players */}
      <div className="divide-y divide-border-subtle">
        {performances.map((p) => {
          const hasBadge = p.goals > 0 || p.assists > 0 || p.cleanSheet;

          return (
            <Link
              key={`${p.playerId}-${p.fixtureId}`}
              href={playerHref(locale, p.playerSlug)}
              className="flex items-start gap-2.5 px-4 py-2.5 transition-colors hover:bg-bg-surface-2"
            >
              {/* Player photo */}
              <PlayerPhoto
                src={p.photoUrl}
                name={p.playerName}
                size={32}
                className="size-8 shrink-0 rounded-full object-cover"
              />

              {/* Info */}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-text-primary">{p.playerName}</p>
                <p className="mt-0.5 truncate text-[11px] text-text-tertiary">
                  <bdi>{p.homeTeamName}</bdi>{' '}
                  <ScorePair home={p.homeScore} away={p.awayScore} separator="-" />{' '}
                  <bdi>{p.awayTeamName}</bdi>
                </p>
                {hasBadge && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {p.goals > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-azure/10 px-1.5 py-0.5 text-[10px] font-medium text-accent-azure">
                        {p.goals > 1 ? `${p.goals}x ` : ''}
                        {labels.goal}
                      </span>
                    )}
                    {p.assists > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-emerald/10 px-1.5 py-0.5 text-[10px] font-medium text-accent-emerald">
                        {p.assists > 1 ? `${p.assists}x ` : ''}
                        {labels.assist}
                      </span>
                    )}
                    {p.cleanSheet && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-amber/10 px-1.5 py-0.5 text-[10px] font-medium text-accent-amber">
                        {labels.cleanSheet}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
