import type { ResolvingMetadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { isSeasonSegment } from '@/lib/seo/competition-tab-redirects';
import type { Locale } from '@/lib/i18n/config';
import { competitionRoundMetadata } from '@/lib/seo/competition-round-metadata';
import { CompetitionContent } from '../../../competition-content';

interface PageProps {
  params: Promise<{
    locale: string;
    country: string;
    tournament: string;
    season: string;
    round: string;
  }>;
}

export async function generateMetadata({ params }: PageProps, parent: ResolvingMetadata) {
  const { locale, tournament, season, round } = await params;
  if (!isSeasonSegment(season)) notFound();
  return competitionRoundMetadata(
    locale as Locale,
    decodeURIComponent(tournament),
    decodeURIComponent(round),
    { year: Number(season), parent },
  );
}

export default async function CompetitionRoundPage({ params }: PageProps) {
  const { locale, country, tournament, season, round } = await params;
  setRequestLocale(locale);
  if (!isSeasonSegment(season)) notFound();
  return (
    <CompetitionContent
      rawLocale={locale}
      rawCountry={country}
      rawTournament={tournament}
      season={Number(season)}
      roundSlug={decodeURIComponent(round)}
    />
  );
}
