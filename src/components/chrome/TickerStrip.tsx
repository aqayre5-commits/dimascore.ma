'use client';

import { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { MatchLink } from '@/components/shared/MatchLink';
import { ScorePair } from '@/components/shared/ScorePair';
import { previewFromTickerFixture } from '@/lib/match-header-preview';
import { Pause, Play } from 'lucide-react';
import { Flag } from '@/components/shared/Flag';
import { isLiveStatus } from '@/lib/data/types';
import type { TickerFixture } from '@/lib/db/queries';
import { getTickerCode, getTeamDisplayName } from '@/lib/utils/team-name';
import { LocalTime } from '@/components/shared/LocalTime';
import { matchHref } from '@/lib/seo/match-slug';
import { CHANNELS, EVENTS } from '@/lib/realtime/channels';
import { useQueryClient } from '@tanstack/react-query';
import { useLiveFixtures } from '@/hooks/useLiveFixtures';
import { useMounted } from '@/hooks/useMounted';
import type { Locale } from '@/lib/i18n/config';
import type { FixtureStatus } from '@/lib/data/types';
import { formatLiveMinute } from '@/lib/match-status';
import { localizeMatchStatus, matchupLabel } from '@/lib/i18n/feed-labels';

// Scored results the strip keeps as result cells (final score + FT/AET/PEN badge).
const RESULT_CODES = new Set(['FT', 'AET', 'PEN']);
// Non-scored terminal states: when a live match transitions to one of these, drop it from the strip
// (nothing meaningful to show, not live). Scored results are kept, so a live→FT match stays visible
// as a result cell — parity with the main page.
const REMOVE_STATUSES = new Set(['PST', 'CANC', 'ABD', 'SUSP', 'AWD', 'WO']);

type ScorePatch = {
  awaitingUpdate?: boolean;
  extraMinute?: number | null;
  homeScore: number | null;
  awayScore: number | null;
  statusCode: string;
  minute: number | null;
};

function applyPatches(
  fixtures: TickerFixture[],
  patches: Map<number, ScorePatch>,
  removed: Set<number>,
): TickerFixture[] {
  return fixtures
    .filter((f) => !removed.has(f.id))
    .map((f) => {
      const patch = patches.get(f.id);
      return patch ? { ...f, ...patch } : f;
    });
}

interface TickerStripProps {
  fixtures: TickerFixture[];
  locale: Locale;
}

function TeamCell({
  team,
  locale,
  reverse,
}: {
  team: TickerFixture['homeTeam'];
  locale: Locale;
  reverse?: boolean;
}) {
  if (!team) return <span className="text-sm text-text-tertiary">&mdash;</span>;

  const code = getTickerCode(team, locale);

  const logo = (
    <Flag
      countryCode={team.countryCode}
      logoUrl={team.logoUrl}
      isNational={team.isNational}
      size={16}
      label={code}
    />
  );

  const name = <span className="text-sm font-medium text-text-primary">{code}</span>;

  return (
    <span className="flex items-center gap-1.5">
      {reverse ? (
        <>
          {name}
          {logo}
        </>
      ) : (
        <>
          {logo}
          {name}
        </>
      )}
    </span>
  );
}

/** Live score + minute · finished score + FT/AET/PEN badge · or upcoming kickoff time. */
function MatchState({ fixture, locale }: { fixture: TickerFixture; locale: Locale }) {
  const t = useTranslations('matchDetail');
  const live = isLiveStatus(fixture.statusCode as FixtureStatus);

  if (live) {
    return (
      <span className="flex items-center gap-1.5 rounded px-2 py-0.5">
        {!fixture.awaitingUpdate && (
          <span className="live-pulse size-1.5 rounded-full bg-red-500" />
        )}
        <ScorePair
          home={fixture.homeScore ?? '—'}
          away={fixture.awayScore ?? '—'}
          className="text-sm font-semibold tabular-nums text-text-primary"
        />
        {fixture.awaitingUpdate ? (
          <span className="text-xs">{t('awaitingUpdate')}</span>
        ) : (
          fixture.minute != null && (
            <span className="text-xs tabular-nums text-text-secondary">
              {['HT', 'BT', 'P', 'INT'].includes(fixture.statusCode)
                ? localizeMatchStatus(fixture.statusCode, locale)
                : formatLiveMinute(fixture.minute, fixture.extraMinute, locale)}
            </span>
          )
        )}
      </span>
    );
  }

  if (RESULT_CODES.has(fixture.statusCode)) {
    return (
      <span className="flex items-center gap-1.5 rounded px-2 py-0.5">
        <ScorePair
          home={fixture.homeScore ?? '—'}
          away={fixture.awayScore ?? '—'}
          className="text-sm font-semibold tabular-nums text-text-primary"
        />
        <span className="text-[10px] font-medium uppercase tracking-wide text-text-tertiary">
          {localizeMatchStatus(fixture.statusCode, locale)}
        </span>
      </span>
    );
  }

  return (
    <span
      className="rounded px-2 py-0.5 text-sm tabular-nums text-text-secondary"
      suppressHydrationWarning
    >
      <LocalTime date={fixture.kickoffAt} locale={locale} format="time" />
    </span>
  );
}

function TickerItemContent({ fixture, locale }: { fixture: TickerFixture; locale: Locale }) {
  const dir = locale === 'ar' ? 'rtl' : undefined;

  return (
    <MatchLink
      matchId={String(fixture.id)}
      href={matchHref(locale, {
        id: fixture.id,
        homeSlug: fixture.homeTeam?.slug,
        awaySlug: fixture.awayTeam?.slug,
      })}
      preview={previewFromTickerFixture(fixture)}
      dir={dir}
      ariaLabel={matchupLabel(
        getTeamDisplayName(fixture.homeTeam, locale),
        getTeamDisplayName(fixture.awayTeam, locale),
        locale,
      )}
      className="flex shrink-0 items-center gap-2 px-4 py-1 transition-colors hover:bg-white/5"
    >
      {/* Home team */}
      <TeamCell team={fixture.homeTeam} locale={locale} />

      {/* Live score · finished result · or kickoff time */}
      <MatchState fixture={fixture} locale={locale} />

      {/* Away team — mirrored: code then logo */}
      <TeamCell team={fixture.awayTeam} locale={locale} reverse />
    </MatchLink>
  );
}

/** Renders one copy of the ticker cells — interactive version with Links. */
function TickerCells({ fixtures, locale }: TickerStripProps) {
  return (
    <>
      {fixtures.map((fixture, i) => (
        <span key={fixture.id} className="flex shrink-0 items-center">
          {i > 0 && <span className="mx-1 h-4 w-px shrink-0 bg-border-strong" />}
          <TickerItemContent fixture={fixture} locale={locale} />
        </span>
      ))}
    </>
  );
}

/** Inert duplicate for seamless marquee — no Links, no hydration overhead. */
function TickerCellsInert({ fixtures, locale }: TickerStripProps) {
  return (
    <>
      {fixtures.map((fixture, i) => {
        const dir = locale === 'ar' ? 'rtl' : undefined;
        return (
          <span key={fixture.id} className="flex shrink-0 items-center">
            {i > 0 && <span className="mx-1 h-4 w-px shrink-0 bg-border-strong" />}
            <span dir={dir} className="flex shrink-0 items-center gap-2 px-4 py-1">
              <TeamCell team={fixture.homeTeam} locale={locale} />
              <MatchState fixture={fixture} locale={locale} />
              <TeamCell team={fixture.awayTeam} locale={locale} reverse />
            </span>
          </span>
        );
      })}
    </>
  );
}

function isRenderable(f: TickerFixture, locale: string): boolean {
  if (!f.homeTeam || !f.awayTeam) return false;
  const hasName = (t: NonNullable<TickerFixture['homeTeam']>) =>
    t.code || t.shortName?.[locale] || t.shortName?.en || t.name?.[locale] || t.name?.en;
  return !!(hasName(f.homeTeam) && hasName(f.awayTeam));
}

export function TickerStrip({ fixtures, locale }: TickerStripProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const t = useTranslations('topStrip');
  // Client-only: the strip is identical site-wide boilerplate (~30 team codes + times) that used
  // to sit at the top of every page's server HTML. Rendering it after mount keeps it out of what
  // crawlers index while users still get it on first paint after hydration.
  const mounted = useMounted();

  const queryClient = useQueryClient();

  // Pusher = instant nudge: on any score event just refetch the live poll (the single
  // source of truth) rather than keeping a second patch state. Degrades gracefully if
  // Pusher isn't configured — the shared poll still drives updates.
  const handleScoreUpdate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['live-fixtures'] });
  }, [queryClient]);

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_PUSHER_KEY || !process.env.NEXT_PUBLIC_PUSHER_HOST) return;

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    void import('@/lib/realtime/pusher-client')
      .then(({ getPusherClient }) => {
        if (cancelled) return;
        const client = getPusherClient();
        const channel = client.subscribe(CHANNELS.LIVE_SCORES);
        channel.bind(EVENTS.SCORE_UPDATE, handleScoreUpdate);
        unsubscribe = () => {
          channel.unbind(EVENTS.SCORE_UPDATE, handleScoreUpdate);
          client.unsubscribe(CHANNELS.LIVE_SCORES);
        };
      })
      .catch(() => {
        // The shared HTTP query keeps polling if push cannot be loaded.
      });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [handleScoreUpdate]);

  const [paused, setPaused] = useState(false);

  // The shared live poll is the source of truth — rebuild patches/removals from it.
  const livePatches = useLiveFixtures();
  const merged = useMemo(() => {
    const patches = new Map<number, ScorePatch>();
    const removed = new Set<number>();
    for (const [id, p] of livePatches) {
      if (REMOVE_STATUSES.has(p.statusCode)) {
        removed.add(id);
      } else {
        patches.set(id, {
          homeScore: p.homeScore,
          awayScore: p.awayScore,
          statusCode: p.statusCode,
          minute: p.minute,
          extraMinute: p.extraMinute,
          awaitingUpdate: p.awaitingUpdate,
        });
      }
    }
    return applyPatches(fixtures, patches, removed);
  }, [fixtures, livePatches]);
  const renderable = merged.filter((f) => isRenderable(f, locale));

  // Duration = original copy width / speed (60 px/s).
  // translateX(-50%) scrolls exactly one copy width, then resets seamlessly.
  useEffect(() => {
    const copy = copyRef.current;
    const track = trackRef.current;
    if (!copy || !track) return;
    const copyWidth = copy.offsetWidth;
    const duration = Math.max(10, copyWidth / 60);
    track.style.setProperty('--ticker-duration', `${duration}s`);
  }, [renderable.length, mounted]);

  if (!mounted) return <div className="h-full" aria-hidden="true" />;

  if (renderable.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <span className="text-sm text-text-secondary">{t('emptyState')}</span>
      </div>
    );
  }

  const PausePlayIcon = paused ? Play : Pause;

  return (
    <div className="ticker relative h-full overflow-hidden">
      <div
        ref={trackRef}
        className="ticker-track flex h-full w-max items-center"
        style={paused ? { animationPlayState: 'paused' } : undefined}
      >
        {/* Original copy — measured for duration calc */}
        <span ref={copyRef} className="flex shrink-0 items-center">
          <TickerCells fixtures={renderable} locale={locale} />
        </span>
        {/* Duplicate copy — inert, no Links, aria-hidden */}
        <span className="ticker-duplicate flex shrink-0 items-center" aria-hidden="true">
          <TickerCellsInert fixtures={renderable} locale={locale} />
        </span>
      </div>

      {/* WCAG 2.2.2 — pause/play toggle for auto-scrolling content */}
      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        aria-label={paused ? t('playTicker') : t('pauseTicker')}
        className="absolute end-0 top-0 z-10 flex h-full w-11 items-center justify-center bg-bg-canvas/80 backdrop-blur-sm transition-colors hover:bg-bg-canvas"
      >
        <PausePlayIcon className="size-3.5 text-text-secondary" />
      </button>
    </div>
  );
}
