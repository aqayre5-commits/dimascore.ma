import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';

export async function CountriesDirectoryHeader({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'countryDirectory' });
  const title = t('countries');

  return (
    <>
      <nav aria-label={t('breadcrumb')} className="country-breadcrumb">
        <Link href={`/${locale}`} prefetch={false}>
          {t('home')}
        </Link>
        <ChevronRight aria-hidden="true" className="country-chevron" />
        <span aria-current="page">{title}</span>
      </nav>
      <header className="pl-identity country-identity country-index-identity">
        <div>
          <h1>{t('directoryHeading')}</h1>
        </div>
      </header>
    </>
  );
}
