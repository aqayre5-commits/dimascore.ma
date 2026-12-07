import Link from 'next/link';
import type { ReactNode } from 'react';
import { Tv } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { MatchLink } from '@/components/shared/MatchLink';
import { ScorePair } from '@/components/shared/ScorePair';
import { TeamMark } from '@/components/shared/TeamMark';
import { editionYearLabel } from '@/lib/competitions/group-stage';
import type { CountryDirectoryFixture } from '@/lib/directory/country';
import { countryBroadcastFor } from '@/lib/directory/country-broadcasts';
import type { Locale } from '@/lib/i18n/config';
import { localizeRound } from '@/lib/i18n/feed-labels';
import { flagImageSrc } from '@/lib/logos/flag-src';
import { previewFromFixtureRow } from '@/lib/match-header-preview';
import { formatLiveMinute, presentMatchStatus, SCORED_STATUSES_ARRAY } from '@/lib/match-status';
import { matchHref } from '@/lib/seo/match-slug';
import { getTeamDisplayName } from '@/lib/utils/team-name';

export const countryMatchLocale = { en: 'en-GB', fr: 'fr-FR', ar: 'ar-MA' } satisfies Record<
  Locale,
  string
>;

const FULL_TIME = { en: 'FT', fr: 'TER', ar: 'نهاية' } satisfies Record<Locale, string>;
const SCORED = new Set<string>(SCORED_STATUSES_ARRAY);

export interface CountryBroadcastLabels {
  market: string;
  source: string;
  unconfirmed: string;
  tv: string;
  stream: string;
}

export function CountryMatchChevron() {
  return (
    <svg className="country-match-chevron" viewBox="0 0 20 20" aria-hidden="true">
      <path d="m7 4 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

export function CountryCompetitionLine({
  fixture,
  locale,
  squadLabel,
  compact = false,
}: {
  fixture: CountryDirectoryFixture;
  locale: Locale;
  squadLabel?: string;
  compact?: boolean;
}) {
  const round = fixture.round ? localizeRound(fixture.round, locale) : null;
  const edition = editionYearLabel(fixture.competitionId, fixture.seasonYear);

  return (
    <div className="country-comp-line">
      {fixture.competitionHref ? (
        <Link href={fixture.competitionHref} prefetch={false}>
          {fixture.competitionLabel}
        </Link>
      ) : (
        <strong>{fixture.competitionLabel}</strong>
      )}
      {!compact && (
        <>
          <bdi>
            {Number(edition).toLocaleString(countryMatchLocale[locale], { useGrouping: false })}
          </bdi>
          {round && <span>{round}</span>}
        </>
      )}
      {squadLabel && <bdi className="country-match-squad">{squadLabel}</bdi>}
    </div>
  );
}

export function CountryDirectoryMatchCard({
  fixture,
  locale,
  featuredDetails,
  broadcastLabels,
  showBroadcastAvailability = false,
}: {
  fixture: CountryDirectoryFixture;
  locale: Locale;
  featuredDetails?: ReactNode;
  broadcastLabels?: CountryBroadcastLabels;
  showBroadcastAvailability?: boolean;
}) {
  const t = useTranslations('matchDetail');
  const { homeScore, awayScore, homeScorePen, awayScorePen } = fixture;
  const score = { home: homeScore, away: awayScore };
  const statusCode = fixture.statusCode.toUpperCase();
  const display = presentMatchStatus(statusCode, score);
  const knownScore = homeScore != null && awayScore != null;
  const showShootout =
    knownScore && statusCode === 'PEN' && homeScorePen != null && awayScorePen != null;
  const kickoff =
    statusCode === 'NS' && display.kind === 'scheduled' && !fixture.awaitingUpdate
      ? fixture.localKickoff
      : null;
  let status = kickoff ?? t('tbd');
  if (fixture.awaitingUpdate || (!knownScore && SCORED.has(statusCode))) {
    status = t('awaitingUpdate');
  } else if (display.kind === 'live') {
    status =
      statusCode === 'HT' || statusCode === 'BT'
        ? t('halfTime')
        : statusCode === 'P'
          ? t('penalties')
          : (formatLiveMinute(fixture.minute, fixture.extraMinute, countryMatchLocale[locale]) ??
            t('live'));
  } else if (display.kind === 'status') {
    status = display.labelKey === 'fullTime' ? FULL_TIME[locale] : t(display.labelKey);
  }

  const teams = [
    { key: 'home', team: fixture.homeTeam, goals: homeScore, pens: homeScorePen },
    { key: 'away', team: fixture.awayTeam, goals: awayScore, pens: awayScorePen },
  ].map((side) => ({
    ...side,
    label: getTeamDisplayName(side.team, locale),
    mark:
      side.team?.countryCode === 'MA' && side.team.isNational
        ? '/flags/ma.svg'
        : flagImageSrc(side.team ?? {}),
  }));
  const accessibleStatus = display.kind === 'status' ? t(display.labelKey) : status;
  const accessibleScore = teams
    .map(({ label, goals, pens }) =>
      [label, knownScore ? goals : null, showShootout ? `(${pens})` : null]
        .filter((part) => part != null)
        .join(' '),
    )
    .join(' · ');

  const href = matchHref(locale, {
    id: fixture.id,
    homeSlug: fixture.homeTeam?.slug,
    awaySlug: fixture.awayTeam?.slug,
  });
  const preview = previewFromFixtureRow({
    ...fixture,
    competition: { name: fixture.competition.name, slug: fixture.competition.slug },
  });
  const ariaLabel = `${accessibleStatus} · ${accessibleScore}`;
  const live = display.kind === 'live' && !fixture.awaitingUpdate;
  const kickoffTime = kickoff ? (
    <time dateTime={fixture.kickoffAt.toISOString()}>
      <bdi>{kickoff}</bdi>
    </time>
  ) : null;

  if (featuredDetails != null) {
    const round = localizeRound(fixture.round, locale);
    const showScore = knownScore && (live || SCORED.has(statusCode));
    const renderTeam = ({ label, mark }: (typeof teams)[number]) => (
      <div className="teamblock">
        <TeamMark
          className="mark"
          size={108}
          src={mark}
          status={mark ? 'ok' : 'missing'}
          isNational={false}
          name={label}
        />
        <strong>
          <bdi>{label}</bdi>
        </strong>
      </div>
    );
    return (
      <article className="hero country-featured-match" data-home-layout>
        <div className="herotop">
          <div className="hero-competition">
            <span className="league-title">{fixture.competitionLabel}</span>
            {round && (
              <span className="hero-round">
                <span aria-hidden="true">·</span>
                <bdi>{round}</bdi>
              </span>
            )}
          </div>
        </div>
        <div className="herocore">
          {renderTeam(teams[0])}
          <div className="hero-score">
            <strong className="bigscore">
              {showScore ? (
                <ScorePair home={homeScore} away={awayScore} className="gap-[0.12em]" />
              ) : (
                (kickoffTime ?? <span aria-hidden="true">–</span>)
              )}
            </strong>
            {!kickoff && (
              <span className={`live-tag${live ? '' : ' neutral'}`}>
                <bdi>{status}</bdi>
              </span>
            )}
            {showShootout && (
              <span className="hero-shootout">
                {t('penalties')}{' '}
                <ScorePair home={homeScorePen} away={awayScorePen} className="hero-penalty-score" />
              </span>
            )}
          </div>
          {renderTeam(teams[1])}
        </div>
        <div className="herobottom">
          <div className="featured-notice-slot">{featuredDetails}</div>
        </div>
        <MatchLink
          href={href}
          matchId={String(fixture.id)}
          preview={preview}
          className="hero-link"
          ariaLabel={ariaLabel}
        >
          {null}
        </MatchLink>
      </article>
    );
  }

  const broadcast = countryBroadcastFor(fixture);
  const hasBroadcastSlot = Boolean(broadcast) || showBroadcastAvailability;
  const match = (
    <MatchLink
      href={href}
      matchId={String(fixture.id)}
      preview={preview}
      className="country-match-card"
      ariaLabel={ariaLabel}
    >
      <span className={`country-kick${live ? ' is-live' : ''}`}>
        {kickoffTime ?? <bdi>{status}</bdi>}
      </span>
      <span className="country-game-teams">
        {teams.map(({ key, label, goals, pens, mark }) => (
          <span className="country-game-team" key={key}>
            <TeamMark
              className="country-team-mark"
              size={21}
              src={mark}
              status={mark ? 'ok' : 'missing'}
              isNational={false}
              name={label}
            />
            <bdi className="country-match-team-name">{label}</bdi>
            {knownScore && (
              <bdi dir="ltr" className="country-score">
                {goals?.toLocaleString(countryMatchLocale[locale])}
                {showShootout && (
                  <small> ({pens?.toLocaleString(countryMatchLocale[locale])})</small>
                )}
              </bdi>
            )}
          </span>
        ))}
      </span>
      {!hasBroadcastSlot && <CountryMatchChevron />}
    </MatchLink>
  );
  if (!hasBroadcastSlot) return match;

  return (
    <article className="country-match-with-tv">
      {match}
      {broadcast ? (
        <a
          className="country-match-broadcast"
          href={broadcast.source}
          data-verified-broadcast={broadcast.verifiedOn}
          aria-label={[
            broadcast.channel,
            broadcastLabels?.[broadcast.platform],
            broadcastLabels?.market,
            broadcastLabels?.source,
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          <Tv aria-hidden="true" />
          <bdi>{broadcast.channel}</bdi>
        </a>
      ) : (
        <span className="country-match-broadcast country-match-broadcast-unconfirmed">
          {broadcastLabels?.unconfirmed}
        </span>
      )}
    </article>
  );
}
