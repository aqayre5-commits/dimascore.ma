import type { ResolvingMetadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';
import { competitionRoundMetadata } from '@/lib/seo/competition-round-metadata';
import { CompetitionContent } from '../../competition-content';

interface PageProps {
  params: Promise<{ locale: string; country: string; tournament: string; round: string }>;
}

export async function generateMetadata({ params }: PageProps, parent: ResolvingMetadata) {
  const { locale, tournament, round } = await params;
  return competitionRoundMetadata(
    locale as Locale,
    decodeURIComponent(tournament),
    decodeURIComponent(round),
    { parent },
  );
}

export default async function CompetitionRoundPage({ params }: PageProps) {
  const { locale, country, tournament, round } = await params;
  setRequestLocale(locale);
  return (
    <CompetitionContent
      rawLocale={locale}
      rawCountry={country}
      rawTournament={tournament}
      roundSlug={decodeURIComponent(round)}
    />
  );
}
