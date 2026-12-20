'use client';

import { playerHref } from '@/lib/seo/person-paths';
import { teamHref } from '@/lib/team/hub-paths';
import { useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { TeamMark } from '@/components/shared/TeamMark';
import type { LogoStatus } from '@/lib/logos/status';
import { useFollows } from '@/hooks/useFollows';
import { formatLiveMinute } from '@/lib/match-status';
import { useLiveFixtures } from '@/hooks/useLiveFixtures';
import { getTeamDisplayName } from '@/lib/utils/team-name';
import { isLive, isScoredResult, presentMatchStatus } from '@/lib/match-status';
import { matchHref } from '@/lib/seo/match-slug';
import { MatchLink } from '@/components/shared/MatchLink';
import { ScorePair } from '@/components/shared/ScorePair';
import { FormPills } from '@/components/shared/FormPills';
import { IntentLink } from '@/components/shared/IntentLink';
import { previewFromFixtureRow } from '@/lib/match-header-preview';
import { LocalTime } from '@/components/shared/LocalTime';
import { FeaturedMatchNotice } from '@/components/home/FeaturedMatchNotice';
import { localizeRound, matchupLabel } from '@/lib/i18n/feed-labels';
import { SINGLE_YEAR_EDITION_IDS, editionYearLabel } from '@/lib/competitions/group-stage';
import {
  pickCompetitionOverview,
  PREMIER_LEAGUE_ID,
} from '@/lib/competitions/premier-league-featured';
import { RECENT_COMPETITION_EDITION_LIMIT } from '@/lib/competitions/league-season';
import { formatSeason } from '@/lib/utils/date';
import type { FixtureWithTeams, StandingRow } from '@/lib/db/queries';
import type {
  LeaguePlayerStatsSource,
  LeagueStatsClub,
  TopPlayerRow,
} from '@/lib/db/queries/league';
import type { PremierLeagueCleanSheets } from '@/lib/db/queries/premier-league-clean-sheets';
import type { Locale } from '@/lib/i18n/config';
import { translateStandingZoneLabel } from '@/lib/standings/zone-labels';
import {
  asDate,
  standingsForSplit,
  standingsRowsForGroup,
  PLAYER_RANKING_INITIAL_LIMIT,
  liveScoreLabel,
  uniqueGroups,
  type FixtureFilter,
  type TableSplit,
  type MatchweekOption,
} from '@/lib/competitions/template-model';

export function useCompetitionOverview(
  fixtures: FixtureWithTeams[],
  competitionId: number,
  seasonYear: number,
  isCurrent: boolean,
  { snapshotTime, featuredId, railIds, railKind }: CompetitionHomeCards,
) {
  const [browserTime, setBrowserTime] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setBrowserTime(Date.now());
    const start = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 60_000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(interval);
    };
  }, []);
  return useMemo(() => {
    if (browserTime != null) {
      return {
        ...pickCompetitionOverview(fixtures, competitionId, seasonYear, isCurrent, browserTime),
        now: browserTime,
      };
    }
    // Preserve the server's exact first frame before evaluating viewer time and live updates.
    const byId = new Map(fixtures.map((fixture) => [fixture.id, fixture]));
    return {
      hero: featuredId == null ? null : (byId.get(featuredId) ?? null),
      rail: railIds.flatMap((id) => {
        const fixture = byId.get(id);
        return fixture ? [fixture] : [];
      }),
      railKind,
      now: snapshotTime,
    };
  }, [
    browserTime,
    competitionId,
    featuredId,
    fixtures,
    isCurrent,
    railIds,
    railKind,
    seasonYear,
    snapshotTime,
  ]);
}

export function CompetitionFixtureFilters({
  value,
  onChange,
}: {
  value: FixtureFilter;
  onChange: (filter: FixtureFilter) => void;
}) {
  const t = useTranslations('leaguePage');
  return (
    <div className="pl-controls" role="group" aria-label={t('fixtures')}>
      {(['all', 'upcoming', 'results'] as const).map((filter) => (
        <button
          key={filter}
          type="button"
          aria-pressed={value === filter}
          onClick={() => onChange(filter)}
        >
          {t(filter)}
        </button>
      ))}
    </div>
  );
}

function Chevron() {
  return (
    <svg className="ic" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path
        d="M4 6l4 4 4-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M12 3.6l2.1 5.3 5.6.4-4.3 3.6 1.3 5.4L12 15.7 7.3 18.3l1.3-5.4-4.3-3.6 5.6-.4z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Crest({
  src,
  status,
  sizeVar,
  compact,
  priority,
  invert,
  name,
  shortName,
  code,
  primary,
  secondary,
  isNational,
  countryCode,
  variant = 'team',
}: {
  src: string | null | undefined;
  status?: LogoStatus | null;
  sizeVar?: string;
  compact?: boolean;
  priority?: boolean;
  invert?: boolean;
  name?: string | Record<string, string> | null;
  shortName?: string | Record<string, string> | null;
  code?: string | null;
  primary?: string | null;
  secondary?: string | null;
  isNational?: boolean | null;
  countryCode?: string | null;
  variant?: 'team' | 'competition';
}) {
  return (
    <TeamMark
      className={`mark${invert ? ' logo-invert' : ''}`}
      src={src}
      status={status}
      sizeVar={sizeVar}
      compact={compact}
      priority={priority}
      invert={invert}
      name={name}
      shortName={shortName}
      code={code}
      primary={primary}
      secondary={secondary}
      isNational={isNational}
      countryCode={countryCode}
      variant={variant}
    />
  );
}

function formatSigned(n: number): string {
  if (n === 0) return '0';
  return `${n > 0 ? '+' : '\u2212'}${Math.abs(n)}`;
}

export function PeriodSelect({
  value,
  onChange,
  labelledBy,
  ariaLabel,
  children,
  display,
}: {
  value: string;
  onChange: (value: string) => void;
  labelledBy?: string;
  ariaLabel?: string;
  display: string;
  children: ReactNode;
}) {
  return (
    <label className="ds-period">
      <bdi>{display}</bdi>
      <svg viewBox="0 0 12 12" aria-hidden="true">
        <path d="M2.5 4.5L6 8l3.5-3.5" />
      </svg>
      <select
        aria-labelledby={labelledBy}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
    </label>
  );
}

export function CompetitionIdentity({
  competitionId,
  name,
  heading,
  logoSrc,
  invertLogo,
  countryName,
  countryHref,
  countryFlag,
  seasonYear,
  availableSeasons,
  currentSeasonYear,
  basePath,
  seasonLinks,
}: {
  competitionId: number;
  name: string;
  heading?: string;
  logoSrc: string | null;
  invertLogo: boolean;
  countryName: string | null;
  countryHref?: string;
  countryFlag: string | null;
  seasonYear: number;
  availableSeasons: { year: number; isCurrent: boolean }[];
  currentSeasonYear?: number | null;
  locale: Locale;
  basePath: string;
  seasonLinks?: Readonly<Record<number, string>>;
}) {
  const editionLabel = (y: number) =>
    SINGLE_YEAR_EDITION_IDS.has(competitionId)
      ? editionYearLabel(competitionId, y)
      : formatSeason(y);
  const t = useTranslations('leaguePage');
  const router = useRouter();
  const { followedComps, toggleComp } = useFollows();
  const isFavourite = followedComps.has(competitionId);
  const flagSrc = competitionId === PREMIER_LEAGUE_ID ? '/flags/gb-eng.svg' : countryFlag;
  const countryLabel = (
    <>
      {flagSrc && (
        // eslint-disable-next-line @next/next/no-img-element -- small country SVG
        <img className="pl-country-flag" src={flagSrc} alt="" width={28} height={28} />
      )}
      <span>{countryName}</span>
    </>
  );
  const sorted = [...availableSeasons].sort((a, b) => b.year - a.year);
  const shown = (() => {
    const top = sorted.slice(0, 8);
    if (top.some((s) => s.year === seasonYear)) return top;
    const active = sorted.find((s) => s.year === seasonYear);
    return active ? [...top, active].sort((a, b) => b.year - a.year) : top;
  })();
  const currentYear = currentSeasonYear ?? shown.find((s) => s.isCurrent)?.year;

  function seasonHref(year: number) {
    return (
      seasonLinks?.[year] ??
      (currentYear != null && year === currentYear ? basePath : `${basePath}/${year}`)
    );
  }

  function seasonLink(s: { year: number }) {
    return (
      <Link
        key={s.year}
        href={seasonHref(s.year)}
        prefetch={false}
        aria-current={s.year === seasonYear ? 'page' : undefined}
        onClick={(e) => {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          if (window.location.hash) {
            e.preventDefault();
            router.push(`${seasonHref(s.year)}${window.location.hash}`);
          }
          const details = e.currentTarget.closest<HTMLDetailsElement>('.edition-menu');
          if (details) details.open = false;
        }}
      >
        <bdi>{editionLabel(s.year)}</bdi>
      </Link>
    );
  }

  return (
    <div className="pl-identity">
      <Crest src={logoSrc} invert={invertLogo} name={name} variant="competition" priority />
      <div>
        <h1>{heading ?? name}</h1>
        {countryName &&
          (countryHref ? (
            <Link className="byline pl-country-link" href={countryHref} prefetch={false}>
              {countryLabel}
            </Link>
          ) : (
            <p className="byline">{countryLabel}</p>
          ))}
      </div>
      {shown.length > 0 && (
        <details className="edition-menu">
          <summary aria-label={`${t('seasonLabel')} ${editionLabel(seasonYear)}`}>
            <bdi>{editionLabel(seasonYear)}</bdi>
            <Chevron />
          </summary>
          <div className="edition-options">
            <strong>{t('seasonLabel')}</strong>
            {shown.slice(0, RECENT_COMPETITION_EDITION_LIMIT).map(seasonLink)}
            {shown.length > RECENT_COMPETITION_EDITION_LIMIT && (
              <details className="edition-archive">
                <summary>
                  {t('olderSeasons')}
                  <Chevron />
                </summary>
                {shown.slice(RECENT_COMPETITION_EDITION_LIMIT).map(seasonLink)}
              </details>
            )}
          </div>
        </details>
      )}
      <button
        type="button"
        className="pl-pin"
        aria-pressed={isFavourite}
        aria-label={t(isFavourite ? 'removeCompetitionFavourite' : 'addCompetitionFavourite', {
          name,
        })}
        onClick={() => toggleComp(competitionId)}
      >
        <StarIcon />
      </button>
    </div>
  );
}

type UpcomingFixture = FixtureWithTeams & { competitionId?: number | null };

const upcomingCompetitionKeys: Record<number, string | undefined> = {
  2: 'championsLeague',
  6: 'afcon',
  20: 'cafConfederationCup',
  36: 'afconQualifications',
  233: 'egyptPremierLeague',
  525: 'womensChampionsLeague',
  538: 'afconU20',
  973: 'afconU17',
  1015: 'afconU23',
};

export function UpcomingCard({
  fixture,
  competitionId = fixture.competitionId,
  locale,
  kind,
  homeLayout = false,
  now,
}: {
  fixture: UpcomingFixture;
  competitionId?: number | null;
  locale: Locale;
  /** Ignored: the day line is always the viewer's local date (SSR: Africa/Casablanca). */
  dayLabel?: string;
  kind?: string;
  homeLayout?: boolean;
  now?: number;
}) {
  const t = useTranslations('matchDetail');
  const shortKey = competitionId == null ? undefined : upcomingCompetitionKeys[competitionId];
  const competitionLabel =
    kind && homeLayout && shortKey ? t(`upcomingCompetition.${shortKey}`) : kind;
  const kickoff = asDate(fixture.kickoffAt);
  const presented = presentMatchStatus(fixture.statusCode, {
    home: fixture.homeScore,
    away: fixture.awayScore,
  });
  const awaiting =
    fixture.awaitingUpdate ||
    (homeLayout && now != null && fixture.statusCode === 'NS' && kickoff.getTime() <= now);
  const ongoing = isLive(fixture.statusCode);
  const showScore =
    fixture.homeScore != null &&
    fixture.awayScore != null &&
    (awaiting || ongoing || isScoredResult(presented));
  const showShootout = fixture.statusCode === 'PEN' || fixture.statusCode === 'P';
  const day = (
    <LocalTime
      date={kickoff}
      locale={locale}
      format="date"
      todayLabel={todayWord(locale)}
      tomorrowLabel={tomorrowWord(locale)}
    />
  );
  const href = matchHref(locale, {
    id: fixture.id,
    homeSlug: fixture.homeTeam?.slug,
    awaySlug: fixture.awayTeam?.slug,
  });
  const preview = previewFromFixtureRow({
    homeTeam: fixture.homeTeam,
    awayTeam: fixture.awayTeam,
    homeScore: fixture.homeScore,
    awayScore: fixture.awayScore,
    statusCode: fixture.statusCode,
    kickoffAt: kickoff,
  });
  return (
    <MatchLink
      matchId={String(fixture.id)}
      href={href}
      preview={preview}
      className={homeLayout ? 'sooncard sooncard-home' : 'sooncard'}
    >
      {homeLayout ? (
        <div className="upcoming-context">
          {competitionLabel && (
            <bdi className="cardkind" title={kind}>
              {competitionLabel}
            </bdi>
          )}
          <div className="cardtop">{day}</div>
        </div>
      ) : (
        <>
          <div className="cardtop">{day}</div>
          {kind && <div className="cardkind">{kind}</div>}
        </>
      )}
      <div className="upcoming-match">
        <div className="pair">
          <div className="teamline">
            <Crest
              compact
              src={fixture.homeTeam?.logoUrl}
              status={fixture.homeTeam?.logoStatus}
              isNational={fixture.homeTeam?.isNational}
              countryCode={fixture.homeTeam?.countryCode}
              name={fixture.homeTeam?.name}
              shortName={fixture.homeTeam?.shortName}
              code={fixture.homeTeam?.code}
              primary={fixture.homeTeam?.primaryColor}
              secondary={fixture.homeTeam?.secondaryColor}
            />
            <span className="flex min-w-0 items-baseline gap-2">
              <bdi className="flex-1">{teamName(fixture.homeTeam, locale)}</bdi>
              {showScore && (
                <FixtureTeamPoints
                  score={fixture.homeScore}
                  penalties={showShootout ? fixture.homeScorePen : null}
                />
              )}
            </span>
          </div>
          <div className="teamline">
            <Crest
              compact
              src={fixture.awayTeam?.logoUrl}
              status={fixture.awayTeam?.logoStatus}
              isNational={fixture.awayTeam?.isNational}
              countryCode={fixture.awayTeam?.countryCode}
              name={fixture.awayTeam?.name}
              shortName={fixture.awayTeam?.shortName}
              code={fixture.awayTeam?.code}
              primary={fixture.awayTeam?.primaryColor}
              secondary={fixture.awayTeam?.secondaryColor}
            />
            <span className="flex min-w-0 items-baseline gap-2">
              <bdi className="flex-1">{teamName(fixture.awayTeam, locale)}</bdi>
              {showScore && (
                <FixtureTeamPoints
                  score={fixture.awayScore}
                  penalties={showShootout ? fixture.awayScorePen : null}
                />
              )}
            </span>
          </div>
        </div>
        <div className="when">
          {awaiting ? (
            <span title={t('awaitingUpdate')}>{t('awaitingUpdateCompact')}</span>
          ) : ongoing ? (
            liveClock(fixture, locale)
          ) : presented.kind === 'status' && (showScore || homeLayout) ? (
            t(presented.labelKey)
          ) : (
            <LocalTime date={kickoff} locale={locale} format="time" />
          )}
        </div>
      </div>
    </MatchLink>
  );
}

function todayWord(locale: Locale): string {
  return locale === 'fr' ? "Aujourd'hui" : locale === 'ar' ? 'اليوم' : 'Today';
}

function tomorrowWord(locale: Locale): string {
  return locale === 'fr' ? 'Demain' : locale === 'ar' ? 'غدًا' : 'Tomorrow';
}

function teamName(team: FixtureWithTeams['homeTeam'], locale: Locale): string {
  return team ? getTeamDisplayName(team, locale) : '—';
}

function liveClock(fixture: FixtureWithTeams, locale: Locale): string {
  if (fixture.statusCode === 'HT') {
    return locale === 'fr' ? 'MT' : locale === 'ar' ? 'استراحة' : 'HT';
  }
  return formatLiveMinute(fixture.minute, fixture.extraMinute, locale) ?? 'LIVE';
}

export interface HomeFeaturedLabels {
  matchCentre: string;
  today: string;
  tomorrow: string;
  liveTag: string;
  halfTime: string;
  fullTime: string;
}

export interface CompetitionHomeCards extends HomeFeaturedLabels {
  comingUp: string;
  snapshotTime: number;
  featuredId: number | null;
  railIds: number[];
  railKind: 'upcoming' | 'results';
}

function ArrowIcon() {
  return (
    <svg className="ic forward" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path
        d="M3 8h9.5M8.5 4l4 4-4 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function featuredRound(fixtureRound: FixtureWithTeams['round'], locale: Locale) {
  const round = localizeRound(fixtureRound, locale);
  const matchweek = /^(?:Regular Season\s*-\s*|Matchweek\s+)(\d+)$/i.exec(
    fixtureRound?.trim() ?? '',
  );
  if (!matchweek) return round;
  const week = matchweek[1];
  if (locale === 'ar') return <abbr title={round}>الجولة {week}</abbr>;
  return (
    <abbr title={locale === 'fr' ? `Journée ${week}` : `Matchweek ${week}`}>
      {locale === 'fr' ? 'J' : 'MW'}
      {week}
    </abbr>
  );
}

export function HomeFeaturedMatch({
  fixture,
  competitionName,
  locale,
  labels,
  now,
  homeLayout = false,
  roundLabel,
  showEventTeam = false,
  bottomContent,
}: {
  fixture: FixtureWithTeams;
  competitionName?: string;
  locale: Locale;
  labels: HomeFeaturedLabels;
  now?: number;
  homeLayout?: boolean;
  roundLabel?: ReactNode;
  showEventTeam?: boolean;
  bottomContent?: ReactNode;
}) {
  const tStatus = useTranslations('matchDetail');
  const tBoard = useTranslations('matchCentre.board');
  const noticeId = useId();
  const presented = presentMatchStatus(fixture.statusCode, {
    home: fixture.homeScore,
    away: fixture.awayScore,
  });
  const live = presented.kind === 'live';
  const { homeScore, awayScore, homeScorePen, awayScorePen } = fixture;
  const hasScore = homeScore != null && awayScore != null;
  const kickoff = asDate(fixture.kickoffAt);
  const awaiting =
    (fixture.awaitingUpdate && (!homeLayout || live || fixture.statusCode === 'NS')) ||
    (now != null &&
      ((fixture.statusCode === 'NS' && kickoff.getTime() <= now) ||
        (!hasScore && ['FT', 'AET', 'PEN'].includes(fixture.statusCode))));
  const showScore =
    hasScore &&
    (!homeLayout ||
      live ||
      (presented.kind === 'status' &&
        !['PST', 'CANC', 'TBD'].includes(fixture.statusCode.toUpperCase())));
  const shootout =
    homeLayout &&
    showScore &&
    !awaiting &&
    (fixture.statusCode === 'P' || fixture.statusCode === 'PEN') &&
    homeScorePen != null &&
    awayScorePen != null;
  const href = matchHref(locale, {
    id: fixture.id,
    homeSlug: fixture.homeTeam?.slug,
    awaySlug: fixture.awayTeam?.slug,
  });
  const preview = previewFromFixtureRow({
    homeTeam: fixture.homeTeam,
    awayTeam: fixture.awayTeam,
    homeScore: fixture.homeScore,
    awayScore: fixture.awayScore,
    statusCode: fixture.statusCode,
    minute: fixture.minute,
    extraMinute: fixture.extraMinute,
    kickoffAt: kickoff,
  });
  const phase = homeLayout && fixture.statusCode === 'ET' ? tStatus('extraTime') : labels.liveTag;
  let tag: ReactNode;
  if (awaiting) {
    tag = tStatus('awaitingUpdate');
  } else if (live) {
    if (fixture.statusCode === 'HT') {
      tag = labels.halfTime;
    } else if (homeLayout && fixture.statusCode === 'BT') {
      tag = tBoard('breakTime');
    } else if (homeLayout && fixture.statusCode === 'P') {
      tag = tStatus('penalties');
    } else {
      const minute = formatLiveMinute(
        fixture.minute,
        fixture.extraMinute,
        homeLayout && locale === 'ar' ? 'ar-MA' : locale,
      );
      tag = minute ? (
        <>
          {phase} <bdi dir="ltr">{minute}</bdi>
        </>
      ) : (
        phase
      );
    }
  } else if (presented.kind === 'status') {
    if (presented.labelKey === 'fullTime' || (shootout && fixture.statusCode === 'PEN')) {
      tag = labels.fullTime;
    } else if (homeLayout && presented.labelKey === 'extraTime') {
      const afterExtraTime = tBoard('afterExtraTime');
      tag = locale === 'en' ? <abbr title={afterExtraTime}>AET</abbr> : afterExtraTime;
    } else {
      tag = tStatus(presented.labelKey);
    }
  } else {
    tag = (
      <LocalTime
        date={kickoff}
        locale={locale}
        format="date"
        todayLabel={labels.today}
        tomorrowLabel={labels.tomorrow}
      />
    );
  }
  const status = <span className={`live-tag${live && !awaiting ? '' : ' neutral'}`}>{tag}</span>;
  const score = (
    <strong className="bigscore">
      {showScore ? (
        <ScorePair home={homeScore} away={awayScore} className="[gap:inherit]" />
      ) : !awaiting && presented.kind === 'scheduled' ? (
        <LocalTime date={kickoff} locale={locale} format="time" />
      ) : (
        <span aria-hidden="true">–</span>
      )}
    </strong>
  );
  const names = matchupLabel(
    teamName(fixture.homeTeam, locale),
    teamName(fixture.awayTeam, locale),
    locale,
  );
  const round =
    roundLabel ??
    (homeLayout ? featuredRound(fixture.round, locale) : localizeRound(fixture.round, locale));
  const matchLink = (
    <MatchLink
      matchId={String(fixture.id)}
      href={href}
      preview={preview}
      className={homeLayout ? 'hero-link' : 'link'}
      ariaLabel={`${labels.matchCentre} · ${names}`}
      ariaDescribedBy={homeLayout ? `${noticeId}-score ${noticeId}` : undefined}
    >
      {!homeLayout && (
        <>
          {labels.matchCentre} <ArrowIcon />
        </>
      )}
    </MatchLink>
  );
  const notice =
    bottomContent !== undefined ? (
      bottomContent
    ) : (
      <FeaturedMatchNotice
        key={fixture.id}
        fixture={fixture}
        locale={locale}
        enabled={!homeLayout || !awaiting}
        homeLayout={homeLayout}
        showTeam={showEventTeam || homeLayout}
      />
    );
  const team = (side: 'home' | 'away') => {
    const t = side === 'home' ? fixture.homeTeam : fixture.awayTeam;
    return (
      <div className="teamblock">
        <TeamMark
          className="mark"
          teamId={homeLayout ? t?.id : undefined}
          imageSizes={
            homeLayout
              ? '(max-width: 767px) clamp(56px, 15vw, 60px), clamp(64px, 7.5vw, 108px)'
              : undefined
          }
          src={t?.logoUrl}
          status={t?.logoStatus}
          isNational={t?.isNational}
          countryCode={t?.countryCode}
          name={t?.name}
          shortName={t?.shortName}
          code={t?.code}
          primary={t?.primaryColor}
          secondary={t?.secondaryColor}
        />
        <strong>
          <bdi>{teamName(t, locale)}</bdi>
        </strong>
      </div>
    );
  };
  return (
    <article
      className="hero"
      data-fixture-id={fixture.id}
      data-home-layout={homeLayout || undefined}
    >
      <div className="herotop">
        <div className="hero-competition">
          <span className="league-title">{competitionName}</span>
          {round && (
            <span className="hero-round">
              {competitionName && <span aria-hidden="true">·</span>}
              <bdi>{round}</bdi>
            </span>
          )}
        </div>
        {!homeLayout && status}
      </div>
      <div className="herocore">
        {team('home')}
        {homeLayout ? (
          <div id={`${noticeId}-score`} className="hero-score">
            {score}
            {status}
            {shootout && (
              <span className="hero-shootout">
                {tStatus('penalties')}{' '}
                <ScorePair home={homeScorePen} away={awayScorePen} className="hero-penalty-score" />
              </span>
            )}
          </div>
        ) : (
          score
        )}
        {team('away')}
      </div>
      <div className="herobottom">
        {homeLayout ? (
          <div id={noticeId} className="featured-notice-slot">
            {notice}
          </div>
        ) : (
          notice
        )}
        {!homeLayout && matchLink}
      </div>
      {homeLayout && matchLink}
    </article>
  );
}

function FixtureTeamPoints({
  score,
  penalties,
  className,
}: {
  score: number | null;
  penalties: number | null;
  className?: string;
}) {
  return (
    <span className={className}>
      <span className="inline-flex shrink-0 items-baseline gap-1 whitespace-nowrap tabular-nums">
        <bdi dir="ltr">{score}</bdi>
        {penalties != null && (
          <>
            {' '}
            <bdi className="text-xs" dir="ltr">
              ({penalties})
            </bdi>
          </>
        )}
      </span>
    </span>
  );
}

export function CompetitionMatchRow({
  fixture,
  locale,
  minute,
  extra,
  showFavourite = true,
}: {
  fixture: FixtureWithTeams;
  locale: Locale;
  /** Live match minute; when given, a running match shows "70′" instead of LIVE (Home). */
  minute?: number | null;
  extra?: ReactNode;
  showFavourite?: boolean;
}) {
  const t = useTranslations('matchDetail');
  const tL = useTranslations('leaguePage');
  const { followedMatches, toggleMatch } = useFollows();
  const href = matchHref(locale, {
    id: fixture.id,
    homeSlug: fixture.homeTeam?.slug,
    awaySlug: fixture.awayTeam?.slug,
  });
  const preview = previewFromFixtureRow({
    homeTeam: fixture.homeTeam,
    awayTeam: fixture.awayTeam,
    homeScore: fixture.homeScore,
    awayScore: fixture.awayScore,
    statusCode: fixture.statusCode,
    minute,
    extraMinute: fixture.extraMinute,
    kickoffAt: asDate(fixture.kickoffAt),
  });
  const presented = presentMatchStatus(fixture.statusCode, {
    home: fixture.homeScore,
    away: fixture.awayScore,
  });
  const live = presented.kind === 'live' && !fixture.awaitingUpdate;
  const scoredFinish = isScoredResult(presented);
  const hasScore = fixture.homeScore != null && fixture.awayScore != null;
  const hasShootout =
    fixture.statusCode === 'PEN' && fixture.homeScorePen != null && fixture.awayScorePen != null;
  const homeWon = scoredFinish && (fixture.homeScore ?? 0) > (fixture.awayScore ?? 0);
  const awayWon = scoredFinish && (fixture.awayScore ?? 0) > (fixture.homeScore ?? 0);
  const saved = followedMatches.has(fixture.id);
  const names = matchupLabel(
    teamName(fixture.homeTeam, locale),
    teamName(fixture.awayTeam, locale),
    locale,
  );

  let clock: ReactNode;
  if (fixture.awaitingUpdate) {
    clock = <span title={t('awaitingUpdate')}>{t('awaitingUpdateCompact')}</span>;
  } else if (presented.kind === 'live') {
    clock =
      fixture.statusCode === 'HT'
        ? t('halfTime')
        : (formatLiveMinute(minute ?? fixture.minute, fixture.extraMinute, locale) ?? t('live'));
  } else if (presented.kind === 'status') {
    clock = t(presented.labelKey);
  } else {
    clock = <LocalTime date={asDate(fixture.kickoffAt)} locale={locale} format="time" />;
  }

  return (
    <div className={extra ? 'matchrow matchrow--with-extra' : 'matchrow'}>
      <MatchLink
        matchId={String(fixture.id)}
        href={href}
        preview={preview}
        className={
          fixture.awaitingUpdate || presented.kind === 'status'
            ? 'matchtap has-status-label'
            : 'matchtap'
        }
        ariaLabel={names}
      >
        <div className={`clock${live ? ' is-live' : ''}`}>{clock}</div>
        <div className="duo">
          <div className={`teamline${awayWon ? ' is-loser' : ''}`}>
            <Crest
              compact
              src={fixture.homeTeam?.logoUrl}
              status={fixture.homeTeam?.logoStatus}
              isNational={fixture.homeTeam?.isNational}
              countryCode={fixture.homeTeam?.countryCode}
              name={fixture.homeTeam?.name}
              shortName={fixture.homeTeam?.shortName}
              code={fixture.homeTeam?.code}
              primary={fixture.homeTeam?.primaryColor}
              secondary={fixture.homeTeam?.secondaryColor}
            />
            <span className="teamname">
              <bdi>{teamName(fixture.homeTeam, locale)}</bdi>
            </span>
            {hasScore ? (
              <FixtureTeamPoints
                className="points"
                score={fixture.homeScore}
                penalties={hasShootout ? fixture.homeScorePen : null}
              />
            ) : (
              <span className="points" />
            )}
          </div>
          <div className={`teamline${homeWon ? ' is-loser' : ''}`}>
            <Crest
              compact
              src={fixture.awayTeam?.logoUrl}
              status={fixture.awayTeam?.logoStatus}
              isNational={fixture.awayTeam?.isNational}
              countryCode={fixture.awayTeam?.countryCode}
              name={fixture.awayTeam?.name}
              shortName={fixture.awayTeam?.shortName}
              code={fixture.awayTeam?.code}
              primary={fixture.awayTeam?.primaryColor}
              secondary={fixture.awayTeam?.secondaryColor}
            />
            <span className="teamname">
              <bdi>{teamName(fixture.awayTeam, locale)}</bdi>
            </span>
            {hasScore ? (
              <FixtureTeamPoints
                className="points"
                score={fixture.awayScore}
                penalties={hasShootout ? fixture.awayScorePen : null}
              />
            ) : (
              <span className="points" />
            )}
          </div>
        </div>
      </MatchLink>
      {extra}
      {showFavourite ? (
        <div className="savebox">
          <button
            type="button"
            className="save"
            aria-pressed={saved}
            aria-label={
              saved ? tL('unstarFixture', { match: names }) : tL('starFixture', { match: names })
            }
            onClick={() => toggleMatch(fixture.id)}
          >
            <StarIcon />
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function UpcomingRail({
  fixtures,
  locale,
  heading,
  kinds,
  competitionName,
  competitionId,
  homeLayout = false,
  now,
}: {
  fixtures: UpcomingFixture[];
  locale: Locale;
  heading: string;
  /** Competition line per fixture id: only the cards from another competition have one. */
  kinds?: Record<number, string>;
  competitionName?: string;
  competitionId?: number;
  homeLayout?: boolean;
  now?: number;
}) {
  if (fixtures.length === 0) return null;
  return (
    <section className="pl-coming" aria-label={homeLayout ? heading : undefined}>
      {!homeLayout && <h2>{heading}</h2>}
      <div className="upgrid">
        {fixtures.map((f) => (
          <UpcomingCard
            key={f.id}
            fixture={f}
            locale={locale}
            kind={kinds?.[f.id] ?? competitionName}
            competitionId={f.competitionId ?? competitionId}
            homeLayout={homeLayout}
            now={now}
          />
        ))}
      </div>
    </section>
  );
}

export function StandingsTable({
  standings,
  fixtures,
  locale,
  split,
  caption,
  plain = false,
  detailed = false,
  showProvisionalNote = true,
  rowLimit,
}: {
  standings: StandingRow[];
  fixtures: FixtureWithTeams[];
  locale: Locale;
  split: TableSplit;
  caption?: string;
  /** Omit qualification-zone marks, legend and explanatory caption on Home. */
  plain?: boolean;
  detailed?: boolean;
  showProvisionalNote?: boolean;
  rowLimit?: number;
}) {
  const t = useTranslations('leaguePage');
  const showForm = detailed && split === 'overall';
  const formLabels = { W: t('formWin'), D: t('formDraw'), L: t('formLoss') };
  const groups = uniqueGroups(standings);
  const [group, setGroup] = useState(groups[0] ?? '');
  const source = useMemo(() => standingsRowsForGroup(standings, group), [standings, group]);
  const { rows, liveTeamIds } = useMemo(
    () => standingsForSplit(source, fixtures, split),
    [source, fixtures, split],
  );

  const legend = useMemo(() => {
    const seen = new Set<string>();
    const items: { color: string; label: string }[] = [];
    for (const row of rows) {
      if (!row.description || seen.has(row.description)) continue;
      const color = (row.rankEnd ?? row.rank) === row.rank ? zoneColor(row.description) : null;
      if (!color) continue;
      seen.add(row.description);
      items.push({
        color,
        label: translateStandingZoneLabel(row.description, locale) ?? row.description,
      });
    }
    return items;
  }, [rows, locale]);

  return (
    <>
      {groups.length > 1 && (
        <div className="ds-period-row">
          <PeriodSelect value={group} onChange={setGroup} display={group}>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </PeriodSelect>
        </div>
      )}
      <table
        className="stand-table"
        data-detailed={detailed || undefined}
        aria-label={caption || undefined}
      >
        {!plain && showProvisionalNote && rows.some((row) => row.provisional) && (
          <caption>{t('provisionalStandings')}</caption>
        )}
        <colgroup>
          <col className="stand-pos" />
          <col className="stand-team" />
          <col className="stand-num" />
          {detailed && (
            <>
              <col className="stand-num" />
              <col className="stand-num" />
              <col className="stand-num" />
            </>
          )}
          <col className="stand-num" />
          {detailed && <col className="stand-goals" />}
          {showForm && <col className="stand-form" />}
          <col className="stand-num" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="stand-pos">
              <abbr title={t('colRankFull')}>#</abbr>
            </th>
            <th scope="col">{t('team')}</th>
            <th scope="col" className="stand-num">
              <abbr title={t('colPlayedFull')}>{t('colPlayed')}</abbr>
            </th>
            {detailed && (
              <>
                <th scope="col" className="stand-num">
                  <abbr title={t('colWonFull')}>{t('colWon')}</abbr>
                </th>
                <th scope="col" className="stand-num">
                  <abbr title={t('colDrawnFull')}>{t('colDrawn')}</abbr>
                </th>
                <th scope="col" className="stand-num">
                  <abbr title={t('colLostFull')}>{t('colLost')}</abbr>
                </th>
              </>
            )}
            <th scope="col" className="stand-num">
              <abbr title={t('colGoalDiffFull')}>{t('colGoalDiff')}</abbr>
            </th>
            {detailed && (
              <th scope="col" className="stand-num">
                <abbr title={t('colGoalsFull')}>{t('colGoals')}</abbr>
              </th>
            )}
            {showForm && (
              <th scope="col" className="stand-num">
                {t('colForm')}
              </th>
            )}
            <th scope="col" className="stand-num">
              <abbr title={t('colPointsFull')}>{t('colPoints')}</abbr>
            </th>
          </tr>
        </thead>
        <tbody>
          {(rowLimit == null ? rows : rows.slice(0, rowLimit)).map((row, index) => {
            const live =
              row.teamId != null && liveTeamIds.has(row.teamId)
                ? liveScoreLabel(row.teamId, fixtures)
                : null;
            const href = row.team?.slug ? teamHref(locale, row.team) : undefined;
            const color = plain
              ? null
              : (row.rankEnd ?? row.rank) === row.rank
                ? zoneColor(row.description)
                : null;
            const team = (
              <>
                <Crest
                  compact
                  src={row.team?.logoUrl}
                  status={row.team?.logoStatus}
                  isNational={row.team?.isNational}
                  countryCode={row.team?.countryCode}
                  name={row.team?.name}
                  shortName={row.team?.shortName}
                  code={row.team?.code}
                  primary={row.team?.primaryColor}
                  secondary={row.team?.secondaryColor}
                />
                <bdi>{row.team ? getTeamDisplayName(row.team, locale) : '—'}</bdi>
                {live ? <span className="standing-live">{live}</span> : null}
              </>
            );
            return (
              <tr key={`${row.groupLabel}-${row.teamId}`}>
                <td className="stand-pos">
                  <span className="standing-pos">
                    <i className="zone" style={color ? { background: color } : undefined} />
                    <span className="pos-n">{index + 1}</span>
                  </span>
                </td>
                <td>
                  {href ? (
                    <IntentLink className="standing-team" href={href}>
                      {team}
                    </IntentLink>
                  ) : (
                    <span className="standing-team">{team}</span>
                  )}
                </td>
                <td className="stand-num">{row.played}</td>
                {detailed && (
                  <>
                    <td className="stand-num">{row.won ?? 0}</td>
                    <td className="stand-num">{row.drawn ?? 0}</td>
                    <td className="stand-num">{row.lost ?? 0}</td>
                  </>
                )}
                <td className="stand-num">{formatSigned(row.goalDiff ?? 0)}</td>
                {detailed && (
                  <td className="stand-num">
                    {row.goalsFor ?? 0}:{row.goalsAgainst ?? 0}
                  </td>
                )}
                {showForm && (
                  <td className="stand-num">
                    <FormPills form={row.form} formLabels={formLabels} />
                  </td>
                )}
                <td className="stand-num">{row.points}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!plain && legend.length > 0 && (
        <div className="pl-legend">
          {legend.map((item) => (
            <span key={item.label}>
              <i style={{ background: item.color }} />
              {item.label}
            </span>
          ))}
        </div>
      )}
    </>
  );
}

function zoneColor(description: string | null): string | null {
  if (!description) return null;
  const d = description.toLowerCase();
  if (d.includes('champions league') || d.includes('promotion')) return '#0b7a4b';
  if (d.includes('europa')) return '#b86200';
  if (d.includes('conference') || d.includes('confederation')) return '#3a56d4';
  if (d.includes('relegation')) return '#cf2a3c';
  return null;
}

interface RankingPlayer {
  id: number;
  slug: string;
  name: string;
  team: string;
  teamLogo: string | null;
  club?: LeagueStatsClub;
  value: number;
}

export function PlayerRanking({
  title,
  valueLabel,
  tableLabel,
  players,
  locale,
  cutoff,
  hideTitle,
  emptyMessage,
  renderCollapsedRows = false,
  linkClubs = false,
}: {
  title: string;
  valueLabel?: string;
  tableLabel?: string;
  players: RankingPlayer[];
  locale: Locale;
  cutoff?: string | null;
  hideTitle?: boolean;
  emptyMessage?: string;
  renderCollapsedRows?: boolean;
  linkClubs?: boolean;
}) {
  const t = useTranslations('leaguePage');
  const [open, setOpen] = useState(false);
  const metric = valueLabel ?? title;
  if (players.length === 0) {
    if (!emptyMessage) return null;
    return (
      <section className="player-ranking">
        {!hideTitle ? (
          <div className="pl-head">
            <h2>{title}</h2>
          </div>
        ) : null}
        <p className="pl-empty pl-stats-empty">{emptyMessage}</p>
      </section>
    );
  }
  const canToggle = players.length > PLAYER_RANKING_INITIAL_LIMIT;
  const tablePlayers =
    canToggle && !open && !renderCollapsedRows
      ? players.slice(0, PLAYER_RANKING_INITIAL_LIMIT)
      : players;
  return (
    <section className="player-ranking">
      {!hideTitle ? (
        <div className="pl-head">
          <h2>{title}</h2>
        </div>
      ) : null}
      {cutoff ? <p className="pl-stats-date">{cutoff}</p> : null}
      <table className="pl-ranking" aria-label={tableLabel ?? metric}>
        <colgroup>
          <col className="stand-pos" />
          <col className="stand-team" />
          <col className="stand-num" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="stand-pos">
              <abbr title={t('colRankFull')}>#</abbr>
            </th>
            <th scope="col">{t('colPlayer')}</th>
            <th scope="col" className="stand-num">
              {metric}
            </th>
          </tr>
        </thead>
        <tbody>
          {tablePlayers.map((p, i) => {
            const playerPath = playerHref(locale, p.slug);
            const clubPath = linkClubs && p.club && p.team ? teamHref(locale, p.club) : null;
            const crest = <Crest compact src={p.teamLogo} name={p.team} />;
            return (
              <tr
                key={`${p.id}-${p.team}-${i}`}
                hidden={!open && i >= PLAYER_RANKING_INITIAL_LIMIT}
              >
                <td className="stand-pos">{i + 1}</td>
                <td>
                  {clubPath ? (
                    <span className="player-cell">
                      <IntentLink
                        className="player-club-link"
                        href={clubPath}
                        aria-label={p.team}
                        title={p.team}
                      >
                        {crest}
                      </IntentLink>
                      <IntentLink className="player-name-link" href={playerPath}>
                        <bdi>{p.name}</bdi>
                      </IntentLink>
                    </span>
                  ) : (
                    <IntentLink className="player-cell" href={playerPath}>
                      {crest}
                      <bdi>{p.name}</bdi>
                      {p.team && <span className="sr-only">{` · ${p.team}`}</span>}
                    </IntentLink>
                  )}
                </td>
                <td className="stand-num">{p.value}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {canToggle && (
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? t('showFewer') : t('viewMore')}
          <Chevron />
        </button>
      )}
    </section>
  );
}

type StatsSub = 'scorers' | 'assists' | 'cleanSheets';

export function StatsBoard({
  scorers,
  assists,
  cleanSheets,
  locale,
  playerCount,
  throughLabel,
  showMetricHeading = false,
  leaderSources,
  renderCollapsedScorerRows = false,
  linkClubs,
  initialMetric = 'scorers',
}: {
  scorers: RankingPlayer[];
  assists: RankingPlayer[];
  cleanSheets?: PremierLeagueCleanSheets;
  locale: Locale;
  playerCount: number;
  throughLabel: string | null;
  showMetricHeading?: boolean;
  leaderSources?: Record<'goals' | 'assists', LeaguePlayerStatsSource | null>;
  renderCollapsedScorerRows?: boolean;
  linkClubs?: boolean;
  initialMetric?: StatsSub;
}) {
  const t = useTranslations('leaguePage');
  const [tab, setTab] = useState<StatsSub>(initialMetric);
  const tabs = {
    scorers: { label: t('topScorers'), valueLabel: t('goals'), players: scorers },
    assists: { label: t('assists'), valueLabel: t('assists'), players: assists },
    cleanSheets: {
      label: t('cleanSheets'),
      valueLabel: t('cleanSheets'),
      players: cleanSheets?.leaders ?? [],
    },
  };
  const { label, valueLabel, players } = tabs[tab];
  const metricPlayerCount =
    showMetricHeading || renderCollapsedScorerRows
      ? new Set(players.map((player) => player.id)).size
      : playerCount;
  const isCleanSheets = tab === 'cleanSheets';
  const source =
    leaderSources && !isCleanSheets ? leaderSources[tab === 'scorers' ? 'goals' : 'assists'] : null;
  const sourceLabel = source
    ? t(source === 'seasonStats' ? 'leaderSourceSeasonStats' : 'leaderSourceRecordedEvents')
    : null;
  // The last finished fixture is not a coverage date for either leaders feed.
  const through = leaderSources && !isCleanSheets ? null : throughLabel;
  const emptyMessage = isCleanSheets
    ? cleanSheets?.complete
      ? t('noCleanSheetsRecorded')
      : t('emptyCleanSheets')
    : t('noStatsData');

  return (
    <div className="pl-stats-board" data-stat={tab}>
      <div className="pl-stats-subs" role="tablist" aria-label={t('stats')}>
        {(['scorers', 'assists', 'cleanSheets'] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            className="pl-stats-sub"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
          >
            {tabs[key].label}
          </button>
        ))}
      </div>
      {isCleanSheets && cleanSheets
        ? !cleanSheets.complete &&
          players.length > 0 && <div className="pl-stats-meta">{t('cleanSheetsPartial')}</div>
        : (metricPlayerCount > 0 || through || sourceLabel) && (
            <div className="pl-stats-meta">
              {metricPlayerCount > 0 ? (
                <span>{t('playersMeta', { n: metricPlayerCount })}</span>
              ) : (
                <span />
              )}
              {sourceLabel ? (
                <span>{sourceLabel}</span>
              ) : through ? (
                <span>{t('throughDate', { date: through })}</span>
              ) : null}
            </div>
          )}
      <PlayerRanking
        title={label}
        valueLabel={valueLabel}
        players={players}
        locale={locale}
        hideTitle={!showMetricHeading}
        emptyMessage={emptyMessage}
        renderCollapsedRows={renderCollapsedScorerRows && tab === 'scorers'}
        linkClubs={linkClubs}
      />
    </div>
  );
}

export interface CompetitionClub {
  id: number;
  slug: string;
  name: string;
  logoUrl: string | null;
  logoStatus?: LogoStatus | null;
  code?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  countryCode?: string | null;
  isNational?: boolean | null;
}

function ClubLinks({ teams, locale }: { teams: CompetitionClub[]; locale: Locale }) {
  return teams.map((team) => (
    <li key={team.id}>
      <IntentLink className="pl-club-link" href={teamHref(locale, team)}>
        <Crest
          compact
          src={team.logoUrl}
          status={team.logoStatus}
          name={team.name}
          code={team.code}
          primary={team.primaryColor}
          secondary={team.secondaryColor}
          countryCode={team.countryCode}
          isNational={team.isNational}
        />
        <bdi>{team.name}</bdi>
      </IntentLink>
    </li>
  ));
}

export function ClubDirectory({
  teams,
  locale,
  label,
}: {
  teams: CompetitionClub[];
  locale: Locale;
  label: string;
}) {
  const t = useTranslations('leaguePage');
  if (teams.length === 0) return <p className="pl-empty">{t('comingSoon')}</p>;

  return (
    <ul className="pl-club-directory" role="list" aria-label={label}>
      <ClubLinks teams={teams} locale={locale} />
    </ul>
  );
}

export function mapScorers(rows: TopPlayerRow[]): RankingPlayer[] {
  return rows.map((p) => ({
    id: p.playerId,
    slug: p.playerSlug,
    name: p.playerName,
    team: p.teamName,
    teamLogo: p.teamLogo,
    club: p.club,
    value: p.goals,
  }));
}

export function mapAssists(rows: TopPlayerRow[]): RankingPlayer[] {
  return rows.map((p) => ({
    id: p.playerId,
    slug: p.playerSlug,
    name: p.playerName,
    team: p.teamName,
    teamLogo: p.teamLogo,
    club: p.club,
    value: p.assists,
  }));
}

export function usePatchedFixtures<T extends FixtureWithTeams>(fixtures: T[]): T[] {
  const livePatches = useLiveFixtures();
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );
  return useMemo(() => {
    if (!hydrated || livePatches.size === 0) return fixtures;
    return fixtures.map((f) => {
      const p = livePatches.get(f.id);
      if (!p || (p.liveRevision ?? 0) < (f.liveRevision ?? 0)) return f;
      return { ...f, ...p };
    });
  }, [fixtures, hydrated, livePatches]);
}

function subscribeToHydration() {
  return () => {};
}

export type { MatchweekOption };
