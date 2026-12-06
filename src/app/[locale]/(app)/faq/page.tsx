import type { Metadata } from 'next';
import Link from 'next/link';
import { setRequestLocale } from 'next-intl/server';
import { type Locale } from '@/lib/i18n/config';
import { SITE_PAGES_CONTENT } from '@/lib/constants/site-pages-content';
import { buildStaticPageMetadata } from '@/lib/seo/static-page-metadata';
import { SeoBreadcrumb } from '@/components/chrome/SeoBreadcrumb';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildGraph, buildWebPage, buildFaqPage, buildBreadcrumbList } from '@/lib/seo/jsonld';
import { BASE_URL } from '@/lib/constants/site';

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const content = SITE_PAGES_CONTENT[locale as Locale].faq;
  return buildStaticPageMetadata(locale as Locale, 'faq', content);
}

export default async function FaqPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { faq: content, contact } = SITE_PAGES_CONTENT[locale as Locale];

  return (
    <div data-fit-content className="mx-auto max-w-3xl px-4 py-6">
      <SeoBreadcrumb
        segments={[{ label: 'DimaScore', href: `/${locale}` }, { label: content.title }]}
        compact
        emitJsonLd={false}
      />
      <div className="mt-2">
        <h1 className="text-2xl font-bold text-text-primary">{content.title}</h1>
        <p className="mt-2 text-sm text-text-secondary">{content.description}</p>

        <dl className="mt-6 divide-y divide-border-subtle">
          {content.items.map((item, i) => (
            <div key={i} className="py-4">
              <dt className="text-base font-semibold text-text-primary">{item.q}</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-text-secondary">{item.a}</dd>
            </div>
          ))}
        </dl>
        <Link
          href={`/${locale}/contact`}
          className="mt-4 inline-block text-sm text-accent-azure hover:underline"
        >
          {contact.title}
        </Link>
      </div>

      <JsonLd
        graph={buildGraph(
          buildWebPage({
            url: `${BASE_URL}/${locale}/faq`,
            name: content.title,
            locale,
            baseUrl: BASE_URL,
            hasBreadcrumb: true,
          }),
          buildFaqPage(
            content.items.map((it) => ({ question: it.q, answer: it.a })),
            `${BASE_URL}/${locale}/faq`,
          ),
          buildBreadcrumbList(
            [{ label: 'DimaScore', href: `/${locale}` }, { label: content.title }],
            `${BASE_URL}/${locale}/faq`,
            BASE_URL,
          ),
        )}
      />
    </div>
  );
}
