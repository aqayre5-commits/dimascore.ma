'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLiveFixtures } from '@/hooks/useLiveFixtures';
import { useMounted } from '@/hooks/useMounted';
import { useRenderNow } from '@/hooks/useRenderNow';
import type { CountryDirectoryFixture, CountryDirectoryTeam } from '@/lib/directory/country';
import { countryFixturePhase, updatedCountryFixture } from '@/lib/directory/country-live';
import type { Locale } from '@/lib/i18n/config';
import {
  countryDirectoryHref,
  countryDirectorySelection,
  type CountryDirectorySelection,
  type CountryDirectoryStatus,
} from '@/lib/seo/country-directory-url';
import {
  CountryCompetitionLine,
  CountryDirectoryMatchCard,
  CountryMatchChevron,
  countryMatchLocale,
  type CountryBroadcastLabels,
} from './CountryMatchCard';
import './country-matches.css';

const TEXT = {
  en: {
    matches: 'Matches',
    upcoming: 'Upcoming',
    results: 'Results',
    live: 'Live',
    squads: 'All teams',
    dates: 'All dates',
    squadLabel: 'Filter by national team',
    dateLabel: 'Match date',
    noUpcoming: 'No upcoming fixtures for this selection.',
    noResults: 'No results are available for this selection.',
    noLive: 'No matches are live for this selection.',
    more: 'Show more matches',
    apply: 'Apply filters',
  },
  fr: {
    matches: 'Matchs',
    upcoming: 'À venir',
    results: 'Résultats',
    live: 'En direct',
    squads: 'Toutes les équipes',
    dates: 'Toutes les dates',
    squadLabel: 'Filtrer par sélection nationale',
    dateLabel: 'Date du match',
    noUpcoming: 'Aucun match à venir pour cette sélection.',
    noResults: 'Aucun résultat disponible pour cette sélection.',
    noLive: 'Aucun match en direct pour cette sélection.',
    more: 'Afficher plus de matchs',
    apply: 'Appliquer les filtres',
  },
  ar: {
    matches: 'المباريات',
    upcoming: 'القادمة',
    results: 'النتائج',
    live: 'مباشر',
    squads: 'كل الفرق',
    dates: 'كل التواريخ',
    squadLabel: 'تصفية حسب المنتخب',
    dateLabel: 'تاريخ المباراة',
    noUpcoming: 'لا توجد مباريات قادمة لهذا الاختيار.',
    noResults: 'لا توجد نتائج متاحة لهذا الاختيار.',
    noLive: 'لا توجد مباريات مباشرة لهذا الاختيار.',
    more: 'عرض المزيد من المباريات',
    apply: 'تطبيق الفلاتر',
  },
} as const;

const STATUS: CountryDirectoryStatus[] = ['upcoming', 'results', 'live'];
const PAGE_SIZE = 18;

function formatDay(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(countryMatchLocale[locale], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${value}T12:00:00Z`));
}

type CalendarGroup = { fixture: CountryDirectoryFixture; matches: CountryDirectoryFixture[] };

function groupDates(fixtures: CountryDirectoryFixture[]) {
  const dates = new Map<string, Map<string, CalendarGroup>>();
  for (const fixture of fixtures) {
    const day = fixture.localDay;
    const groups = dates.get(day) ?? new Map<string, CalendarGroup>();
    const key = `${fixture.competitionId}:${fixture.seasonYear}:${fixture.round ?? ''}`;
    const group = groups.get(key) ?? { fixture, matches: [] };
    group.matches.push(fixture);
    groups.set(key, group);
    dates.set(day, groups);
  }
  return dates;
}

function statusOrder(
  a: CountryDirectoryFixture,
  b: CountryDirectoryFixture,
  status: CountryDirectoryStatus,
) {
  const chronological = a.kickoffAt.getTime() - b.kickoffAt.getTime();
  return (status === 'results' ? -chronological : chronological) || a.id - b.id;
}

function selectionFromSearch(query: Pick<URLSearchParams, 'getAll'>): CountryDirectorySelection {
  function single(key: 'tab' | 'squad' | 'day') {
    const values = query.getAll(key);
    return values.length === 1 ? values[0] : undefined;
  }
  return countryDirectorySelection({
    tab: single('tab'),
    squad: single('squad'),
    day: single('day'),
  });
}

export function CountryMatches({
  locale,
  fixtures,
  squads,
  initialSelection,
  now: serverNow,
  basePath,
  timeZoneLabel,
  broadcastLabels,
}: {
  locale: Locale;
  fixtures: CountryDirectoryFixture[];
  squads: CountryDirectoryTeam[];
  initialSelection: CountryDirectorySelection;
  now: number;
  basePath: string;
  timeZoneLabel: string;
  broadcastLabels: CountryBroadcastLabels;
}) {
  const text = TEXT[locale];
  const query = useSearchParams();
  const router = useRouter();
  const {
    status,
    squad: requestedSquad,
    day,
  } = query ? selectionFromSearch(query) : initialSelection;
  const squad = squads.some((team) => team.id === requestedSquad) ? requestedSquad : undefined;
  const selection = { status, squad, day };
  const nowMs = useRenderNow(serverNow);
  const patches = useLiveFixtures();
  const mounted = useMounted();
  const available = useMemo(() => {
    const rows = mounted
      ? fixtures.map((fixture) => updatedCountryFixture(fixture, patches.get(fixture.id)))
      : fixtures;
    return rows
      .filter(
        (fixture) =>
          (squad == null || fixture.squadIds.includes(squad)) &&
          countryFixturePhase(fixture, nowMs) === status,
      )
      .sort((a, b) => statusOrder(a, b, status));
  }, [fixtures, mounted, patches, nowMs, squad, status]);
  const dates = [...new Set(available.map((fixture) => fixture.localDay))];
  if (day && !dates.includes(day)) dates.push(day);
  const visible = day ? available.filter((fixture) => fixture.localDay === day) : available;
  const href = countryDirectoryHref(basePath, 'matches', selection);
  const [pages, setPages] = useState({ href, count: 1 });
  const limit = (pages.href === href ? pages.count : 1) * PAGE_SIZE;
  const byDate = groupDates(visible.slice(0, limit));
  const teams = new Map(squads.map((team) => [team.id, team.name]));

  function navigate(update: (current: CountryDirectorySelection) => CountryDirectorySelection) {
    // Native history commits the URL before React paints the corresponding controls.
    const current = selectionFromSearch(new URLSearchParams(window.location.search));
    const next = update(current);
    const nextHref = countryDirectoryHref(basePath, 'matches', next);
    if (nextHref === window.location.pathname + window.location.search) return;
    if (next.day !== current.day) {
      router.push(nextHref, { scroll: false });
    } else {
      window.history.pushState(null, '', nextHref);
    }
  }

  function squadLabel(group: CalendarGroup) {
    const ids = new Set(group.matches.flatMap((fixture) => fixture.squadIds));
    const id = ids.values().next().value;
    return ids.size === 1 && id != null ? teams.get(id) : undefined;
  }

  return (
    <section className="country-calendar" aria-labelledby="country-matches-title">
      <h2 id="country-matches-title">{text.matches}</h2>
      <p className="country-calendar-local">{timeZoneLabel}</p>

      <form className="country-calendar-filters" action={basePath} method="get">
        <input type="hidden" name="view" value="matches" />
        {status !== 'upcoming' && <input type="hidden" name="tab" value={status} />}
        <div className="country-status" role="group" aria-label={text.matches}>
          {STATUS.map((phase) => (
            <Link
              key={phase}
              href={countryDirectoryHref(
                basePath,
                'matches',
                phase === status ? selection : { status: phase, squad },
              )}
              prefetch={false}
              scroll={false}
              aria-current={phase === status ? 'true' : undefined}
              onNavigate={(event) => {
                event.preventDefault();
                navigate((current) =>
                  current.status === phase
                    ? current
                    : { ...current, status: phase, day: undefined },
                );
              }}
            >
              {text[phase]}
            </Link>
          ))}
        </div>
        <select
          className="country-select"
          id="country-squad-filter"
          name="squad"
          aria-label={text.squadLabel}
          value={squad ?? ''}
          onChange={(event) =>
            navigate((current) => ({
              ...current,
              day: undefined,
              squad: event.currentTarget.value ? Number(event.currentTarget.value) : undefined,
            }))
          }
        >
          <option value="">{text.squads}</option>
          {squads.map((team) => (
            <option value={team.id} key={team.id}>
              {team.name}
            </option>
          ))}
        </select>
        <select
          className="country-select"
          id="country-date-filter"
          name="day"
          aria-label={text.dateLabel}
          value={day ?? ''}
          onChange={(event) =>
            navigate((current) => ({ ...current, day: event.currentTarget.value || undefined }))
          }
        >
          <option value="">{text.dates}</option>
          {dates.map((value) => (
            <option value={value} key={value}>
              {formatDay(value, locale)}
            </option>
          ))}
        </select>
        <noscript>
          <button type="submit">{text.apply}</button>
        </noscript>
      </form>

      {byDate.size ? (
        [...byDate].map(([value, groups]) => (
          <section className="country-calendar-day" key={value}>
            <h3>
              <time dateTime={value}>{formatDay(value, locale)}</time>
            </h3>
            {[...groups].map(([key, group]) => (
              <div className="country-calendar-group" key={key}>
                <CountryCompetitionLine
                  fixture={group.fixture}
                  locale={locale}
                  squadLabel={squadLabel(group)}
                />
                {group.matches.map((fixture) => (
                  <CountryDirectoryMatchCard
                    key={fixture.id}
                    fixture={fixture}
                    locale={locale}
                    broadcastLabels={broadcastLabels}
                  />
                ))}
              </div>
            ))}
          </section>
        ))
      ) : (
        <div className="country-calendar-empty">
          <p>
            {status === 'results'
              ? text.noResults
              : status === 'live'
                ? text.noLive
                : text.noUpcoming}
          </p>
          {status !== 'results' && (
            <Link
              href={countryDirectoryHref(basePath, 'matches', { status: 'results', squad })}
              prefetch={false}
              scroll={false}
            >
              {text.results} <CountryMatchChevron />
            </Link>
          )}
        </div>
      )}
      {visible.length > limit && (
        <button
          className="country-more-matches"
          type="button"
          onClick={() => setPages({ href, count: limit / PAGE_SIZE + 1 })}
        >
          {text.more}
        </button>
      )}
    </section>
  );
}
