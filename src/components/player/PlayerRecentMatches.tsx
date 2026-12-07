import { useFormatter, useTranslations } from 'next-intl';
import { CompetitionMatchRow } from '@/components/league/template/CompetitionBits';
import { LocalTime } from '@/components/shared/LocalTime';
import { MatchLink } from '@/components/shared/MatchLink';
import { TeamMark } from '@/components/shared/TeamMark';
import { competitionDisplayName } from '@/lib/competitions/display-name';
import { findEntryByCompetitionId } from '@/lib/constants/competitions-mega-menu';
import type { PlayerRecentMatch } from '@/lib/db/queries/player';
import type { Locale } from '@/lib/i18n/config';
import { matchupLabel } from '@/lib/i18n/feed-labels';
import { teamLabel } from '@/lib/i18n/localized-names';
import { previewFromFixtureRow } from '@/lib/match-header-preview';
import { matchHref } from '@/lib/seo/match-slug';
import { playerEditionLabel } from './player-stat-labels';

export function PlayerRecentMatches({
  matches,
  locale,
  compact = false,
}: {
  matches: PlayerRecentMatch[];
  locale: Locale;
  compact?: boolean;
}) {
  const t = useTranslations('playerPage');
  const tTournament = useTranslations('tournament');
  const tMenu = useTranslations('megaMenu');
  const tVenue = useTranslations('teamPage');
  const tMinutes = useTranslations('premierLeagueMatchweek');
  const format = useFormatter();

  if (matches.length === 0) return <p className="player-empty">{tTournament('noMatches')}</p>;

  return (
    <div className={compact ? 'player-appearance-list' : 'player-fixtures'}>
      {matches.map(
        ({
          fixture,
          teamId,
          competitionId,
          competitionName,
          seasonYear,
          minutes,
          rating,
          goals,
          assists,
        }) => {
          const entry = competitionId == null ? null : findEntryByCompetitionId(competitionId);
          const validRating = rating != null && rating > 0 ? rating : null;
          const competition = competitionDisplayName(
            competitionName,
            locale,
            entry && tMenu.has(entry.labelKey) ? tMenu(entry.labelKey) : null,
          );
          if (compact) {
            const home = fixture.homeTeamId === teamId;
            const opponent = home ? fixture.awayTeam : fixture.homeTeam;
            const opponentName = teamLabel(opponent, locale, opponent?.code ?? '—');
            const venue = tVenue(home ? 'home' : 'away');
            const score =
              fixture.homeScore != null && fixture.awayScore != null
                ? `${format.number(fixture.homeScore)}–${format.number(fixture.awayScore)}`
                : null;
            const outcome =
              [
                goals && t('appearanceGoals', { count: goals }),
                assists && t('appearanceAssists', { count: assists }),
              ]
                .filter(Boolean)
                .join(' · ') || (minutes != null ? tMinutes('minutes', { n: minutes }) : null);
            const match = matchupLabel(
              teamLabel(fixture.homeTeam, locale, fixture.homeTeam?.code ?? '—'),
              teamLabel(fixture.awayTeam, locale, fixture.awayTeam?.code ?? '—'),
              locale,
            );

            return (
              <MatchLink
                key={fixture.id}
                matchId={String(fixture.id)}
                href={matchHref(locale, {
                  id: fixture.id,
                  homeSlug: fixture.homeTeam?.slug,
                  awaySlug: fixture.awayTeam?.slug,
                })}
                preview={previewFromFixtureRow(fixture)}
                className="player-appearance"
                ariaLabel={[match, score, outcome].filter(Boolean).join(' · ')}
              >
                <LocalTime
                  date={fixture.kickoffAt}
                  locale={locale}
                  format="date"
                  dateOptions={{ day: 'numeric', month: 'short' }}
                />
                <span className="player-appearance-opponent">
                  {opponent && (
                    <TeamMark
                      teamId={opponent.id}
                      src={opponent.logoUrl}
                      status={opponent.logoStatus}
                      countryCode={opponent.countryCode}
                      isNational={opponent.isNational}
                      name={opponentName}
                      size={20}
                      className="player-affiliation-mark"
                    />
                  )}
                  <span>
                    <bdi>{opponentName}</bdi>
                    <small className="player-muted">
                      {competition && (
                        <>
                          <bdi>{competition}</bdi> ·{' '}
                        </>
                      )}
                      {venue}
                    </small>
                  </span>
                </span>
                <strong>
                  <bdi dir="ltr">{score ?? '—'}</bdi>
                </strong>
                <span className="player-appearance-outcome">{outcome}</span>
              </MatchLink>
            );
          }
          return (
            <article className="player-fixture" key={fixture.id}>
              <div className="player-fixture-context">
                {competition ? (
                  <span>
                    <bdi>{competition}</bdi>
                    {' · '}
                    <bdi>{playerEditionLabel(competitionId, seasonYear)}</bdi>
                  </span>
                ) : null}
                <LocalTime
                  date={fixture.kickoffAt}
                  locale={locale}
                  format="date"
                  dateOptions={{ weekday: 'short', day: 'numeric', month: 'short' }}
                />
              </div>
              <CompetitionMatchRow fixture={fixture} locale={locale} />
              {(minutes != null ||
                validRating != null ||
                (goals ?? 0) > 0 ||
                (assists ?? 0) > 0) && (
                <dl className="player-appearance-stats">
                  {[
                    { label: t('minutes'), value: minutes },
                    { label: t('rating'), value: validRating?.toFixed(1) },
                    { label: t('goals'), value: goals && goals > 0 ? goals : null },
                    { label: t('assists'), value: assists && assists > 0 ? assists : null },
                  ].map(({ label, value }) =>
                    value == null ? null : (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>
                          <bdi>{value}</bdi>
                        </dd>
                      </div>
                    ),
                  )}
                </dl>
              )}
            </article>
          );
        },
      )}
    </div>
  );
}
