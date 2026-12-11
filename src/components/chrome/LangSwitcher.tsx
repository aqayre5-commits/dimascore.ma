'use client';

import { Suspense, type MouseEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Globe } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { locales, type Locale } from '@/lib/i18n/config';
import { localeSwitchPath } from '@/lib/i18n/locale-switch-path';
import { isBotolaTrackerPath } from '@/lib/seo/botola-tracker-paths';

const labels: Record<Locale, string> = {
  fr: 'Français',
  en: 'English',
  ar: 'العربية',
};

function rememberLanguage(language: Locale) {
  document.cookie = `NEXT_LOCALE=${language}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
}

function TrackerLanguageLinks({ render }: { render: (search: string) => ReactNode }) {
  const query = useSearchParams().toString();
  return render(query ? `?${query}` : '');
}

export function LangSwitcher() {
  const t = useTranslations('nav');
  const locale = useLocale();
  const pathname = usePathname() || `/${locale}`;
  const router = useRouter();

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
      const href = localeSwitchPath({ pathname, search, hash: '' }, language);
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
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          event.currentTarget.removeAttribute('open');
        }
      }}
    >
      <summary
        className={`${buttonVariants({ variant: 'ghost', size: 'sm' })} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
        aria-label={t('language')}
      >
        <Globe className="size-4" aria-hidden="true" />
        <span className="uppercase text-xs font-semibold">{locale}</span>
      </summary>
      <nav
        aria-label={t('language')}
        className="absolute end-0 z-50 mt-2 min-w-32 rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
        dir="ltr"
      >
        {isBotolaTrackerPath(pathname) || pathname === '/ar/botola-tracker-preview' ? (
          <Suspense fallback={links()}>
            <TrackerLanguageLinks render={links} />
          </Suspense>
        ) : (
          links()
        )}
      </nav>
    </details>
  );
}
