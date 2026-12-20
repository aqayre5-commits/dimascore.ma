import { isAfconU23QualifyingEdition } from '@/lib/competitions/afcon-u23-2027';
import type { Metadata } from 'next';
import { isCompetitionEditionIndexable } from '@/lib/seo/competition-season-indexability';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { findEditionYearBySlug } from '@/lib/constants/cup-content';
import {
  editionYearLabel,
  pathSlot,
  SINGLE_YEAR_EDITION_IDS,
} from '@/lib/competitions/group-stage';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { competitionAlternates } from '@/lib/seo/competition-canonical';
import { competitionRoundSlugs, supportsCompetitionBracket } from '@/lib/seo/competition-rounds';
import { getCompetitionRouteRounds } from '@/lib/seo/competition-round-metadata';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';
import { CompetitionContent } from './competition-content';

export interface BracketParams {
  locale: string;
  country: string;
  tournament: string;
}

export async function competitionBracketMetadata(
  { locale, tournament }: BracketParams,
  explicitYear?: number,
): Promise<Metadata> {
  const entry = resolveCompetitionEntry(decodeURIComponent(tournament));
  if (!entry || !supportsCompetitionBracket(entry.competitionId)) notFound();
  const competitionId = entry.competitionId;
  const namedYear = findEditionYearBySlug(competitionId, entry.slugs.en);
  const { seasonYear, currentSeasonYear, requestedOutOfWindow } = await resolveCompetitionSeason(
    competitionId,
    explicitYear ?? namedYear ?? null,
  );
  if (
    seasonYear == null ||
    requestedOutOfWindow ||
    !supportsCompetitionBracket(competitionId, seasonYear)
  )
    notFound();
  const qualifying = isAfconU23QualifyingEdition(competitionId, seasonYear);
  const [tCup, tMenu, tDomestic, snapshot, editionIndexable] = await Promise.all([
    getTranslations({ locale, namespace: 'tournament' }),
    getTranslations({ locale, namespace: 'megaMenu' }),
    qualifying ? getTranslations({ locale, namespace: 'domesticCup' }) : null,
    getCompetitionRouteRounds(competitionId, seasonYear),
    isCompetitionEditionIndexable(competitionId, seasonYear),
  ]);
  const edition = SINGLE_YEAR_EDITION_IDS.has(competitionId)
    ? editionYearLabel(competitionId, seasonYear)
    : formatSeasonLabel(seasonYear);
  const { indexable } = competitionRoundSlugs(competitionId, seasonYear, snapshot);
  const section = tDomestic?.('qualifyingRounds') ?? tCup('bracketPageTitle');
  const title = `${tMenu(entry.labelKey)} ${edition} · ${section}`;
  const typedLocale = locale as Locale;
  const description = {
    en: `${title}. See the ties, match dates and results for each round.`,
    fr: `${title}. Retrouvez les affiches, les dates et les résultats de chaque tour.`,
    ar: `${title}. تابع المواجهات ومواعيد المباريات ونتائج كل دور.`,
  }[typedLocale];
  const alternates = competitionAlternates(
    entry,
    typedLocale,
    seasonYear,
    currentSeasonYear,
    '/bracket',
  );
  return {
    title: `${title} | DimaScore`,
    description,
    alternates,
    robots: {
      index: editionIndexable && Array.from(indexable).some((slug) => pathSlot(slug) != null),
      follow: true,
    },
    openGraph: {
      title,
      description,
      url: alternates.canonical,
      type: 'website',
      images: [DEFAULT_SHARE_IMAGE],
    },
  };
}

export function CompetitionBracket({
  locale,
  country,
  tournament,
  season,
}: BracketParams & { season?: number }) {
  setRequestLocale(locale);
  return (
    <CompetitionContent
      rawLocale={locale}
      rawCountry={country}
      rawTournament={tournament}
      season={season}
      bracket
    />
  );
}
