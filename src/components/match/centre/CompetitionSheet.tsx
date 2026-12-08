'use client';

import { Suspense, use, useEffect, useId, useRef, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { X } from 'lucide-react';
import type { Locale } from '@/lib/i18n/config';
import { lionsAbroadPath } from '@/lib/seo/country-directory-url';
import { tvScheduleHref } from '@/lib/tv-schedule/paths';
import { NavigationTeamList } from '@/components/chrome/NavigationTeamList';
import {
  browserSections,
  type BrowserSection,
  type NavigationFlyout,
} from '@/components/chrome/site-navigation';
import {
  CompetitionCategoryList,
  CompetitionFavourites,
  CompetitionRail,
  type CompetitionRailProps,
} from './CompetitionRail';
import { mcFont } from './font';

interface CompetitionSheetProps {
  section: BrowserSection;
  flyout: NavigationFlyout | null;
  panelRef: RefObject<HTMLDialogElement | null>;
  onSectionChange: (section: BrowserSection) => void;
  onClose: (restoreFocus: boolean) => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  rail: Promise<CompetitionRailProps>;
}

function CompetitionBrowseContent({
  rail,
  section,
}: {
  rail: Promise<CompetitionRailProps>;
  section: Exclude<BrowserSection, 'teams' | 'nationalTeams'>;
}) {
  const data = use(rail);
  if (section === 'competitions') return <CompetitionRail {...data} />;
  if (section === 'favourites') return <CompetitionFavourites groups={data.groups} />;
  return <CompetitionCategoryList key={section} groups={data.groups} category={section} />;
}

export function CompetitionSheet({
  section,
  flyout,
  panelRef,
  onSectionChange,
  onClose,
  onPointerEnter,
  onPointerLeave,
  rail,
}: CompetitionSheetProps) {
  const t = useTranslations('topbar');
  const locale = useLocale();
  const tRail = useTranslations('matchCentre.rail');
  const selectRef = useRef<HTMLSelectElement>(null);
  const titleId = useId();
  const modal = !flyout;
  const focusFlyout = flyout?.focus === true;

  useEffect(() => {
    if (modal && panelRef.current && !panelRef.current.open) panelRef.current.showModal();
  }, [modal, panelRef]);

  useEffect(() => {
    if (focusFlyout) selectRef.current?.focus({ preventScroll: true });
  }, [focusFlyout]);

  useEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0;
  }, [panelRef, section]);

  function close() {
    if (modal) panelRef.current?.close();
    else onClose(true);
  }

  return createPortal(
    <dialog
      ref={panelRef}
      open={flyout ? true : undefined}
      data-navigation-flyout={flyout ? '' : undefined}
      data-full-competition-rail={section === 'competitions' ? '' : undefined}
      className={`mc-sheet ${flyout ? 'ds-navigation-flyout' : 'ds-navigation-sheet'} ${mcFont.variable}`}
      style={
        flyout ? ({ '--navigation-anchor': `${flyout.anchor}px` } as CSSProperties) : undefined
      }
      aria-labelledby={titleId}
      onPointerEnter={flyout ? onPointerEnter : undefined}
      onPointerLeave={flyout ? onPointerLeave : undefined}
      onClose={(event) => {
        if (event.target === event.currentTarget) onClose(true);
      }}
      onClick={(event) => {
        if (modal && event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className="competition-sheet-header">
        <h2 id={titleId} className="sr-only">
          {t('browse')}
        </h2>
        <select
          ref={selectRef}
          className="ds-navigation-section"
          aria-label={t('browseSection')}
          value={section}
          onChange={(event) => {
            const next = browserSections.find((item) => item === event.currentTarget.value);
            if (next) onSectionChange(next);
          }}
        >
          {browserSections.map((item) => (
            <option key={item} value={item}>
              {t(item === 'competitions' ? 'allCompetitions' : item)}
            </option>
          ))}
        </select>
        <button type="button" aria-label={tRail('close')} onClick={close}>
          <X size={22} aria-hidden="true" />
        </button>
      </div>
      <div
        className="competition-sheet-body"
        onClick={(event) => {
          if (
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          if (event.target instanceof Element && event.target.closest('a[href]')) {
            if (modal) panelRef.current?.close();
            else onClose(false);
          }
        }}
      >
        {modal && (
          <div className="flex flex-wrap gap-x-4 gap-y-2 border-b border-border-subtle px-4 py-3 text-sm font-semibold text-text-primary">
            <Link href={`/${locale}/tournaments`} className="hover:underline">
              {t('tournaments')}
            </Link>
            <Link href={lionsAbroadPath(locale as Locale)} className="hover:underline">
              {t('lionsAbroad')}
            </Link>
            <Link
              href={tvScheduleHref(locale as Locale)}
              className="hover:underline"
              prefetch={false}
            >
              {t('tvSchedule')}
            </Link>
          </div>
        )}
        {section === 'teams' || section === 'nationalTeams' ? (
          <NavigationTeamList key={section} national={section === 'nationalTeams'} />
        ) : (
          <Suspense>
            <CompetitionBrowseContent rail={rail} section={section} />
          </Suspense>
        )}
      </div>
    </dialog>,
    flyout?.host ?? document.body,
  );
}
