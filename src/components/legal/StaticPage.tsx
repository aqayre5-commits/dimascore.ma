import type { ReactNode } from 'react';
import { SeoBreadcrumb } from '@/components/chrome/SeoBreadcrumb';
import { JsonLd } from '@/components/seo/JsonLd';
import { BASE_URL } from '@/lib/constants/site';
import type { StaticPageContent } from '@/lib/constants/site-pages-content';
import type { Locale } from '@/lib/i18n/config';
import { buildBreadcrumbList, buildGraph, buildWebPage, organizationId } from '@/lib/seo/jsonld';
import { INTL_LOCALE } from '@/lib/utils/date';
import { cn } from '@/lib/utils';

const LAST_UPDATED_LABEL: Record<Locale, string> = {
  fr: 'Dernière mise à jour',
  en: 'Last updated',
  ar: 'آخر تحديث',
};

/**
 * Shared presentational shell for the static footer pages (legal, privacy, about,
 * contact). Renders a compact breadcrumb, the title/description and the prose
 * sections. The optional children slot is appended after the sections (e.g. the
 * contact page's mailto button). `lastUpdated` renders a localized effective-date
 * line under the description — pass it for legal/utility pages only.
 */
export function StaticPage({
  content,
  locale,
  lastUpdated,
  titleIcon,
  children,
  slug,
}: {
  content: StaticPageContent;
  locale: Locale;
  lastUpdated?: Date;
  titleIcon?: ReactNode;
  children?: ReactNode;
  slug?: 'contact' | 'cookies' | 'legal' | 'privacy' | 'terms';
}) {
  const breadcrumbs = [{ label: 'DimaScore', href: `/${locale}` }, { label: content.title }];
  const url = slug ? `${BASE_URL}/${locale}/${slug}` : null;
  return (
    <div data-fit-content className="mx-auto max-w-3xl px-4 py-6">
      <SeoBreadcrumb segments={breadcrumbs} compact emitJsonLd={!url} />
      {url && (
        <JsonLd
          graph={buildGraph(
            {
              ...buildWebPage({
                url,
                name: content.title,
                locale,
                baseUrl: BASE_URL,
                type: slug === 'contact' ? 'ContactPage' : 'WebPage',
                hasBreadcrumb: true,
                about: { '@id': organizationId(BASE_URL) },
              }),
              description: content.description,
            },
            buildBreadcrumbList(breadcrumbs, url, BASE_URL),
          )}
        />
      )}
      <article className="mt-2">
        <h1
          className={cn(
            'text-2xl font-bold text-text-primary',
            titleIcon && 'flex items-center gap-3',
          )}
        >
          {titleIcon}
          {content.title}
        </h1>
        <p className="mt-2 text-sm text-text-secondary">{content.description}</p>
        {lastUpdated && (
          <p className="mt-1 text-xs text-text-tertiary">
            {LAST_UPDATED_LABEL[locale]}:{' '}
            {new Intl.DateTimeFormat(INTL_LOCALE[locale], {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            }).format(lastUpdated)}
          </p>
        )}

        <div className="mt-6 space-y-6">
          {content.sections.map((section, i) => (
            <section key={i}>
              <h2 className="text-base font-semibold text-text-primary">{section.heading}</h2>
              <div className="mt-2 space-y-2">
                {section.body.map((paragraph, j) => (
                  <p key={j} className="text-sm leading-relaxed text-text-secondary">
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>

        {children}
      </article>
    </div>
  );
}
