import Link from 'next/link';
import { TeamMark } from '@/components/shared/TeamMark';
import { PlayerPhoto } from '@/components/shared/PlayerPhoto';
import { getMatchState, isLive } from '@/lib/match-status';
import type { LionsAbroadFixture } from '@/lib/db/queries/lions-abroad';
import type { Locale } from '@/lib/i18n/config';
import { localizeMatchStatus } from '@/lib/i18n/feed-labels';
import { matchHref } from '@/lib/seo/match-slug';
import { playerHref } from '@/lib/seo/person-paths';
import { teamHref } from '@/lib/team/hub-paths';
import { formatDateLabel, toSiteDateKey } from '@/lib/utils/date';
import { formatServerKickoff } from '@/lib/utils/local-time';

interface Labels {
  live: string;
  today: string;
  emptyFixtures: string;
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
  competitionLabel?: (id: number) => string | undefined;
}

export function LionsAbroadFixtures({
  fixtures,
  observedAt,
  locale,
  labels,
  competitionLabel,
}: Props) {
  const now = new Date(observedAt);
  const today = toSiteDateKey(now);
  const groups = new Map<string, LionsAbroadFixture[]>();
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });

  for (const fixture of fixtures) {
    const kickoff = new Date(fixture.kickoffAt);
    if (Number.isNaN(kickoff.getTime())) continue;
    const day = toSiteDateKey(kickoff);
    const state = getMatchState(fixture.statusCode, kickoff, now);
    if (day !== today && state !== 'upcoming' && state !== 'live') continue;
    const group = groups.get(day);
    if (group) group.push(fixture);
    else groups.set(day, [fixture]);
  }

  if (groups.size === 0) return <p className="lions-muted">{labels.emptyFixtures}</p>;

  return (
    <div className="lions-schedule">
      {[...groups]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, dayFixtures]) => (
          <section key={day}>
            <h3 className="lions-day">
              {day === today && <>{labels.today} · </>}
              <time dateTime={day}>{formatDateLabel(day, locale, '')}</time>
            </h3>
            <ul className="lions-fixtures">
              {dayFixtures.map((fixture) => {
                const kickoff = new Date(fixture.kickoffAt);
                const live = isLive(fixture.statusCode);
                const scheduled = getMatchState(fixture.statusCode, kickoff, now) === 'upcoming';
                const showScores = fixture.homeScore != null && fixture.awayScore != null;
                const competitionName =
                  fixture.competitionId == null
                    ? fixture.competitionName
                    : (competitionLabel?.(fixture.competitionId) ?? fixture.competitionName);
                return (
                  <li className="lions-fixture" key={fixture.id}>
                    <Link
                      href={matchHref(locale, {
                        id: fixture.id,
                        homeSlug: fixture.homeTeamSlug,
                        awaySlug: fixture.awayTeamSlug,
                      })}
                      className="lions-match-link"
                      prefetch={false}
                    >
                      <span className={live ? 'lions-clock lions-live' : 'lions-clock'}>
                        {live ? (
                          fixture.minute != null ? (
                            <bdi>{number.format(fixture.minute)}′</bdi>
                          ) : (
                            labels.live
                          )
                        ) : scheduled && fixture.statusCode !== 'TBD' ? (
                          <time dateTime={fixture.kickoffAt}>
                            <bdi>{formatServerKickoff(kickoff, locale, 'time')}</bdi>
                          </time>
                        ) : (
                          localizeMatchStatus(fixture.statusCode, locale)
                        )}
                      </span>
                      <span className="lions-teams">
                        <span>
                          <TeamMark
                            className="lions-team-mark"
                            size={22}
                            src={fixture.homeTeamLogoUrl}
                            teamId={fixture.homeTeamId}
                            name={fixture.homeTeamName}
                          />
                          <bdi>{fixture.homeTeamName}</bdi>
                          {showScores && <strong>{number.format(fixture.homeScore!)}</strong>}
                        </span>
                        <span>
                          <TeamMark
                            className="lions-team-mark"
                            size={22}
                            src={fixture.awayTeamLogoUrl}
                            teamId={fixture.awayTeamId}
                            name={fixture.awayTeamName}
                          />
                          <bdi>{fixture.awayTeamName}</bdi>
                          {showScores && <strong>{number.format(fixture.awayScore!)}</strong>}
                        </span>
                      </span>
                      {competitionName && (
                        <span className="lions-competition">{competitionName}</span>
                      )}
                    </Link>
                    <ul className="lions-fixture-players">
                      {fixture.players.map((player) => (
                        <li key={player.playerId}>
                          <Link
                            href={playerHref(locale, player.playerSlug)}
                            className="lions-tracked-player"
                            prefetch={false}
                          >
                            <PlayerPhoto size={22} src={player.photoUrl} name={player.playerName} />
                            <bdi>{player.playerName}</bdi>
                          </Link>
                          {player.clubSlug ? (
                            <Link
                              href={teamHref(locale, {
                                slug: player.clubSlug,
                                isNational: false,
                                countryCode: player.clubCountryCode,
                              })}
                              className="lions-affiliation"
                              prefetch={false}
                            >
                              {player.clubName}
                            </Link>
                          ) : (
                            <span className="lions-affiliation">{player.clubName}</span>
                          )}
                          {!scheduled &&
                            (['minutes', 'goals', 'assists', 'rating'] as const).map((metric) => {
                              const value = player[metric];
                              return value == null ? null : (
                                <span key={metric} className="lions-muted">
                                  {labels[metric]} <bdi>{number.format(value)}</bdi>
                                </span>
                              );
                            })}
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
    </div>
  );
}
