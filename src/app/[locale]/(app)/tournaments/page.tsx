import type { Metadata } from 'next';
import Link from 'next/link';
import { cacheLife } from 'next/cache';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { sql } from 'drizzle-orm';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SeoBreadcrumb } from '@/components/chrome/SeoBreadcrumb';
import { JsonLd } from '@/components/seo/JsonLd';
import { editionYearLabel } from '@/lib/competitions/group-stage';
import { orderRailCompetitions, railGroupOf } from '@/lib/constants/competition-directory';
import { ALL_ENTRIES, buildCompetitionHref } from '@/lib/constants/competitions-mega-menu';
import { findEditionYearBySlug } from '@/lib/constants/cup-content';
import { BASE_URL } from '@/lib/constants/site';
import { db } from '@/lib/db/client';
import { type Locale } from '@/lib/i18n/config';
import { requireLocale } from '@/lib/i18n/require-locale';
import { indexableCompetitionEditions } from '@/lib/seo/competition-season-indexability';
import { buildDirectoryPageGraph } from '@/lib/seo/directory-jsonld';
import { webPageId } from '@/lib/seo/jsonld';
import { buildStaticPageMetadata } from '@/lib/seo/static-page-metadata';

interface PageProps {
  params: Promise<{ locale: string }>;
}

const GROUPS = ['africa', 'international', 'qualifiers'] as const;
type Group = (typeof GROUPS)[number];

const TOURNAMENTS = ALL_ENTRIES.flatMap((entry) => {
  const group = railGroupOf(entry.competitionId);
  const african = entry.countryKey === 'caf' || entry.labelKey === 'wcQualAfrica';
  const section: Group | null = african
    ? 'africa'
    : group === 'qualifiers'
      ? 'qualifiers'
      : group === 'tournaments'
        ? 'international'
        : null;
  return section ? [{ entry, section }] : [];
});

async function getPublishedTournaments() {
  'use cache';
  cacheLife('season');
  const ids = Array.from(new Set(TOURNAMENTS.map(({ entry }) => entry.competitionId)));
  const eligible = await db.execute(sql`
    SELECT eligible.competition_id, eligible.year
    FROM (${indexableCompetitionEditions}) eligible
    WHERE eligible.competition_id IN (${sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    )})
  `);
  const knownYears = new Set(eligible.rows.map((row) => `${row.competition_id}:${row.year}`));
  const knownIds = new Set(eligible.rows.map((row) => Number(row.competition_id)));
  return TOURNAMENTS.filter(({ entry }) => {
    const id = entry.competitionId;
    const slug = entry.slugs.en;
    const namedYear = findEditionYearBySlug(id, slug);
    if (namedYear !== undefined) return knownYears.has(`${id}:${namedYear}`);
    return knownIds.has(id);
  });
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'tournamentDirectory' });
  return buildStaticPageMetadata(locale, 'tournaments', {
    title: t('metaTitle'),
    description: t('description'),
  });
}

async function TournamentLists({ locale, homeLabel }: { locale: Locale; homeLabel: string }) {
  await connection();
  const [records, t, menu] = await Promise.all([
    getPublishedTournaments(),
    getTranslations({ locale, namespace: 'tournamentDirectory' }),
    getTranslations({ locale, namespace: 'megaMenu' }),
  ]);
  const seen = new Set<string>();
  const links = records.flatMap(({ entry, section }) => {
    if (!menu.has(entry.labelKey)) return [];
    const href = buildCompetitionHref(entry, locale);
    if (seen.has(href)) return [];
    seen.add(href);
    const year = findEditionYearBySlug(entry.competitionId, entry.slugs.en);
    const edition = year === undefined ? undefined : editionYearLabel(entry.competitionId, year);
    const name = menu(entry.labelKey);
    return [
      {
        id: entry.competitionId,
        label: edition === undefined || name.includes(edition) ? name : `${name} ${edition}`,
        href,
        section,
      },
    ];
  });
  const sections = GROUPS.map((group) => ({
    group,
    entries: orderRailCompetitions(
      links.filter((link) => link.section === group),
      locale,
    ),
  })).filter(({ entries }) => entries.length > 0);
  const title = t('title');
  const graph = buildDirectoryPageGraph({
    locale,
    path: `/${locale}/tournaments`,
    name: title,
    breadcrumbs: [{ label: homeLabel, href: `/${locale}` }, { label: title }],
    destinations: sections.flatMap(({ entries }) =>
      entries.map(({ label, href }) => {
        const url = new URL(href, BASE_URL).href;
        return { '@type': 'CollectionPage', '@id': webPageId(url), name: label, url };
      }),
    ),
  });

  return (
    <>
      <JsonLd graph={graph} />
      {sections.length ? (
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          {sections.map(({ group, entries }) => (
            <section key={group} aria-labelledby={`tournaments-${group}`}>
              <h2
                id={`tournaments-${group}`}
                className="mb-2 text-lg font-semibold text-text-primary"
              >
                {t(group)}
              </h2>
              <ul className="overflow-hidden rounded-xl border border-border-subtle bg-bg-surface">
                {entries.map((entry) => (
                  <li key={entry.href} className="border-b border-border-subtle last:border-b-0">
                    <Link
                      href={entry.href}
                      className="block px-4 py-3 text-sm font-medium text-text-primary hover:bg-bg-surface-2 hover:underline"
                    >
                      {entry.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <p className="mt-6 text-sm">{t('empty')}</p>
      )}
    </>
  );
}

export default async function TournamentsPage({ params }: PageProps) {
  const locale = requireLocale((await params).locale);
  setRequestLocale(locale);
  const [t, nav] = await Promise.all([
    getTranslations({ locale, namespace: 'tournamentDirectory' }),
    getTranslations({ locale, namespace: 'topbar' }),
  ]);
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <SeoBreadcrumb
        segments={[{ label: nav('home'), href: `/${locale}` }, { label: t('title') }]}
        compact
        emitJsonLd={false}
      />
      <h1 className="mt-2 text-2xl font-bold text-text-primary">{t('title')}</h1>
      <p className="mt-2 text-sm text-text-secondary">{t('description')}</p>
      <Suspense>
        <TournamentLists locale={locale} homeLabel={nav('home')} />
      </Suspense>
    </div>
  );
}
