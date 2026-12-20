import { Suspense } from 'react';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { CountriesDirectoryHeader } from '@/components/directory/CountriesDirectoryHeader';
import type { DirectoryPageParams } from '@/components/directory/CountryDirectoryPage';
import { CountryIndex } from '@/components/directory/CountryIndex';
import { FifaRankingTable } from '@/components/fifa/FifaRankingTable';
import { JsonLd } from '@/components/seo/JsonLd';
import { getFullFifaRanking, FIFA_RANKING_META } from '@/lib/constants/fifa-ranking';
import { getDirectoryCountries } from '@/lib/directory/country';
import type { Locale } from '@/lib/i18n/config';
import { requireLocale } from '@/lib/i18n/require-locale';
import { directoryIndexMetadata } from '@/lib/seo/country-directory-metadata';
import { countriesDirectoryPath, countryDirectoryPath } from '@/lib/seo/country-directory-url';
import { buildDirectoryPageGraph, countryDirectoryEntity } from '@/lib/seo/directory-jsonld';

export async function generateMetadata({ params }: { params: DirectoryPageParams }) {
  return directoryIndexMetadata(requireLocale((await params).locale));
}

async function CountryList({ locale }: { locale: Locale }) {
  // Resolve coverage from stored competitions, including on builds without a database.
  await connection();
  const [countries, t, home] = await Promise.all([
    getDirectoryCountries(locale),
    getTranslations({ locale, namespace: 'countryDirectory' }),
    getTranslations({ locale, namespace: 'homepage' }),
  ]);
  const graph = buildDirectoryPageGraph({
    locale,
    path: countriesDirectoryPath(locale),
    name: t('directoryHeading'),
    breadcrumbs: [{ label: t('home'), href: `/${locale}` }, { label: t('countries') }],
    destinations: countries.map((country) => countryDirectoryEntity(country, locale)),
  });

  return (
    <>
      <JsonLd graph={graph} />
      {countries.length ? (
        <CountryIndex
          entries={countries.map((country) => ({
            ...country,
            href: countryDirectoryPath(locale, country.code),
          }))}
          labels={{
            label: t('countries'),
            search: home('findCountry'),
            clear: t('clearCountrySearch'),
            noResults: home('noResults'),
            rankings: t('rankings'),
          }}
        />
      ) : (
        <p className="country-empty">{t('noCountries')}</p>
      )}
    </>
  );
}

async function CountryRankings({ locale }: { locale: Locale }) {
  const [t, directory] = await Promise.all([
    getTranslations({ locale, namespace: 'homepage' }),
    getTranslations({ locale, namespace: 'countryDirectory' }),
  ]);
  const publishedDate = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(FIFA_RANKING_META.updatedAt));

  return (
    <section
      id="fifa-rankings"
      className="country-index-ranking"
      aria-labelledby="fifa-rankings-heading"
    >
      <div className="pl-head country-block-head">
        <div>
          <h2 id="fifa-rankings-heading">{directory('rankings')}</h2>
          <p>{directory('fifaMenWorldRanking')}</p>
        </div>
      </div>
      <FifaRankingTable
        rows={getFullFifaRanking(locale)}
        locale={locale}
        published={{
          dateTime: FIFA_RANKING_META.updatedAt,
          text: directory('rankingSnapshot', { date: publishedDate }),
        }}
        labels={{
          caption: directory('fifaMenWorldRanking'),
          findCountry: t('findCountry'),
          clearCountry: directory('clearCountrySearch'),
          latest: directory('latestFifaRanking'),
          rank: directory('rankingPosition'),
          country: t('country'),
          points: directory('rankingPoints'),
          noResults: t('noResults'),
        }}
      />
    </section>
  );
}

export default async function CountriesPage({ params }: { params: DirectoryPageParams }) {
  const locale = requireLocale((await params).locale);
  return (
    <div className="pl pl-page country-directory country-index-page">
      <CountriesDirectoryHeader locale={locale} />
      <div className="country-index-content">
        <Suspense fallback={<div aria-hidden="true" className="country-body-placeholder" />}>
          <CountryList locale={locale} />
        </Suspense>
        <CountryRankings locale={locale} />
      </div>
    </div>
  );
}
