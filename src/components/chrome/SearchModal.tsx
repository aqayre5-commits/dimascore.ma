'use client';

import { playerHref } from '@/lib/seo/person-paths';

import { teamHref } from '@/lib/team/hub-paths';
import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SearchResults } from '@/lib/db/queries/search';
import { buildCompetitionHrefById } from '@/lib/constants/competitions-mega-menu';
import type { Locale } from '@/lib/i18n/config';
import { Flag } from '@/components/shared/Flag';
import { arabicCompetitionName, arabicTeamName } from '@/lib/i18n/localized-names';
import { PlayerPhoto } from '@/components/shared/PlayerPhoto';
import { CompetitionLogo } from '@/components/shared/Logo';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function SearchModal({ open, onClose }: SearchModalProps) {
  const t = useTranslations('search');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  // Reset state on open change (render-time pattern, no effect)
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setQuery('');
      setResults(null);
      setLoading(false);
      setSearchError(false);
      setActiveIndex(-1);
    }
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) {
      dialog.showModal();
      inputRef.current?.focus();
    }
  }, [open]);

  const searchTerm = query.trim();
  useEffect(() => {
    if (!open || searchTerm.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/v1/search?q=${encodeURIComponent(searchTerm)}&limit=5`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Search unavailable');
        const data: SearchResults = await res.json();
        if (!controller.signal.aborted) {
          setResults(data);
          setActiveIndex(-1);
        }
      } catch {
        if (!controller.signal.aborted) setSearchError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, searchTerm]);

  function handleInputChange(value: string) {
    setQuery(value);
    if (value.trim() === searchTerm) return;
    setResults(null);
    setSearchError(false);
    setActiveIndex(-1);
    setLoading(value.trim().length >= 2);
  }

  // Build flat list for keyboard nav
  const flatItems: { href: string; label: string }[] = [];
  if (results) {
    for (const team of results.teams) {
      const name =
        arabicTeamName(team, locale) ?? team.name[locale] ?? team.name['en'] ?? team.code ?? '—';
      flatItems.push({ href: teamHref(locale, team), label: name });
    }
    for (const player of results.players) {
      const name =
        player.name[locale] ??
        player.name['en'] ??
        [player.firstname, player.lastname].filter(Boolean).join(' ') ??
        '—';
      flatItems.push({ href: playerHref(locale, player.slug), label: name });
    }
    for (const comp of results.competitions) {
      // Canonical URL by id; skip competitions with no real page (must match the render below
      // exactly so keyboard-nav indices stay aligned with the rendered rows).
      const href = buildCompetitionHrefById(comp.id, locale as Locale);
      if (!href) continue;
      const name =
        arabicCompetitionName(comp, locale) ?? comp.name[locale] ?? comp.name['en'] ?? '—';
      flatItems.push({ href, label: name });
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, flatItems.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, -1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && flatItems[activeIndex]) {
      e.preventDefault();
      navigate(flatItems[activeIndex].href);
    }
  }

  function navigate(href: string) {
    dialogRef.current?.close();
    router.push(href);
  }

  if (!open) return null;

  const hasResults =
    results &&
    (results.teams.length > 0 || results.players.length > 0 || results.competitions.length > 0);
  const showNoResults = results && !hasResults && query.trim().length >= 2 && !loading;

  let flatIdx = 0;

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-label={t('trigger')}
      className="fixed inset-x-0 top-[15vh] bottom-auto mx-auto mt-0 w-[calc(100%-1.5rem)] max-w-lg rounded-xl border border-border-subtle bg-bg-canvas p-0 shadow-2xl backdrop:bg-black/50"
      onClose={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialogRef.current?.close();
      }}
    >
      <div>
        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-border-subtle px-4 py-3">
          <Search className="size-5 shrink-0 text-text-tertiary" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t('placeholder')}
            aria-label={t('placeholder')}
            className="min-w-0 flex-1 rounded-sm bg-transparent text-base text-text-primary placeholder:text-text-tertiary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-azure"
          />
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={t('close')}
            className="grid size-11 shrink-0 place-items-center rounded-md text-text-tertiary hover:text-text-secondary focus-visible:outline-2 focus-visible:outline-accent-azure"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Results */}
        {searchError && !loading && (
          <div className="px-4 py-6 text-center">
            <p className="text-sm text-text-secondary">{t('unavailable')}</p>
          </div>
        )}
        {loading && (
          <div className="px-4 py-6 text-center">
            <p className="text-sm text-text-tertiary">{t('searching')}</p>
          </div>
        )}

        {showNoResults && (
          <div className="px-4 py-6 text-center">
            <p className="text-sm text-text-tertiary">{t('noResults')}</p>
          </div>
        )}

        {hasResults && (
          <div className="max-h-[50vh] overflow-y-auto py-2">
            {/* Teams */}
            {results.teams.length > 0 && (
              <ResultGroup label={t('teams')}>
                {results.teams.map((team) => {
                  const idx = flatIdx++;
                  const name =
                    arabicTeamName(team, locale) ??
                    team.name[locale] ??
                    team.name['en'] ??
                    team.code ??
                    '—';
                  return (
                    <ResultRow
                      key={`team-${team.id}`}
                      active={idx === activeIndex}
                      onClick={() => navigate(teamHref(locale, team))}
                    >
                      <Flag
                        countryCode={team?.countryCode}
                        logoUrl={team?.logoUrl}
                        isNational={team?.isNational}
                        size={24}
                        label={name}
                      />
                      <span className="text-sm font-medium text-text-primary">{name}</span>
                      {team.countryCode && (
                        <span className="text-xs text-text-tertiary">{team.countryCode}</span>
                      )}
                    </ResultRow>
                  );
                })}
              </ResultGroup>
            )}

            {/* Players */}
            {results.players.length > 0 && (
              <ResultGroup label={t('players')}>
                {results.players.map((player) => {
                  const idx = flatIdx++;
                  const name =
                    player.name[locale] ??
                    player.name['en'] ??
                    [player.firstname, player.lastname].filter(Boolean).join(' ') ??
                    '—';
                  const teamName = player.currentTeamName
                    ? (player.currentTeamName[locale] ?? player.currentTeamName['en'] ?? '')
                    : '';
                  return (
                    <ResultRow
                      key={`player-${player.id}`}
                      active={idx === activeIndex}
                      onClick={() => navigate(playerHref(locale, player.slug))}
                    >
                      <PlayerPhoto
                        src={player.photoUrl}
                        name={name}
                        firstname={player.firstname}
                        lastname={player.lastname}
                        size={24}
                        className="size-6 rounded-full object-cover"
                      />
                      <span className="text-sm font-medium text-text-primary">{name}</span>
                      {teamName && <span className="text-xs text-text-tertiary">{teamName}</span>}
                    </ResultRow>
                  );
                })}
              </ResultGroup>
            )}

            {/* Competitions */}
            {results.competitions.length > 0 && (
              <ResultGroup label={t('competitions')}>
                {results.competitions.map((comp) => {
                  // Skip uncovered comps (no page) before consuming a flat index, so this stays
                  // aligned with the keyboard-nav list above.
                  const href = buildCompetitionHrefById(comp.id, locale as Locale);
                  if (!href) return null;
                  const idx = flatIdx++;
                  const name =
                    arabicCompetitionName(comp, locale) ??
                    comp.name[locale] ??
                    comp.name['en'] ??
                    '—';
                  return (
                    <ResultRow
                      key={`comp-${comp.id}`}
                      active={idx === activeIndex}
                      onClick={() => navigate(href)}
                    >
                      <CompetitionLogo
                        src={comp.logoUrl}
                        name={name}
                        size={24}
                        className="size-6 object-contain"
                      />
                      <span className="text-sm font-medium text-text-primary">{name}</span>
                    </ResultRow>
                  );
                })}
              </ResultGroup>
            )}
          </div>
        )}
      </div>
    </dialog>,
    document.body,
  );
}

function ResultGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="px-2 py-1">
      <p className="px-2 py-1 text-xs font-medium uppercase text-text-tertiary">{label}</p>
      {children}
    </div>
  );
}

function ResultRow({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 rounded-lg px-2 py-2 text-start transition-colors',
        active ? 'bg-bg-surface-2' : 'hover:bg-bg-surface-2',
      )}
    >
      {children}
    </button>
  );
}
