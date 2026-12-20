import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { getCountryLabel, resolveCountryKey } from '@/lib/constants/country-slugs';
import { BASE_URL } from '@/lib/constants/site';
import type { DirectoryCountry } from '@/lib/directory/country';
import { defaultLocale, locales, type Locale } from '@/lib/i18n/config';
import { hubOgImage } from '@/lib/seo/hub-og-image';
import {
  countriesDirectoryPath,
  countryDirectoryPath,
  namedCountryDirectorySlug,
} from './country-directory-url';
import { DEFAULT_SHARE_IMAGE } from './default-share-image';

function directoryAlternates(path: (locale: Locale) => string, locale: Locale) {
  const languages = Object.fromEntries(locales.map((loc) => [loc, `${BASE_URL}${path(loc)}`]));
  return {
    canonical: `${BASE_URL}${path(locale)}`,
    languages: { ...languages, 'x-default': `${BASE_URL}${path(defaultLocale)}` },
  };
}

const ogLocales: Record<Locale, string> = { en: 'en', fr: 'fr_MA', ar: 'ar_MA' };

export async function directoryIndexMetadata(locale: Locale): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'countryDirectory' });
  const title = t('countriesTitle');
  const description = t('countriesDescription');
  const alternates = directoryAlternates(countriesDirectoryPath, locale);
  return {
    title: `${title} | DimaScore`,
    description,
    alternates,
    openGraph: {
      title,
      description,
      url: alternates.canonical,
      siteName: 'DimaScore',
      locale: ogLocales[locale],
      type: 'website',
      images: [DEFAULT_SHARE_IMAGE],
    },
    twitter: { card: 'summary_large_image', title, description, images: [DEFAULT_SHARE_IMAGE.url] },
  };
}

export async function countryDirectoryMetadata(
  locale: Locale,
  country: DirectoryCountry,
): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'countryDirectory' });
  const slug = namedCountryDirectorySlug(country.code);
  const countryKey = slug ? resolveCountryKey(slug, 'en') : undefined;
  const titleName = countryKey ? getCountryLabel(countryKey, locale) : country.name;
  const title = t('metaTitle', { country: titleName });
  const description = t('metaDescription', { country: country.name });
  const alternates = directoryAlternates((loc) => countryDirectoryPath(loc, country.code), locale);
  const images = country.code === 'MA' ? hubOgImage('edition-maroc', locale, title) : null;

  return {
    title: `${title} | DimaScore`,
    description,
    alternates,
    robots: { index: true, follow: true },
    openGraph: {
      title,
      description,
      url: alternates.canonical,
      siteName: 'DimaScore',
      locale: ogLocales[locale],
      type: 'website',
      images: images?.og ?? [DEFAULT_SHARE_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: images?.twitter ?? [DEFAULT_SHARE_IMAGE.url],
    },
  };
}
