import type { ResolvingMetadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { competitionRoundMetadata } from '@/lib/seo/competition-round-metadata';
import { BOTOLA_URL_SEASON } from '@/lib/seo/botola-round-urls';
import { CompetitionContent } from './competition-content';

type RoundProps = { params: Promise<{ locale: string; round: string }> };

export function botolaRoundPage(expectedLocale: 'ar' | 'fr') {
  const getRound = async ({ params }: RoundProps) => {
    const { locale, round } = await params;
    if (locale !== expectedLocale || !/^[1-9]\d*$/.test(round)) notFound();
    return round;
  };
  return {
    async generateMetadata(props: RoundProps, parent: ResolvingMetadata) {
      return competitionRoundMetadata(expectedLocale, 'botola-pro', await getRound(props), {
        year: BOTOLA_URL_SEASON,
        parent,
      });
    },
    async Page(props: RoundProps) {
      const round = await getRound(props);
      setRequestLocale(expectedLocale);
      return (
        <CompetitionContent
          rawLocale={expectedLocale}
          rawCountry="maroc"
          rawTournament="botola-pro"
          season={BOTOLA_URL_SEASON}
          roundSlug={round}
        />
      );
    },
  };
}
