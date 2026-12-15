'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  Pin,
  RotateCcw,
  Star,
  Trophy,
} from 'lucide-react';
import { createTranslator } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  CompetitionMatchRow,
  usePatchedFixtures,
} from '@/components/league/template/CompetitionBits';
import { useViewerTimeZone } from '@/components/shared/LocalTime';
import { Flag } from '@/components/shared/Flag';
import { JsonLd } from '@/components/seo/JsonLd';
import { BASE_URL } from '@/lib/constants/site';
import { CompetitionLogo } from '@/components/shared/Logo';
import { useFollows } from '@/hooks/useFollows';
import { groupByCompetition, shiftDayKey, type HomeFixture } from '@/lib/home/model';
import type { Locale } from '@/lib/i18n/config';
import { localizeRound } from '@/lib/i18n/feed-labels';
import { isLive, UPCOMING_CODES_ARRAY } from '@/lib/match-status';
import type { VerifiedBroadcast } from '@/lib/tv-schedule/broadcasts';
import { buildScheduleBroadcastGraph } from '@/lib/tv-schedule/broadcast-schema';
import { tvScheduleHref } from '@/lib/tv-schedule/paths';
import type { parseTvScheduleQuery, TvScheduleLabels } from '@/lib/tv-schedule/query';
import { INTL_LOCALE, toSiteDateKey } from '@/lib/utils/date';

type Status = 'all' | 'live' | 'upcoming' | 'onTv' | 'myMatches';
const statuses = ['all', 'live', 'upcoming', 'myMatches'] as const;
const channelPreviewCount = 3;
const upcomingCodes = new Set<string>(UPCOMING_CODES_ARRAY);
const unavailableForBroadcast = new Set(['TBD', 'PST', 'SUSP', 'CANC', 'ABD', 'AWD', 'WO']);
const noPriority = () => 0;

type Props = {
  locale: Locale;
  now: number;
  query: ReturnType<typeof parseTvScheduleQuery>;
  labels: TvScheduleLabels;
  formatMessages: {
    channelsIn: string;
    allChannelsIn: string;
    listingsUpdated: string;
    matchweek: string;
  };
  heading: ReactNode;
  matchweekLabel?: string;
  fixtures: HomeFixture[];
  competitions: {
    id: number;
    name: string;
    logoUrl: string | null;
    displayPriority: number;
  }[];
  broadcasts: readonly VerifiedBroadcast[];
};

function ScheduleSelect({
  label,
  decoration,
  children,
}: {
  label: string;
  decoration?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="tv-filter">
      <span>{label}</span>
      <span className="tv-filter__control">
        {decoration}
        {children}
      </span>
    </label>
  );
}

function DayPicker({
  date,
  locale,
  labels,
  onSelect,
}: {
  date: string;
  locale: Locale;
  labels: TvScheduleLabels;
  onSelect: (date: string) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = strip.current;
    const active = container?.querySelector<HTMLElement>('[aria-current="date"]');
    if (!container || !active) return;
    const delta =
      active.getBoundingClientRect().left +
      active.offsetWidth / 2 -
      container.getBoundingClientRect().left -
      container.clientWidth / 2;
    container.scrollBy({ left: delta, behavior: 'instant' });
  }, [date]);

  const localeTag = INTL_LOCALE[locale];
  const shortDay = new Intl.DateTimeFormat(localeTag, { weekday: 'short', timeZone: 'UTC' });
  const dayAndMonth = new Intl.DateTimeFormat(localeTag, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const fullDate = new Intl.DateTimeFormat(localeTag, { dateStyle: 'full', timeZone: 'UTC' });

  return (
    <nav className="tv-dates" aria-label={labels.chooseDate}>
      <button
        type="button"
        className="tv-date-arrow"
        aria-label={labels.previousDay}
        onClick={() => onSelect(shiftDayKey(date, -1))}
      >
        <ChevronLeft size={17} aria-hidden="true" />
      </button>
      <div className="tv-dates__days" ref={strip}>
        {Array.from({ length: 7 }, (_, index) => {
          const key = shiftDayKey(date, index - 3);
          const day = new Date(`${key}T12:00:00Z`);
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              className="tv-date"
              aria-current={key === date ? 'date' : undefined}
              aria-label={fullDate.format(day)}
            >
              <span>{shortDay.format(day)}</span>
              <span>{dayAndMonth.format(day)}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="tv-date-arrow"
        aria-label={labels.nextDay}
        onClick={() => onSelect(shiftDayKey(date, 1))}
      >
        <ChevronRight size={17} aria-hidden="true" />
      </button>
    </nav>
  );
}

function ChannelList({
  items,
  labels,
  languages,
}: {
  items: readonly VerifiedBroadcast[];
  labels: TvScheduleLabels;
  languages: Intl.DisplayNames;
}) {
  return (
    <ul className="tv-broadcasts" aria-label={labels.channels}>
      {items.map((channel) => (
        <li
          key={JSON.stringify([
            channel.channelId ?? channel.channelName,
            channel.platform,
            channel.commentaryLanguage,
          ])}
        >
          {channel.channelUrl ? (
            <a className="tv-channel-name" href={channel.channelUrl}>
              {channel.channelName}
            </a>
          ) : (
            <span className="tv-channel-name">{channel.channelName}</span>
          )}
          {channel.commentaryLanguage ? (
            <small className="tv-channel-tag">{languages.of(channel.commentaryLanguage)}</small>
          ) : null}
          {channel.platform === 'streaming' ? (
            <small className="tv-channel-tag">{labels.streaming}</small>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function TvSchedule({
  locale,
  now,
  query,
  labels,
  formatMessages,
  heading,
  matchweekLabel,
  fixtures,
  competitions,
  broadcasts,
}: Props) {
  const router = useRouter();
  const t = useMemo(
    () => createTranslator({ locale, messages: formatMessages }),
    [locale, formatMessages],
  );
  const viewerZoneReady = useViewerTimeZone() === undefined;
  const syncedViewerZone = useRef(false);
  const [statusSelection, setStatus] = useState<{ onTv: boolean; value: Status }>({
    onTv: query.onTv,
    value: query.onTv ? 'onTv' : 'all',
  });
  const [country, setCountry] = useState('MA');
  const [language, setLanguage] = useState('');
  const [showAllChannels, setShowAllChannels] = useState(false);
  const [clientNow, setClientNow] = useState<number | null>(null);
  const { followedComps, followedMatches } = useFollows();
  const patched = usePatchedFixtures(fixtures);
  const status =
    statusSelection.onTv === query.onTv ? statusSelection.value : query.onTv ? 'onTv' : 'all';
  const setFilter = (value: Status) => setStatus({ onTv: query.onTv, value });
  const currentTime = clientNow ?? now;

  useEffect(() => {
    const id = window.setInterval(() => setClientNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!viewerZoneReady || syncedViewerZone.current) return;
    syncedViewerZone.current = true;
    const timeZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timeZone !== query.timeZone) {
      router.replace(
        tvScheduleHref(locale, {
          ...query.week,
          date: query.requestedDay,
          competition: query.competition,
          onTv: query.onTv,
          timeZone,
        }),
        { scroll: false },
      );
    }
  }, [locale, query, router, viewerZoneReady]);

  const localeTag = INTL_LOCALE[locale];
  const regions = new Intl.DisplayNames(localeTag, { type: 'region' });
  const languages = new Intl.DisplayNames(localeTag, { type: 'language' });
  const countries = Array.from(new Set(['MA', ...broadcasts.map((entry) => entry.countryCode)]));
  const viewingCountry = countries.includes(country) ? country : 'MA';
  const fixtureById = new Map(patched.map((fixture) => [fixture.id, fixture]));
  const territoryListings = broadcasts.filter((entry) => {
    const fixture = fixtureById.get(entry.fixtureId);
    return (
      entry.countryCode === viewingCountry &&
      Date.parse(entry.validUntil) > currentTime &&
      fixture &&
      Date.parse(entry.kickoffUtc) === new Date(fixture.kickoffAt).getTime() &&
      !unavailableForBroadcast.has(fixture.statusCode.toUpperCase())
    );
  });
  const commentaryOptions = [
    ...new Set(
      territoryListings.flatMap((entry) =>
        entry.commentaryLanguage ? [entry.commentaryLanguage] : [],
      ),
    ),
  ];
  const selectedLanguage = commentaryOptions.includes(language) ? language : '';
  const listingsByFixture = new Map<number, VerifiedBroadcast[]>();
  for (const entry of territoryListings) {
    if (selectedLanguage && entry.commentaryLanguage !== selectedLanguage) continue;
    const list = listingsByFixture.get(entry.fixtureId) ?? [];
    list.push(entry);
    listingsByFixture.set(entry.fixtureId, list);
  }

  const filtered = selectedLanguage
    ? patched.filter((fixture) => listingsByFixture.has(fixture.id))
    : patched;
  const liveFixtures = filtered.filter(
    (fixture) => isLive(fixture.statusCode) && !fixture.awaitingUpdate,
  );
  const upcomingFixtures = filtered.filter(
    (fixture) =>
      upcomingCodes.has(fixture.statusCode) && new Date(fixture.kickoffAt).getTime() >= currentTime,
  );
  const statusFixtures: Record<Status, HomeFixture[]> = {
    all: filtered,
    live: liveFixtures,
    upcoming: upcomingFixtures,
    myMatches: filtered.filter((fixture) => followedMatches.has(fixture.id)),
    onTv: filtered.filter((fixture) => listsTv(fixture.id)),
  };
  const matching = statusFixtures[status];
  const groupDates = new Map<string, HomeFixture[]>();
  for (const fixture of matching) {
    const date = toSiteDateKey(new Date(fixture.kickoffAt), query.timeZone);
    const group = groupDates.get(date) ?? [];
    group.push(fixture);
    groupDates.set(date, group);
  }
  const competitionById = new Map(competitions.map((competition) => [competition.id, competition]));
  const priority = (id: number) => competitionById.get(id)?.displayPriority ?? 100;
  const labelForDate = new Intl.DateTimeFormat(localeTag, { dateStyle: 'full', timeZone: 'UTC' });
  const sortedCompetitions = [...competitions].sort(
    (a, b) => a.displayPriority - b.displayPriority || a.name.localeCompare(b.name, localeTag),
  );

  const dateHref = (date: string, competition: number | null | undefined = query.competition) =>
    tvScheduleHref(locale, {
      date,
      competition: competition ?? undefined,
      timeZone: query.timeZone,
      onTv: status === 'onTv',
    });
  const weekCompetition = query.week && competitionById.get(query.week.competition)?.name;
  const today = toSiteDateKey(new Date(currentTime), query.timeZone);
  const weekStart =
    [...patched]
      .map((fixture) => toSiteDateKey(new Date(fixture.kickoffAt), query.timeZone))
      .sort()
      .find((date) => date >= today) ?? today;
  const channels = [...new Map(territoryListings.map((row) => [row.channelName, row])).values()];
  const visibleChannels = showAllChannels ? channels : channels.slice(0, channelPreviewCount);
  const latestCheck = territoryListings.reduce(
    (latest, row) => Math.max(latest, Date.parse(row.checkedAt)),
    0,
  );
  const lastUpdated = latestCheck
    ? new Intl.DateTimeFormat(localeTag, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: query.timeZone,
      }).format(latestCheck)
    : null;
  const mainShowsListings = matching.some((fixture) => listingsForFixture(fixture.id)?.length);
  const topFixtures = patched
    .filter((fixture) => {
      const hasTvChannel = listsTv(fixture.id);
      return hasTvChannel && toSiteDateKey(new Date(fixture.kickoffAt), query.timeZone) === today;
    })
    .sort(
      (a, b) =>
        priority(a.competitionId) - priority(b.competitionId) ||
        new Date(a.kickoffAt).getTime() - new Date(b.kickoffAt).getTime() ||
        a.id - b.id,
    )
    .slice(0, 3);
  const competitionValue =
    query.competition && competitionById.has(query.competition) ? String(query.competition) : '';
  const filterCount = new Intl.NumberFormat(localeTag);
  const countryName = regions.of(viewingCountry) ?? viewingCountry;
  const broadcastGraph = buildScheduleBroadcastGraph(
    BASE_URL,
    locale,
    matching,
    listingsForFixture,
    {
      code: viewingCountry,
      name: countryName,
    },
  );
  const resetEnabled =
    status !== 'all' ||
    Boolean(selectedLanguage || viewingCountry !== 'MA') ||
    Boolean(query.competition && !query.week);

  function listsTv(fixtureId: number) {
    return listingsByFixture.get(fixtureId)?.some((listing) => listing.platform === 'tv') ?? false;
  }

  function listingsForFixture(fixtureId: number) {
    const rows = listingsByFixture.get(fixtureId);
    return status === 'onTv' ? rows?.filter((row) => row.platform === 'tv') : rows;
  }

  function clearFilters() {
    setLanguage('');
    setFilter('all');
  }

  function resetDashboard() {
    setCountry('MA');
    clearFilters();
    if (!query.week && query.competition) {
      router.push(tvScheduleHref(locale, { date: query.date, timeZone: query.timeZone }), {
        scroll: false,
      });
    }
  }

  function roundLabel(matches: HomeFixture[]) {
    const firstRound = matches[0]?.round;
    if (!firstRound || !matches.every(({ round }) => round === firstRound)) return '';
    const week = /^(?:Regular Season\s*-\s*|Matchweek\s+)(\d+)$/i.exec(firstRound.trim());
    return week ? t('matchweek', { number: Number(week[1]) }) : localizeRound(firstRound, locale);
  }

  return (
    <div className="tv-dashboard">
      {broadcastGraph['@graph'].length > 0 && <JsonLd graph={broadcastGraph} />}
      <div className="tv-schedule__content">
        <header className="tv-header">
          {heading}
          {lastUpdated ? (
            <time className="tv-header__updated" dateTime={new Date(latestCheck).toISOString()}>
              {t('listingsUpdated', { date: lastUpdated })}
              <Info size={15} aria-hidden="true" />
            </time>
          ) : null}
        </header>

        <div className="tv-filters">
          <ScheduleSelect
            label={labels.viewingCountry}
            decoration={<Flag countryCode={viewingCountry} size={22} />}
          >
            <select
              value={viewingCountry}
              disabled={countries.length === 1}
              onChange={(event) => {
                setCountry(event.target.value);
                setLanguage('');
                setShowAllChannels(false);
              }}
            >
              {countries.map((code) => (
                <option key={code} value={code}>
                  {regions.of(code)}
                </option>
              ))}
            </select>
          </ScheduleSelect>
          <ScheduleSelect label={labels.commentary}>
            <select
              value={selectedLanguage}
              disabled={commentaryOptions.length === 0}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option value="">{labels.anyLanguage}</option>
              {commentaryOptions.map((tag) => (
                <option key={tag} value={tag}>
                  {languages.of(tag)}
                </option>
              ))}
            </select>
          </ScheduleSelect>
          <ScheduleSelect
            label={labels.competition}
            decoration={<Trophy size={16} aria-hidden="true" />}
          >
            <select
              value={competitionValue}
              disabled={Boolean(query.week) || sortedCompetitions.length === 0}
              onChange={(event) =>
                router.push(dateHref(query.date, Number(event.target.value) || null), {
                  scroll: false,
                })
              }
            >
              <option value="">{labels.allCompetitions}</option>
              {sortedCompetitions.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </ScheduleSelect>
          <button
            type="button"
            className="tv-reset"
            disabled={!resetEnabled}
            onClick={resetDashboard}
          >
            {labels.reset}
            <RotateCcw size={15} aria-hidden="true" />
          </button>
        </div>

        {query.week ? (
          <div className="tv-week">
            <p>{[weekCompetition, matchweekLabel].filter(Boolean).join(' · ')}</p>
            <Link href={dateHref(weekStart)} prefetch={false}>
              {labels.browseByDate}
            </Link>
          </div>
        ) : (
          <DayPicker
            date={query.date}
            locale={locale}
            labels={labels}
            onSelect={(date) => router.push(dateHref(date), { scroll: false })}
          />
        )}

        <div className="tv-status-bar">
          <div className="tv-statuses" role="group" aria-label={labels.matchStatus}>
            {statuses.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={status === key}
                onClick={() => setFilter(key)}
              >
                {labels[key]}
                {key === 'all' || key === 'live' || key === 'upcoming' ? (
                  <span className="tv-status-count">
                    ({filterCount.format(statusFixtures[key].length)})
                  </span>
                ) : null}
                {key === 'live' && liveFixtures.length > 0 ? (
                  <span className="tv-live-dot" aria-hidden="true" />
                ) : null}
                {key === 'myMatches' ? <Star size={16} aria-hidden="true" /> : null}
              </button>
            ))}
          </div>
        </div>
        {status === 'onTv' && matching.length > 0 ? (
          <div className="tv-schedule__scope">
            <span>{labels.onTv}</span>
            <button type="button" onClick={clearFilters}>
              {labels.showAll}
            </button>
          </div>
        ) : null}

        {matching.length > 0 && channels.length > 0 && !mainShowsListings ? (
          <p className="tv-schedule__message">{labels.noListings}</p>
        ) : null}
        {matching.length === 0 ? (
          <p className="tv-schedule__empty" role="status">
            {status === 'onTv'
              ? labels.noListings
              : fixtures.length
                ? labels.noFilterMatches
                : labels.noFixtures}
            {fixtures.length > 0 && status !== 'all' ? (
              <button type="button" onClick={clearFilters}>
                {labels.showAll}
              </button>
            ) : null}
          </p>
        ) : null}

        <div className="tv-fixture-list">
          {[...groupDates]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([date, day]) => (
              <section key={date} aria-label={labelForDate.format(new Date(date + 'T12:00:00Z'))}>
                {query.week ? (
                  <h2 className="tv-round-date">
                    {labelForDate.format(new Date(date + 'T12:00:00Z'))}
                  </h2>
                ) : null}
                {groupByCompetition(day, followedComps, noPriority, priority).map(
                  ({ competitionId, fixtures: matches }) => {
                    const competition = competitionById.get(competitionId);
                    const round = roundLabel(matches);
                    return (
                      <details className="tv-group" key={competitionId} open>
                        <summary>
                          {competition?.logoUrl ? (
                            <CompetitionLogo src={competition.logoUrl} size={40} />
                          ) : null}
                          <span className="tv-group__label">
                            <strong>{competition?.name}</strong>
                            {round ? <small>{round}</small> : null}
                          </span>
                          <ChevronRight size={16} aria-hidden="true" />
                        </summary>
                        <div className="tv-group__rows">
                          {matches.map((fixture) => {
                            const listings = listingsForFixture(fixture.id);
                            return (
                              <CompetitionMatchRow
                                key={fixture.id}
                                fixture={fixture}
                                locale={locale}
                                minute={fixture.minute}
                                extra={
                                  listings?.length ? (
                                    <ChannelList
                                      items={listings}
                                      labels={labels}
                                      languages={languages}
                                    />
                                  ) : undefined
                                }
                              />
                            );
                          })}
                        </div>
                      </details>
                    );
                  },
                )}
              </section>
            ))}
        </div>
      </div>

      <aside className="tv-rail">
        <section className="tv-rail__card" aria-labelledby="tv-channels-heading">
          <div className="tv-rail__heading">
            <Flag countryCode={viewingCountry} size={28} />
            <h2 id="tv-channels-heading">{t('channelsIn', { country: countryName })}</h2>
          </div>
          {channels.length ? (
            <ul className="tv-rail__channels" id="tv-viewing-country-channels">
              {visibleChannels.map((channel) => (
                <li key={channel.channelName}>
                  {channel.channelUrl ? (
                    <a href={channel.channelUrl}>{channel.channelName}</a>
                  ) : (
                    <span>{channel.channelName}</span>
                  )}
                  <span className="tv-rail__check" aria-hidden="true">
                    <Check size={12} strokeWidth={2.6} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="tv-rail__empty">{labels.noListings}</p>
          )}
          {channels.length > channelPreviewCount ? (
            <button
              type="button"
              className="tv-rail__more"
              aria-controls="tv-viewing-country-channels"
              aria-expanded={showAllChannels}
              onClick={() => setShowAllChannels(!showAllChannels)}
            >
              {showAllChannels
                ? labels.showFewerChannels
                : t('allChannelsIn', { country: countryName })}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          ) : null}
          {territoryListings.some((row) => row.attribution === 'SoccersAPI') ? (
            <small className="tv-rail__credit">{labels.soccersApiAttribution}</small>
          ) : null}
        </section>
        <section className="tv-rail__card" aria-labelledby="tv-top-matches-heading">
          <div className="tv-rail__heading">
            <Pin size={20} aria-hidden="true" />
            <h2 id="tv-top-matches-heading">{labels.topMatches}</h2>
          </div>
          {topFixtures.length ? (
            <div className="tv-top-matches">
              {topFixtures.map((fixture) => (
                <CompetitionMatchRow
                  key={fixture.id}
                  fixture={fixture}
                  locale={locale}
                  minute={fixture.minute}
                  showFavourite={false}
                  extra={
                    <small className="tv-top-matches__competition">
                      {competitionById.get(fixture.competitionId)?.name}
                    </small>
                  }
                />
              ))}
            </div>
          ) : (
            <p className="tv-rail__empty">
              {query.date === today || query.week ? (
                labels.noTopMatches
              ) : (
                <Link href={dateHref(today)} prefetch={false}>
                  {labels.goToToday}
                </Link>
              )}
            </p>
          )}
        </section>
      </aside>
    </div>
  );
}
