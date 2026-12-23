import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache } from 'react';
import { renderDomesticCupPage } from '@/app/[locale]/(app)/competition/[country]/[tournament]/render-domestic-cup-page';
import { getCachedCompetition } from '@/lib/competitions/cached-competition';
import { competitionHubDisplayName } from '@/lib/competitions/display-name';
import { getCompetitionFormat } from '@/lib/competitions/formats';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import type { Locale } from '@/lib/i18n/config';
import { requireLocale } from '@/lib/i18n/require-locale';
import { hasChampionsLeagueSectionData } from '@/lib/seo/champions-league-section-data';
import {
  CHAMPIONS_LEAGUE_ID,
  championsLeagueEntry,
} from '@/lib/seo/champions-league-link-urls';
import {
  championsLeagueSectionCopy,
  isChampionsLeagueSection,
  type ChampionsLeagueSection,
} from '@/lib/seo/champions-league-sections';
import { competitionAlternates } from '@/lib/seo/competition-canonical';
import { isCompetitionEditionIndexable } from '@/lib/seo/competition-season-indexability';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';

type Props = { params: Promise<{ locale: string; tab: string; year: string }> };

const load = cache(
  async (locale: Locale, section: ChampionsLeagueSection, requestedYear: number | null) => {
    const [competition, season, tMenu] = await Promise.all([
      getCachedCompetition(CHAMPIONS_LEAGUE_ID),
      resolveCompetitionSeason(CHAMPIONS_LEAGUE_ID, requestedYear),
      getTranslations({ locale, namespace: 'megaMenu' }),
    ]);
    const { seasonYear, currentSeasonYear } = season;
    if (
      !competition ||
      competition.type !== 'Cup' ||
      seasonYear == null ||
      (requestedYear != null && seasonYear !== requestedYear)
    ) {
      notFound();
    }
    const [hasData, indexable] = await Promise.all([
      hasChampionsLeagueSectionData(CHAMPIONS_LEAGUE_ID, seasonYear, section),
      isCompetitionEditionIndexable(CHAMPIONS_LEAGUE_ID, seasonYear),
    ]);
    if (!hasData) notFound();

    const name = competitionHubDisplayName(
      CHAMPIONS_LEAGUE_ID,
      competition.name,
      locale,
      tMenu(championsLeagueEntry.labelKey),
    );
    const copy = championsLeagueSectionCopy({
      competition: name,
      seasonLabel: formatSeasonLabel(seasonYear),
      locale,
      section,
      hasLeaguePhase: getCompetitionFormat(CHAMPIONS_LEAGUE_ID, seasonYear)?.leaguePhase != null,
    });
    const alternates = competitionAlternates(
      championsLeagueEntry,
      locale,
      seasonYear,
      currentSeasonYear,
      `/${section}`,
    );
    return { competition, seasonYear, copy, indexable, alternates };
  },
);

async function readRoute(params: Props['params']) {
  const { locale: rawLocale, tab, year } = await params;
  const locale = requireLocale(rawLocale);
  if (
    !isChampionsLeagueSection(CHAMPIONS_LEAGUE_ID, tab) ||
    (year !== 'current' && !/^[1-9]\d{3}$/.test(year))
  ) {
    notFound();
  }
  return { locale, section: tab, requestedYear: year === 'current' ? null : Number(year) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, section, requestedYear } = await readRoute(params);
  const { copy, alternates, indexable } = await load(locale, section, requestedYear);
  return {
    title: `${copy.title} | DimaScore`,
    description: copy.description,
    alternates,
    robots: { index: indexable, follow: true },
    openGraph: {
      title: copy.title,
      description: copy.description,
      url: alternates.canonical,
      siteName: 'DimaScore',
      type: 'website',
      images: [DEFAULT_SHARE_IMAGE],
    },
  };
}

export default async function ChampionsLeagueView({ params }: Props) {
  const { locale, section, requestedYear } = await readRoute(params);
  setRequestLocale(locale);
  const { competition, seasonYear, copy } = await load(locale, section, requestedYear);
  return renderDomesticCupPage(
    competition,
    championsLeagueEntry,
    locale,
    locale,
    String(seasonYear),
    undefined,
    false,
    { section, heading: copy.title, sectionHeading: copy.heading },
  );
}
