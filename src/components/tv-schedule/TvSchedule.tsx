'use client';

import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  CompetitionMatchRow,
  usePatchedFixtures,
} from '@/components/league/template/CompetitionBits';
import { useViewerTimeZone } from '@/components/shared/LocalTime';
import { CompetitionLogo } from '@/components/shared/Logo';
import { useFollows } from '@/hooks/useFollows';
import { groupByCompetition, shiftDayKey, type HomeFixture } from '@/lib/home/model';
import type { Locale } from '@/lib/i18n/config';
import { isLive, UPCOMING_CODES_ARRAY } from '@/lib/match-status';
import type { VerifiedBroadcast } from '@/lib/tv-schedule/broadcasts';
import { tvScheduleHref } from '@/lib/tv-schedule/paths';
import type { parseTvScheduleQuery, TvScheduleLabels } from '@/lib/tv-schedule/query';
import { INTL_LOCALE, toSiteDateKey } from '@/lib/utils/date';
import { getTeamDisplayName } from '@/lib/utils/team-name';

type Status = 'all' | 'live' | 'upcoming' | 'onTv' | 'myMatches';
const statuses: Status[] = ['all', 'live', 'upcoming', 'onTv', 'myMatches'];
const upcomingCodes = new Set<string>(UPCOMING_CODES_ARRAY);
const unavailableForBroadcast = new Set(['TBD', 'PST', 'SUSP', 'CANC', 'ABD', 'AWD', 'WO']);
const noPriority = () => 0;

type Props = {
  locale: Locale;
  now: number;
  query: ReturnType<typeof parseTvScheduleQuery>;
  labels: TvScheduleLabels;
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
            <a href={channel.channelUrl}>{channel.channelName}</a>
          ) : (
            <span>{channel.channelName}</span>
          )}
          {channel.commentaryLanguage ? (
            <small>{languages.of(channel.commentaryLanguage)}</small>
          ) : null}
          {channel.platform === 'streaming' ? <small>{labels.streaming}</small> : null}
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
  matchweekLabel,
  fixtures,
  competitions,
  broadcasts,
}: Props) {
  const router = useRouter();
  const viewerZoneReady = useViewerTimeZone() === undefined;
  const syncedViewerZone = useRef(false);
  const [statusSelection, setStatus] = useState<{ onTv: boolean; value: Status }>({
    onTv: query.onTv,
    value: query.onTv ? 'onTv' : 'all',
  });
  const [country, setCountry] = useState('MA');
  const [language, setLanguage] = useState('');
  const [search, setSearch] = useState('');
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
  const territoryListings = broadcasts.filter(
    (entry) => entry.countryCode === viewingCountry && Date.parse(entry.validUntil) > currentTime,
  );
  const commentaryOptions = [
    ...new Set(
      territoryListings.flatMap((entry) =>
        entry.commentaryLanguage ? [entry.commentaryLanguage] : [],
      ),
    ),
  ];
  const selectedLanguage = commentaryOptions.includes(language) ? language : '';
  const fixtureById = new Map(patched.map((fixture) => [fixture.id, fixture]));
  const listingsByFixture = new Map<number, VerifiedBroadcast[]>();
  for (const entry of territoryListings) {
    if (selectedLanguage && entry.commentaryLanguage !== selectedLanguage) continue;
    if (status === 'onTv' && entry.platform !== 'tv') continue;
    const fixture = fixtureById.get(entry.fixtureId);
    if (
      !fixture ||
      Date.parse(entry.kickoffUtc) !== new Date(fixture.kickoffAt).getTime() ||
      unavailableForBroadcast.has(fixture.statusCode.toUpperCase())
    )
      continue;
    const list = listingsByFixture.get(entry.fixtureId) ?? [];
    list.push(entry);
    listingsByFixture.set(entry.fixtureId, list);
  }

  const needle = search.trim().toLocaleLowerCase(localeTag);
  const matching = patched.filter((fixture) => {
    if (status === 'live' && (!isLive(fixture.statusCode) || fixture.awaitingUpdate)) return false;
    if (
      status === 'upcoming' &&
      (!upcomingCodes.has(fixture.statusCode) ||
        new Date(fixture.kickoffAt).getTime() < currentTime)
    )
      return false;
    if (status === 'onTv' && !listingsByFixture.has(fixture.id)) return false;
    if (status === 'myMatches' && !followedMatches.has(fixture.id)) return false;
    return (
      !needle ||
      [fixture.homeTeam, fixture.awayTeam].some((team) =>
        getTeamDisplayName(team, locale).toLocaleLowerCase(localeTag).includes(needle),
      )
    );
  });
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

  const dateHref = (date: string, competition = query.competition) =>
    tvScheduleHref(locale, {
      date,
      competition,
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
  const channels = [
    ...new Set(
      [...listingsByFixture.values()].flatMap((rows) => rows.map((row) => row.channelName)),
    ),
  ];
  const mainShowsListings = matching.some((fixture) => listingsByFixture.has(fixture.id));
  const topFixtures = patched
    .filter(
      (fixture) =>
        listingsByFixture.has(fixture.id) &&
        toSiteDateKey(new Date(fixture.kickoffAt), query.timeZone) === today,
    )
    .sort(
      (a, b) =>
        priority(a.competitionId) - priority(b.competitionId) ||
        new Date(a.kickoffAt).getTime() - new Date(b.kickoffAt).getTime() ||
        a.id - b.id,
    )
    .slice(0, 3);
  const competitionValue =
    query.competition && competitionById.has(query.competition) ? String(query.competition) : '';

  function clearFilters() {
    setSearch('');
    setLanguage('');
    setFilter('all');
  }

  return (
    <div className="tv-schedule__content">
      <div className="tv-filters">
        {countries.length > 1 ? (
          <label>
            <span>{labels.viewingCountry}</span>
            <select
              value={viewingCountry}
              onChange={(event) => {
                setCountry(event.target.value);
                setLanguage('');
              }}
            >
              {countries.map((code) => (
                <option key={code} value={code}>
                  {regions.of(code)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="tv-market">
            <span>{labels.viewingCountry}</span>
            <strong>{regions.of('MA')}</strong>
          </p>
        )}
        {commentaryOptions.length > 0 ? (
          <label>
            <span>{labels.commentary}</span>
            <select value={selectedLanguage} onChange={(event) => setLanguage(event.target.value)}>
              <option value="">{labels.anyLanguage}</option>
              {commentaryOptions.map((tag) => (
                <option key={tag} value={tag}>
                  {languages.of(tag)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {!query.week && sortedCompetitions.length > 1 ? (
          <label>
            <span>{labels.competition}</span>
            <select
              value={competitionValue}
              onChange={(event) =>
                router.push(
                  tvScheduleHref(locale, {
                    date: query.date,
                    competition: Number(event.target.value) || undefined,
                    timeZone: query.timeZone,
                    onTv: status === 'onTv',
                  }),
                  { scroll: false },
                )
              }
            >
              <option value="">{labels.allCompetitions}</option>
              {sortedCompetitions.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {fixtures.length > 8 ? (
          <label>
            <span>{labels.search}</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        ) : null}
        {search || selectedLanguage || viewingCountry !== 'MA' ? (
          <button
            type="button"
            className="tv-reset"
            onClick={() => {
              setCountry('MA');
              clearFilters();
            }}
          >
            {labels.reset}
          </button>
        ) : null}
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

      <div className="tv-statuses" role="group" aria-label={labels.matchStatus}>
        {statuses.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={status === key}
            onClick={() => setFilter(key)}
          >
            {labels[key]}
          </button>
        ))}
      </div>

      {matching.length > 0 && !mainShowsListings ? (
        <p className="tv-schedule__message">{labels.noListings}</p>
      ) : null}

      {matching.length === 0 ? (
        <p className="tv-schedule__empty" role="status">
          {status === 'onTv'
            ? labels.noListings
            : fixtures.length
              ? labels.noFilterMatches
              : labels.noFixtures}
          {fixtures.length && (status !== 'all' || search) ? (
            <button type="button" onClick={clearFilters}>
              {labels.showAll}
            </button>
          ) : null}
        </p>
      ) : null}

      <div className={channels.length ? 'tv-grid tv-grid--channels' : 'tv-grid'}>
        <div>
          {[...groupDates]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([date, day]) => (
              <section key={date} aria-label={labelForDate.format(new Date(`${date}T12:00:00Z`))}>
                {query.week ? (
                  <h2 className="tv-round-date">
                    {labelForDate.format(new Date(`${date}T12:00:00Z`))}
                  </h2>
                ) : null}
                {groupByCompetition(day, followedComps, noPriority, priority).map(
                  ({ competitionId, fixtures: matches }) => {
                    const competition = competitionById.get(competitionId);
                    return (
                      <details className="tv-group" key={competitionId} open>
                        <summary>
                          {competition?.logoUrl ? (
                            <CompetitionLogo src={competition.logoUrl} size={19} />
                          ) : null}
                          <span>{competition?.name}</span>
                          <ChevronRight size={16} aria-hidden="true" />
                        </summary>
                        <div className="tv-group__rows">
                          {matches.map((fixture) => {
                            const listings = listingsByFixture.get(fixture.id);
                            return listings ? (
                              <div key={fixture.id} className="tv-fixture-with-listings">
                                <CompetitionMatchRow
                                  fixture={fixture}
                                  locale={locale}
                                  minute={fixture.minute}
                                />
                                <ChannelList
                                  items={listings}
                                  labels={labels}
                                  languages={languages}
                                />
                              </div>
                            ) : (
                              <CompetitionMatchRow
                                key={fixture.id}
                                fixture={fixture}
                                locale={locale}
                                minute={fixture.minute}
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
        {channels.length ? (
          <aside className="tv-rail">
            <section>
              <h2>
                {labels.channels} · {regions.of(viewingCountry)}
              </h2>
              <ul>
                {channels.map((channel) => (
                  <li key={channel}>{channel}</li>
                ))}
              </ul>
            </section>
            {topFixtures.length ? (
              <section>
                <h2>{labels.topMatches}</h2>
                {topFixtures.map((fixture) => (
                  <CompetitionMatchRow
                    key={fixture.id}
                    fixture={fixture}
                    locale={locale}
                    minute={fixture.minute}
                  />
                ))}
              </section>
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
