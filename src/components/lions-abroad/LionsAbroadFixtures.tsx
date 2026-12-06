import Link from 'next/link';
import { LocalTime } from '@/components/shared/LocalTime';
import { ScorePair } from '@/components/shared/ScorePair';
import { getMatchState, isLive } from '@/lib/match-status';
import type { LionsAbroadFixture } from '@/lib/db/queries/lions-abroad';
import type { Locale } from '@/lib/i18n/config';
import { localizeMatchStatus } from '@/lib/i18n/feed-labels';
import { matchHref } from '@/lib/seo/match-slug';
import { playerHref } from '@/lib/seo/person-paths';
import { teamHref } from '@/lib/team/hub-paths';
import { toSiteDateKey } from '@/lib/utils/date';

interface Labels {
  live: string;
  today: string;
  weekend: string;
  upcoming: string;
  emptyFixtures: string;
  vs: string;
  minutes: string;
  goals: string;
  assists: string;
  rating: string;
}

interface Props {
  fixtures: LionsAbroadFixture[];
  observedAt: number;
  locale: Locale;
  labels: Labels;
}

export function LionsAbroadFixtures({ fixtures, observedAt, locale, labels }: Props) {
  const now = new Date(observedAt);
  const today = toSiteDateKey(now);
  const buckets: Record<'live' | 'today' | 'weekend' | 'upcoming', LionsAbroadFixture[]> = {
    live: [],
    today: [],
    weekend: [],
    upcoming: [],
  };
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });

  for (const f of fixtures) {
    if (isLive(f.statusCode)) {
      buckets.live.push(f);
      continue;
    }
    const kickoff = new Date(f.kickoffAt);
    const key = toSiteDateKey(kickoff);
    if (key === today) {
      buckets.today.push(f);
      continue;
    }
    if (key < today || getMatchState(f.statusCode, kickoff, now) !== 'upcoming') continue;
    const weekday = new Date(`${key}T12:00:00Z`).getUTCDay();
    const weekend = weekday === 5 || weekday === 6 || weekday === 0;
    buckets[weekend ? 'weekend' : 'upcoming'].push(f);
  }

  const sections = (['live', 'today', 'weekend', 'upcoming'] as const).filter(
    (key) => buckets[key].length > 0,
  );

  if (sections.length === 0) {
    return <p className="text-sm text-text-tertiary">{labels.emptyFixtures}</p>;
  }

  return (
    <div className="space-y-4">
      {sections.map((key) => (
        <section key={key}>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-tertiary">
            {labels[key]}
          </h2>
          <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-bg-surface">
            {buckets[key].map((f) => (
              <li key={f.id}>
                <Link
                  href={matchHref(locale, {
                    id: f.id,
                    homeSlug: f.homeTeamSlug,
                    awaySlug: f.awayTeamSlug,
                  })}
                  className="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-bg-surface-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 truncate text-sm font-medium text-text-primary">
                      {f.homeTeamName} {labels.vs} {f.awayTeamName}
                    </p>
                    <span className="shrink-0 text-sm tabular-nums text-text-secondary">
                      {f.homeScore != null && f.awayScore != null && (
                        <ScorePair home={f.homeScore} away={f.awayScore} className="me-2" />
                      )}
                      {isLive(f.statusCode) ? (
                        <span className="font-bold text-score-live">
                          {f.minute != null ? `${number.format(f.minute)}′` : labels.live}
                        </span>
                      ) : getMatchState(f.statusCode, new Date(f.kickoffAt), now) === 'upcoming' ? (
                        <LocalTime date={f.kickoffAt} locale={locale} format="kickoff" />
                      ) : (
                        localizeMatchStatus(f.statusCode, locale)
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] text-text-tertiary">{f.competitionName}</p>
                </Link>
                <ul className="grid gap-1 px-4 pb-3 text-xs text-text-secondary">
                  {f.players.map((p) => (
                    <li key={p.playerId} className="flex flex-wrap gap-x-2 gap-y-1">
                      <Link
                        href={playerHref(locale, p.playerSlug)}
                        className="font-medium hover:underline"
                      >
                        {p.playerName}
                      </Link>
                      {p.clubSlug ? (
                        <Link
                          href={teamHref(locale, {
                            slug: p.clubSlug,
                            isNational: false,
                            countryCode: p.clubCountryCode,
                          })}
                          className="hover:underline"
                        >
                          {p.clubName}
                        </Link>
                      ) : (
                        <span>{p.clubName}</span>
                      )}
                      {(['minutes', 'goals', 'assists', 'rating'] as const).map((metric) => {
                        const value = p[metric];
                        return value == null ? null : (
                          <span key={metric} className="text-text-tertiary">
                            {labels[metric]} <bdi>{number.format(value)}</bdi>
                          </span>
                        );
                      })}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
