import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { DirectoryCountry } from '@/lib/directory/country';
import type { Locale } from '@/lib/i18n/config';
import {
  countriesDirectoryPath,
  type CountryDirectoryQuery,
} from '@/lib/seo/country-directory-url';
import { CountryDirectoryContent } from './CountryDirectoryContent';
import { DirectoryFlag } from './DirectoryFlag';

export type DirectoryPageParams = Promise<{ locale: string }>;

export async function CountryDirectoryPage({
  locale,
  country,
  searchParams,
}: {
  locale: Locale;
  country: DirectoryCountry;
  searchParams: Promise<CountryDirectoryQuery>;
}) {
  const t = await getTranslations({ locale, namespace: 'countryDirectory' });

  return (
    <div
      className="pl pl-page pl-home-cards country-directory"
      data-directory-country={country.code}
    >
      <nav aria-label={t('breadcrumb')} className="country-breadcrumb">
        <Link href={`/${locale}`} prefetch={false}>
          {t('home')}
        </Link>
        <ChevronRight aria-hidden="true" className="country-chevron" />
        <Link href={countriesDirectoryPath(locale)} prefetch={false}>
          {t('countries')}
        </Link>
        <ChevronRight aria-hidden="true" className="country-chevron" />
        <span aria-current="page">{country.name}</span>
      </nav>
      <header className="pl-identity country-identity">
        <div className="mark country-flag-box">
          <DirectoryFlag
            country={country}
            alt={t('flagAlt', { country: country.name })}
            className="country-country-flag"
            width={128}
            height={90}
          />
        </div>
        <div>
          <h1>{country.name}</h1>
        </div>
      </header>
      <Suspense fallback={<div aria-hidden="true" className="country-body-placeholder" />}>
        <CountryDirectoryContent locale={locale} country={country} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
