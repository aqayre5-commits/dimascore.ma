'use client';

import { useMemo, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { LocalTime } from '@/components/shared/LocalTime';
import { TeamMark } from '@/components/shared/TeamMark';
import { ScorePair } from '@/components/shared/ScorePair';
import { useLiveMatch } from '@/components/match/MatchLiveUpdater';
import { useFollows } from '@/hooks/useFollows';
import { formatLiveMinute, matchDisplayPhase, presentMatchStatus } from '@/lib/match-status';
import {
  buildIncidents,
  formatHeroScorerMinutes,
  heroScorers,
  type Incident,
  type Phase,
  type Side,
} from '@/lib/match/match-centre';
import { keyLineups, playerDisplayName } from '@/lib/match/player-identity';
import type { LogoStatus } from '@/lib/logos/status';
import type { Locale } from '@/lib/i18n/config';
import type { MatchHeaderPreview } from '@/lib/match-header-preview';
import { getTeamDisplayName } from '@/lib/utils/team-name';
import { flagImageSrc } from '@/components/shared/Flag';
import { isCountryFlagSrc } from '@/lib/logos/flag-src';
import { crestAlt } from '@/lib/i18n/feed-labels';
import { NavIcon } from './icons';
import { useCentreBook } from './useCentreData';
import type { McMatch, McTeam } from './types';

type T = ReturnType<typeof useTranslations<'matchCentre'>>;

export const Mark = ({
  src,
  className = 'mark',
  size,
  imageSizes,
  alt,
  name,
  code,
  primary,
  secondary,
  status,
  variant = 'team',
}: {
  src: string | null;
  className?: string;
  /** Intrinsic box (width/height attributes) for above-the-fold crests; CSS sets the shown size. */
  size?: number;
  imageSizes?: string;
  alt?: string;
  name?: string | null;
  code?: string | null;
  primary?: string | null;
  secondary?: string | null;
  status?: LogoStatus | null;
  variant?: 'team' | 'competition';
}) => (
  <TeamMark
    className={className}
    src={src}
    status={status}
    size={size}
    imageSizes={imageSizes}
    alt={alt}
    name={name}
    code={code}
    primary={primary}
    secondary={secondary}
    variant={variant}
  />
);

const TeamName = ({ team }: { team: McTeam }) =>
  team.href ? <a href={team.href}>{team.name}</a> : <>{team.name}</>;

export function MatchScoreCard({
  m,
  phase,
  live,
  incidents,
  t,
  preview = false,
}: {
  m: Pick<
    McMatch,
    | 'id'
    | 'locale'
    | 'bcp'
    | 'competition'
    | 'roundLabel'
    | 'roundHref'
    | 'kickoffIso'
    | 'venue'
    | 'venueAddress'
    | 'home'
    | 'away'
  >;
  phase: Phase;
  live: {
    code: string;
    minute: number | null;
    extra: number | null;
    awaitingUpdate: boolean;
    homePenalties: number | null;
    awayPenalties: number | null;
    h: number | null;
    a: number | null;
  };
  incidents: Incident[];
  t: T;
  preview?: boolean;
}) {
  const { followedMatches, toggleMatch } = useFollows();
  const saved = followedMatches.has(m.id);
  const minute = formatLiveMinute(live.minute, live.extra, m.bcp);
  const { h, a, homePenalties, awayPenalties } = live;
  const presented = presentMatchStatus(live.code, { home: h, away: a });
  let status: ReactNode;
  const tStatus = useTranslations('matchDetail');
  if (live.awaitingUpdate) status = tStatus('awaitingUpdate');
  else if (phase === 'halftime') status = t('board.halfTime');
  else if (presented.kind === 'live')
    status =
      live.code === 'BT'
        ? t('board.breakTime')
        : live.code === 'P'
          ? t('board.penalties')
          : `${t('board.live')}${minute ? ` ${minute}` : ''}`;
  else if (presented.kind === 'scheduled') status = t('board.kickoff');
  else if (presented.labelKey === 'extraTime') status = t('board.afterExtraTime');
  else if (presented.labelKey === 'penalties')
    status =
      homePenalties != null && awayPenalties != null
        ? t.rich('board.afterPenalties', {
            score: () => (
              <ScorePair className="mc-score-pair" home={homePenalties} away={awayPenalties} />
            ),
          })
        : t('board.penalties');
  else if (presented.labelKey === 'fullTime') status = t('board.fullTime');
  else if (presented.labelKey === 'postponed') status = t('board.postponed');
  else if (presented.labelKey === 'cancelled') status = t('board.cancelled');
  else if (presented.labelKey === 'abandoned') status = t('board.abandoned');
  else if (presented.labelKey === 'suspended') status = t('board.suspended');
  else if (presented.labelKey === 'interrupted') status = t('board.interrupted');
  else if (presented.labelKey === 'awarded') status = t('board.awarded');
  else if (presented.labelKey === 'walkover') status = t('board.walkover');
  else status = t('board.tbd');
  const hasScore = phase !== 'upcoming' && h != null && a != null;
  const team = (side: Side) => {
    const tm = side === 0 ? m.home : m.away;
    const { shown, hidden } = heroScorers(incidents, side);
    return (
      <div className="mc-team">
        <Mark
          src={tm.logo}
          size={112}
          imageSizes="(max-width: 767px) 64px, clamp(72px, 7.4vw, 112px)"
          alt={tm.logo ? crestAlt(tm.name, m.locale, isCountryFlagSrc(tm.logo)) : undefined}
          name={tm.name}
          code={tm.code}
          primary={tm.primary}
          secondary={tm.secondary}
          status={tm.logoStatus}
        />
        <strong>
          <TeamName team={tm} />
        </strong>
        <div className="mc-scorers">
          {shown.map((line) => {
            const tags = {
              penalty: t('board.penaltyShort'),
              ownGoal: t('board.ownGoalShort'),
            };
            return (
              <small key={line.key}>
                <bdi dir="ltr">
                  {`${playerDisplayName(line.player, null, t('events.unknownPlayer'))} `}
                  <bdi dir="ltr">{formatHeroScorerMinutes(line, tags)}</bdi>
                </bdi>
              </small>
            );
          })}
          {hidden > 0 && (
            <small>
              <a
                href="#events"
                className="mc-more-scorers"
                aria-label={t('board.moreScorersHint', { n: hidden })}
              >
                {t('board.moreScorers', { n: hidden })}
              </a>
            </small>
          )}
        </div>
      </div>
    );
  };
  return (
    <article className="mc-board">
      <div className="mc-kicker">
        {m.competition.href ? (
          <a href={m.competition.href} className="mc-league">
            <Mark src={m.competition.logo} name={m.competition.name} variant="competition" />
            <span>{m.competition.name}</span>
          </a>
        ) : (
          <span className="mc-league">
            <Mark src={m.competition.logo} name={m.competition.name} variant="competition" />
            <span>{m.competition.name}</span>
          </span>
        )}
        {m.roundLabel && (
          <span className="mc-round">
            {m.roundHref ? <a href={m.roundHref}>{m.roundLabel}</a> : m.roundLabel}
          </span>
        )}
        {!preview && (
          <button
            type="button"
            className={`save mc-star${saved ? ' on' : ''}`}
            aria-label={t(saved ? 'board.remove' : 'board.save')}
            aria-pressed={saved}
            onClick={() => toggleMatch(m.id)}
          >
            <NavIcon name="star" />
          </button>
        )}
      </div>
      <div className="mc-scoreline">
        {team(0)}
        <div className="mc-score">
          <span className={`mc-phase${phase === 'live' && !live.awaitingUpdate ? ' playing' : ''}`}>
            {status}
          </span>
          <strong>
            {hasScore ? (
              <ScorePair className="mc-score-pair" home={h} away={a} />
            ) : (
              <LocalTime date={m.kickoffIso} locale={m.locale} format="time" />
            )}
          </strong>
        </div>
        {team(1)}
      </div>
      <div className="mc-meta">
        <span>
          <LocalTime date={m.kickoffIso} locale={m.locale} format="kickoff" />
        </span>
        {m.venue && (
          <span>
            {m.venue}
            {m.venueAddress && (
              <>
                {' '}
                · <bdi>{m.venueAddress}</bdi>
              </>
            )}
          </span>
        )}
      </div>
    </article>
  );
}

export function useMatchScore(m: McMatch) {
  const liveCtx = useLiveMatch();
  const code = liveCtx?.statusCode ?? m.statusCode;
  const live = {
    code,
    awaitingUpdate: liveCtx?.awaitingUpdate ?? false,
    homePenalties: liveCtx ? liveCtx.homeScorePen : m.homeScorePen,
    awayPenalties: liveCtx ? liveCtx.awayScorePen : m.awayScorePen,
    minute: liveCtx ? liveCtx.minute : m.minute,
    extra: liveCtx ? liveCtx.extraMinute : m.extraMinute,
    h: liveCtx ? liveCtx.homeScore : m.homeScore,
    a: liveCtx ? liveCtx.awayScore : m.awayScore,
  };
  const phase = matchDisplayPhase(code, { home: live.h, away: live.a });
  return { liveCtx, live, phase };
}

export function MatchBoard({ match }: { match: McMatch }) {
  const t = useTranslations('matchCentre');
  const { live, phase } = useMatchScore(match);
  // The tab panels own refreshes. This observer only displays the same versioned event data.
  const { events, lineups } = useCentreBook(String(match.id), null, false);
  const incidents = useMemo(
    () => buildIncidents(events, match.home.id, keyLineups(lineups), match.locale),
    [events, lineups, match.home.id, match.locale],
  );

  return (
    <>
      <h1 className="sr">{match.h1}</h1>
      <MatchScoreCard m={match} phase={phase} live={live} incidents={incidents} t={t} />
    </>
  );
}

export function MatchBoardPreview({
  fixture,
  fixtureId,
  locale,
}: {
  fixture: MatchHeaderPreview;
  fixtureId: number;
  locale: Locale;
}) {
  const t = useTranslations('matchCentre');
  const live = {
    code: fixture.statusCode,
    minute: fixture.minute,
    extra: fixture.extraMinute,
    awaitingUpdate: false,
    homePenalties: null,
    awayPenalties: null,
    h: fixture.homeScore,
    a: fixture.awayScore,
  };
  const phase = matchDisplayPhase(live.code, { home: live.h, away: live.a });
  const bcp = locale === 'ar' ? 'ar-MA' : locale === 'fr' ? 'fr-MA' : 'en-GB';
  const team = (source: MatchHeaderPreview['homeTeam']): McTeam => ({
    id: 0,
    name: getTeamDisplayName(source, locale),
    href: null,
    logo: source ? flagImageSrc(source) : null,
    code: source?.code,
  });
  const competition = fixture.competition?.name;
  const m = {
    id: fixtureId,
    locale,
    bcp,
    competition: {
      id: 0,
      name: competition?.[locale] ?? competition?.en ?? '',
      href: null,
      logo: null,
    },
    roundLabel: null,
    kickoffIso: fixture.kickoffAt,
    venue: null,
    home: team(fixture.homeTeam),
    away: team(fixture.awayTeam),
  };
  return (
    <div className="mc mc-page" aria-busy="true">
      <MatchScoreCard m={m} phase={phase} live={live} incidents={[]} t={t} preview />
    </div>
  );
}
