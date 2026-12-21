import type { Metadata } from 'next';
import { isCompetitionEditionIndexable } from './competition-season-indexability';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { hubOgImage } from '@/lib/seo/hub-og-image';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { type Locale } from '@/lib/i18n/config';
import { BASE_URL } from '@/lib/constants/site';
import { BotolaSeasonOpenerPage } from '@/components/seo/BotolaSeasonOpenerPage';
import {
  BOTOLA_SEASON_OPENER_COMPETITION_ID,
  BOTOLA_SEASON_OPENER_YEAR,
  botolaSeasonOpenerHreflang,
} from '@/lib/seo/botola-season-opener';

const OG_LOCALE: Record<Locale, string> = { fr: 'fr_FR', en: 'en_US', ar: 'ar_MA' };

export async function generateBotolaSeasonOpenerMetadata(
  locale: string,
  year = BOTOLA_SEASON_OPENER_YEAR,
): Promise<Metadata> {
  const typed = locale as Locale;
  const [t, indexable] = await Promise.all([
    getTranslations({ locale, namespace: 'botolaSeasonOpener' }),
    isCompetitionEditionIndexable(BOTOLA_SEASON_OPENER_COMPETITION_ID, year),
  ]);
  const languages = botolaSeasonOpenerHreflang(BASE_URL, year);
  const pageUrl = languages[typed];
  const isOpener = year === BOTOLA_SEASON_OPENER_YEAR;
  const season = formatSeasonLabel(year);
  const title = isOpener ? t('metaTitle') : t('archiveTitle', { season });
  const description = isOpener ? t('metaDescription') : t('archiveDescription', { season });

  const ogImage = hubOgImage('botola-calendrier', locale, title);

  return {
    title: `${title} | DimaScore`,
    description,
    alternates: { canonical: pageUrl, languages },
    robots: { index: indexable, follow: true },
    openGraph: {
      title,
      description,
      url: pageUrl,
      siteName: 'DimaScore',
      locale: OG_LOCALE[typed],
      type: 'website',
      images: ogImage.og,
    },
    twitter: {
      card: 'summary_large_image' as const,
      title,
      description,
      images: ogImage.twitter,
    },
  };
}

type CalendarPageProps = { params: Promise<{ locale: string }> };

export function botolaCalendarPage(expectedLocale: Locale) {
  return {
    async generateMetadata({ params }: CalendarPageProps) {
      const { locale } = await params;
      if (locale !== expectedLocale) notFound();
      return generateBotolaSeasonOpenerMetadata(locale);
    },
    async Page({ params }: CalendarPageProps) {
      const { locale } = await params;
      if (locale !== expectedLocale) notFound();
      setRequestLocale(locale);
      return <BotolaSeasonOpenerPage locale={expectedLocale} />;
    },
  };
}
