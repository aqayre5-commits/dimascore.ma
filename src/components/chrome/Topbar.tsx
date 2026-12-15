'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { ChevronDown, Search, Star } from 'lucide-react';
import { useState } from 'react';
import { IntentLink } from '@/components/shared/IntentLink';
import type { Locale } from '@/lib/i18n/config';
import { isCountryDirectoryPath, lionsAbroadPath } from '@/lib/seo/country-directory-url';
import { tvScheduleHref } from '@/lib/tv-schedule/paths';
import { BrandLink } from './BrandLink';
import { DesktopLangSwitcher } from './DesktopLangSwitcher';
import { SettingsSheet } from './SettingsSheet';
import { ThemeToggle } from './ThemeToggle';
import { navigationSection, primarySections, useSiteNavigation } from './site-navigation';
import './topbar.css';

const SearchModal = dynamic(() => import('./SearchModal').then((module) => module.SearchModal), {
  ssr: false,
});

export function Topbar() {
  const t = useTranslations('topbar');
  const tSearch = useTranslations('search');
  const locale = useLocale();
  const pathname = usePathname();
  const { section, open, openFlyout, deferFlyoutClose } = useSiteNavigation();
  const intent = isCountryDirectoryPath(pathname);
  const DestinationLink = intent ? IntentLink : Link;
  const home = pathname === `/${locale}` || pathname === `/${locale}/`;
  const lionsHref = lionsAbroadPath(locale as Locale);
  const tvHref = tvScheduleHref(locale as Locale);
  const tvSchedule = pathname === tvHref;
  const [searchOpen, setSearchOpen] = useState(false);
  const tournamentsHref = `/${locale}/tournaments`;
  const currentSection = navigationSection(pathname);

  return (
    <nav data-app-topbar className="ds-topbar" aria-label={t('mainNav')}>
      <div className="ds-public-topbar">
        <BrandLink locale={locale} placement="header" intent={intent} />

        <div className="ds-topbar-links">
          <DestinationLink
            href={`/${locale}`}
            className="ds-topbar-link"
            aria-current={home ? 'page' : undefined}
          >
            {t('home')}
          </DestinationLink>
          {primarySections.map((item) =>
            item === 'tournaments' ? (
              <DestinationLink
                key={item}
                href={tournamentsHref}
                className="ds-topbar-link"
                aria-current={pathname === tournamentsHref ? 'page' : undefined}
              >
                {t(item)}
              </DestinationLink>
            ) : (
              <button
                key={item}
                type="button"
                className="ds-topbar-link"
                aria-haspopup="dialog"
                aria-expanded={section === item}
                aria-current={!section && item === currentSection ? 'location' : undefined}
                onPointerEnter={(event) => {
                  if (event.pointerType === 'mouse') openFlyout(item, event.currentTarget, false);
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === 'mouse') deferFlyoutClose();
                }}
                onClick={(event) => openFlyout(item, event.currentTarget, true)}
              >
                {t(item)}
              </button>
            ),
          )}
          <DestinationLink
            href={lionsHref}
            className="ds-topbar-link"
            aria-current={pathname === lionsHref ? 'page' : undefined}
          >
            {t('lionsAbroad')}
          </DestinationLink>
          <Link
            href={tvHref}
            prefetch={false}
            className="ds-topbar-link ds-topbar-link--tv"
            aria-current={tvSchedule ? 'page' : undefined}
          >
            {t('tvSchedule')}
          </Link>
        </div>

        <div className="ds-topbar-mobile">
          <button
            type="button"
            className="ds-topbar-mobile-button ds-topbar-browser-trigger"
            aria-haspopup="dialog"
            aria-expanded={section === 'competitions'}
            onClick={(event) => open('competitions', event.currentTarget)}
          >
            {t('browse')}
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="ds-topbar-mobile-button"
            aria-label={t('favourites')}
            aria-haspopup="dialog"
            aria-expanded={section === 'favourites'}
            onClick={(event) => open('favourites', event.currentTarget)}
          >
            <Star size={20} aria-hidden="true" />
          </button>
          <SettingsSheet className="ds-topbar-mobile-button" />
        </div>

        <div
          className={tvSchedule ? 'ds-topbar-actions ds-topbar-actions--tv' : 'ds-topbar-actions'}
        >
          {tvSchedule ? (
            <div className="ds-topbar-action">
              <button
                type="button"
                className="ds-topbar-search"
                aria-label={tSearch('trigger')}
                aria-haspopup="dialog"
                onClick={() => setSearchOpen(true)}
              >
                <Search size={18} aria-hidden="true" />
              </button>
            </div>
          ) : null}
          <div className="ds-topbar-action">
            <DesktopLangSwitcher />
          </div>
          <div className="ds-topbar-action">
            <ThemeToggle />
          </div>
        </div>
      </div>
      {tvSchedule && searchOpen ? <SearchModal open onClose={() => setSearchOpen(false)} /> : null}
    </nav>
  );
}
