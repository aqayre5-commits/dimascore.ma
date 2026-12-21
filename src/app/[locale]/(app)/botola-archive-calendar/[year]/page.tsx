import { BotolaSeasonOpenerPage } from '@/components/seo/BotolaSeasonOpenerPage';
import { locales } from '@/lib/i18n/config';
import { hasLocale } from 'next-intl';
import { isBotolaArchiveCalendarYear } from '@/lib/seo/botola-calendar-urls';
import { generateBotolaSeasonOpenerMetadata } from '@/lib/seo/botola-season-opener-route';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';

type ArchiveCalendarProps = { params: Promise<{ locale: string; year: string }> };

async function archiveParams(params: ArchiveCalendarProps['params']) {
  const { locale, year } = await params;
  const season = Number(year);
  if (!hasLocale(locales, locale) || !isBotolaArchiveCalendarYear(season)) notFound();
  return { locale, season };
}

export async function generateMetadata({ params }: ArchiveCalendarProps) {
  const { locale, season } = await archiveParams(params);
  return generateBotolaSeasonOpenerMetadata(locale, season);
}

export default async function ArchiveCalendarPage({ params }: ArchiveCalendarProps) {
  const { locale, season } = await archiveParams(params);
  setRequestLocale(locale);
  return <BotolaSeasonOpenerPage locale={locale} year={season} />;
}
