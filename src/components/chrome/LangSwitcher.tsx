'use client';

import { Suspense, useState, type MouseEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Globe } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { locales, type Locale } from '@/lib/i18n/config';
import { localeSwitchPath } from '@/lib/i18n/locale-switch-path';
import { isBotolaTrackerPath } from '@/lib/seo/botola-tracker-paths';
import { parseCompetitionPath } from '@/lib/seo/competition-canonical';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { usesLocalizedFootballRoute } from '@/lib/seo/regional-league-routes';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { parseHubPath } from '@/lib/team/hub-paths';

const labels: Record<Locale, string> = {
  fr: 'Français',
  en: 'English',
  ar: 'العربية',
};

function rememberLanguage(language: Locale) {
  document.cookie = `NEXT_LOCALE=${language}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
}

function LanguageLinksWithSearch({ render }: { render: (search: string) => ReactNode }) {
  const query = useSearchParams().toString();
  return render(query ? `?${query}` : '');
}

export function LangSwitcher({ inline = false }: { inline?: boolean }) {
  const t = useTranslations('nav');
  const locale = useLocale();
  const pathname = usePathname() || `/${locale}`;
  const router = useRouter();
  const [hash, setHash] = useState('');
  const rendererSlug = /^\/(?:ar|en|fr)\/league-view\/([^/]+)/.exec(pathname)?.[1];
  const competitionId =
    parseCompetitionPath(pathname)?.entry?.competitionId ??
    (rendererSlug ? resolveCompetitionEntry(rendererSlug)?.competitionId : undefined);
  const keepCompetitionSearch =
    competitionId != null &&
    (competitionId === LEAGUE_IDS.BOTOLA_PRO_1 || usesLocalizedFootballRoute(competitionId));
  const hub = parseHubPath(pathname);
  const keepSearch =
    (hub?.kind === 'club' && hub.tab === 'matches') ||
    keepCompetitionSearch ||
    isBotolaTrackerPath(pathname) ||
    pathname === '/ar/botola-tracker-preview' ||
    /^\/(?:ar|en|fr)\/tv-schedule$/.test(pathname);

  function select(event: MouseEvent<HTMLAnchorElement>, language: Locale, href: string) {
    rememberLanguage(language);
    const actual = localeSwitchPath(window.location, language);
    if (
      actual !== href &&
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey
    ) {
      event.preventDefault();
      router.push(actual);
    }
    event.currentTarget.closest('details')?.removeAttribute('open');
  }

  function links(search = '') {
    return locales.map((language) => {
      const href = localeSwitchPath({ pathname, search, hash }, language);
      return (
        <Link
          key={language}
          href={href}
          hrefLang={language}
          lang={language}
          prefetch={false}
          aria-current={language === locale ? 'page' : undefined}
          onClick={(event) => select(event, language, href)}
          className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent focus-visible:bg-accent aria-current:font-semibold"
        >
          <span className="w-5 uppercase text-xs text-text-tertiary" aria-hidden="true">
            {language}
          </span>
          {labels[language]}
        </Link>
      );
    });
  }

  return (
    <details
      className="relative"
      onToggle={(event) => {
        if (event.currentTarget.open) setHash(window.location.hash);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          event.currentTarget.removeAttribute('open');
        }
      }}
    >
      <summary
        className={cn(
          buttonVariants({ variant: 'ghost', size: 'sm' }),
          'cursor-pointer list-none [&::-webkit-details-marker]:hidden',
          inline && 'ms-auto flex w-fit',
        )}
        aria-label={t('language')}
      >
        <Globe className="size-4" aria-hidden="true" />
        <span className="uppercase text-xs font-semibold">{locale}</span>
      </summary>
      <nav
        aria-label={t('language')}
        className={cn(
          'mt-2 min-w-32 rounded-lg bg-popover p-1 text-popover-foreground',
          inline
            ? 'border border-border-subtle'
            : 'absolute end-0 z-50 shadow-md ring-1 ring-foreground/10',
        )}
        dir="ltr"
      >
        {keepSearch ? (
          <Suspense fallback={links()}>
            <LanguageLinksWithSearch render={links} />
          </Suspense>
        ) : (
          links()
        )}
      </nav>
    </details>
  );
}
