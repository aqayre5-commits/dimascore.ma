'use client';

import type { KeyboardEvent } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Locale } from '@/lib/i18n/config';
import type { CompetitionTabHashes } from '@/lib/competitions/league-navigation';

type ContentTab = keyof CompetitionTabHashes;
type LeagueTab = ContentTab | 'tracker';

export function LeagueNavigation({
  locale,
  name,
  hashes,
  active,
  includeTeams,
  trackerHref,
  leagueHref = '',
  sectionHrefs,
  selectOverviewInPlace = false,
  onSelect,
}: {
  locale: Locale;
  name: string;
  hashes: CompetitionTabHashes;
  active: LeagueTab;
  includeTeams: boolean;
  trackerHref?: string;
  leagueHref?: string;
  sectionHrefs?: Partial<Record<ContentTab, string>>;
  selectOverviewInPlace?: boolean;
  onSelect?: (tab: ContentTab) => void;
}) {
  const t = useTranslations('leaguePage');
  const teams = useTranslations('chrome')('teams');
  const tracker = useTranslations('standingsTracker')('tab');
  const tabs: { key: LeagueTab; href: string; label: string }[] = [
    {
      key: 'overview',
      href: sectionHrefs?.overview ?? `${leagueHref}#${hashes.overview}`,
      label: t('overviewTab'),
    },
    {
      key: 'fixtures',
      href: sectionHrefs?.fixtures ?? `${leagueHref}#${hashes.fixtures}`,
      label: t('viewFixtures'),
    },
    {
      key: 'standings',
      href: sectionHrefs?.standings ?? `${leagueHref}#${hashes.standings}`,
      label: t('tableTab'),
    },
  ];
  if (trackerHref) tabs.push({ key: 'tracker', href: trackerHref, label: tracker });
  tabs.push({
    key: 'stats',
    href: sectionHrefs?.stats ?? `${leagueHref}#${hashes.stats}`,
    label: t('stats'),
  });
  if (includeTeams)
    tabs.push({ key: 'teams', href: `${leagueHref}#${hashes.teams}`, label: teams });

  function canSelectInPlace(key: ContentTab) {
    return !sectionHrefs?.[key] || (key === 'overview' && selectOverviewInPlace);
  }

  function onTabKey(e: KeyboardEvent<HTMLAnchorElement>, index: number) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const direction = locale === 'ar' ? -1 : 1;
    const step = e.key === 'ArrowRight' ? direction : -direction;
    const next = tabs[(index + step + tabs.length) % tabs.length];
    e.preventDefault();
    if (next.key !== 'tracker' && canSelectInPlace(next.key)) onSelect?.(next.key);
    e.currentTarget.parentElement
      ?.querySelector<HTMLAnchorElement>(`[data-pl-tab="${next.key}"]`)
      ?.focus();
  }

  return (
    <nav className="pl-tabs" aria-label={name}>
      {tabs.map((tab, index) => (
        <Link
          key={tab.key}
          href={tab.href}
          prefetch={false}
          scroll={false}
          className="pl-tab"
          data-pl-tab={tab.key}
          aria-current={active === tab.key ? 'page' : undefined}
          onClick={(e) => {
            if (
              !onSelect ||
              tab.key === 'tracker' ||
              !canSelectInPlace(tab.key) ||
              e.ctrlKey ||
              e.metaKey ||
              e.shiftKey ||
              e.altKey
            )
              return;
            e.preventDefault();
            onSelect(tab.key);
          }}
          onKeyDown={(e) => onTabKey(e, index)}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
