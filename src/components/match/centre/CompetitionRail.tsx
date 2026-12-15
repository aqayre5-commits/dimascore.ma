'use client';

import { playerHref } from '@/lib/seo/person-paths';
import { useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Globe, Search, UserRound, X } from 'lucide-react';
import { IntentLink } from '@/components/shared/IntentLink';
import { TeamMark } from '@/components/shared/TeamMark';
import { useFollows } from '@/hooks/useFollows';
import {
  matchesRailSearch,
  type CompetitionRailProps,
  type RailEntry,
  type RailGroup,
} from './competition-rail-data';
import './competition-rail.css';

export type { CompetitionRailProps } from './competition-rail-data';
export type CompetitionCategory = Extract<RailGroup['id'], 'leagues' | 'cups' | 'tournaments'>;

function normalisePath(path: string) {
  const [pathname] = path.split(/[?#]/, 1);
  const trimmed = pathname.replace(/\/+$/, '') || '/';
  try {
    return decodeURI(trimmed);
  } catch {
    return trimmed;
  }
}

function matchesDestination(path: string, href: string) {
  const destination = normalisePath(href);
  return path === destination || path.startsWith(destination + '/');
}

function currentDestination(entries: RailEntry[], path: string) {
  return entries.reduce<string | undefined>(
    (active, { href }) =>
      matchesDestination(path, href) && href.length > (active?.length ?? 0) ? href : active,
    undefined,
  );
}

function searchEntries(entries: RailEntry[], query: string) {
  return entries.filter(({ label, searchTerms }) =>
    matchesRailSearch(query, [label, ...searchTerms]),
  );
}

function CompetitionList({
  entries,
  currentHref,
  path,
  size = 24,
}: {
  entries: RailEntry[];
  currentHref?: string;
  path: string;
  size?: number;
}) {
  return (
    <ul>
      {entries.map((entry) => {
        const active = currentHref === entry.href;
        return (
          <li key={entry.href}>
            <IntentLink
              href={entry.href}
              className="competition-rail-row"
              data-current={active || undefined}
              data-competition-id={entry.id}
              aria-current={
                active ? (path === normalisePath(entry.href) ? 'page' : 'location') : undefined
              }
            >
              <TeamMark
                alt=""
                className={
                  entry.darkLogo
                    ? 'competition-rail-mark competition-rail-mark--light'
                    : 'competition-rail-mark'
                }
                src={entry.logo}
                name={entry.label}
                variant="competition"
                size={size}
              />
              {entry.darkLogo && (
                <TeamMark
                  alt=""
                  className="competition-rail-mark competition-rail-mark--dark"
                  src={entry.darkLogo}
                  name={entry.label}
                  variant="competition"
                  size={size}
                />
              )}
              <bdi>{entry.label}</bdi>
            </IntentLink>
          </li>
        );
      })}
    </ul>
  );
}

function RailSearch({
  query,
  onChange,
  inputRef,
  resultsId,
}: {
  query: string;
  onChange: (value: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  resultsId?: string;
}) {
  const t = useTranslations('matchCentre.rail');
  const label = t('findCompetition');

  return (
    <div className="competition-rail-search">
      <Search className="competition-rail-icon" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        aria-label={label}
        aria-controls={resultsId}
        placeholder={label}
        value={query}
        onChange={(event) => onChange(event.target.value)}
      />
      {query && (
        <button
          type="button"
          className="competition-rail-clear"
          aria-label={t('clearSearch')}
          onClick={() => {
            onChange('');
            inputRef.current?.focus({ preventScroll: true });
          }}
        >
          <X className="competition-rail-icon" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function CompetitionCategoryList({
  groups,
  category,
}: {
  groups: RailGroup[];
  category: CompetitionCategory;
}) {
  const t = useTranslations('matchCentre.rail');
  const path = normalisePath(usePathname());
  const searchInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const entries = groups.find(({ id }) => id === category)?.entries ?? [];
  const visible = query.trim() ? searchEntries(entries, query) : entries;

  return (
    <nav
      className="competition-rail"
      data-competition-rail
      data-rail-category={category}
      aria-label={t('group.' + category)}
    >
      <RailSearch query={query} onChange={setQuery} inputRef={searchInput} />
      {visible.length > 0 ? (
        <CompetitionList
          entries={visible}
          currentHref={currentDestination(entries, path)}
          path={path}
        />
      ) : (
        <p className="competition-rail-empty" role="status">
          {t('noCompetitions')}
        </p>
      )}
    </nav>
  );
}

export function CompetitionFavourites({ groups }: { groups: RailGroup[] }) {
  const t = useTranslations('matchCentre.rail');
  const path = normalisePath(usePathname());
  const locale = useLocale();
  const { followedComps, savedPlayers } = useFollows();
  const entries = groups.flatMap((group) => group.entries);
  const favourites = Array.from(followedComps, (competitionId) =>
    entries.find((entry) => entry.id === competitionId),
  ).filter((entry) => entry !== undefined);

  return (
    <nav className="competition-rail" data-competition-favourites aria-label={t('favourites')}>
      {favourites.length > 0 && (
        <section className="competition-rail-group">
          <h2 className="competition-rail-group-heading">{t('competitions')}</h2>
          <CompetitionList entries={favourites} path={path} />
        </section>
      )}
      {savedPlayers.length > 0 && (
        <section className="competition-rail-group">
          <h2 className="competition-rail-group-heading">{t('players')}</h2>
          <ul>
            {savedPlayers.map((player) => {
              const href = playerHref(locale, player.slug ?? String(player.id));
              return (
                <li key={player.id}>
                  <IntentLink
                    href={href}
                    className="competition-rail-row"
                    aria-current={path === normalisePath(href) ? 'page' : undefined}
                  >
                    <UserRound
                      className="competition-rail-icon justify-self-center"
                      aria-hidden="true"
                    />
                    <bdi>{player.n ?? t('playerById', { id: player.id })}</bdi>
                  </IntentLink>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {favourites.length === 0 && savedPlayers.length === 0 && (
        <p className="competition-rail-empty" role="status">
          {t('noFavourites')}
        </p>
      )}
    </nav>
  );
}

export function CompetitionRail({ openGroups, countriesHref }: CompetitionRailProps) {
  const t = useTranslations('matchCentre.rail');
  const path = normalisePath(usePathname());
  const id = useId();
  const [query, setQuery] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const hasQuery = query.trim().length > 0;
  const entries = openGroups.flatMap((group) => group.entries);
  const results = hasQuery ? searchEntries(entries, query) : [];
  const currentHref = currentDestination(entries, path);
  const resultsId = id + '-results';
  const searchMessage = results.length
    ? t('competitionResults', { count: results.length })
    : t('noCompetitions');

  useLayoutEffect(() => {
    const input = searchInput.current;
    const scroller = scroll.current;
    const field = input?.parentElement;
    if (!field || !scroller || document.activeElement !== input) return;

    // Search moves up when results are shown. Keep it visible after clearing, too.
    const bounds = field.getBoundingClientRect();
    const viewport = scroller.getBoundingClientRect();
    if (bounds.top < viewport.top + 4) {
      scroller.scrollTop -= viewport.top + 4 - bounds.top;
    } else if (bounds.bottom > viewport.bottom - 4) {
      scroller.scrollTop += bounds.bottom - viewport.bottom + 4;
    }
  }, [hasQuery]);

  function renderGroup(group: CompetitionRailProps['openGroups'][number]) {
    const headingId = id + '-heading-' + group.id;
    const label = group.id === 'popular' ? t('popular') : t('group.' + group.id);
    return (
      <section
        key={group.id}
        className="competition-rail-group"
        data-rail-section={group.id}
        aria-labelledby={headingId}
      >
        <h2 id={headingId} className="competition-rail-group-heading">
          {label}
        </h2>
        <CompetitionList entries={group.entries} currentHref={currentHref} path={path} size={22} />
      </section>
    );
  }

  return (
    <nav
      className="competition-rail"
      data-competition-rail
      data-open-competition-rail
      aria-label={t('navigation')}
    >
      <div ref={scroll} className="competition-rail-scroll">
        {!hasQuery && openGroups.slice(0, 2).map(renderGroup)}
        <RailSearch
          query={query}
          onChange={setQuery}
          inputRef={searchInput}
          resultsId={resultsId}
        />
        <span className="sr-only" role="status">
          {hasQuery ? searchMessage : ''}
        </span>
        <div id={resultsId} data-rail-search-results hidden={!hasQuery}>
          {hasQuery && (
            <>
              <p className="competition-rail-result-count" aria-hidden="true">
                {searchMessage}
              </p>
              {results.length > 0 && (
                <CompetitionList
                  entries={results}
                  currentHref={currentHref}
                  path={path}
                  size={22}
                />
              )}
            </>
          )}
        </div>
        {!hasQuery && openGroups.slice(2).map(renderGroup)}
      </div>
      <IntentLink
        href={countriesHref}
        className="competition-rail-directory"
        data-rail-country-directory
        aria-current={path === normalisePath(countriesHref) ? 'page' : undefined}
      >
        <Globe className="competition-rail-icon" aria-hidden="true" />
        <span>{t('countryDirectory')}</span>
      </IntentLink>
    </nav>
  );
}
