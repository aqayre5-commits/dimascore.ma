import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache } from 'react';
import { CompetitionCalendar } from '@/components/seo/CompetitionCalendar';
import { getCachedCompetition } from '@/lib/competitions/cached-competition';
import { competitionHubDisplayName } from '@/lib/competitions/display-name';
import { editionYearLabel, SINGLE_YEAR_EDITION_IDS } from '@/lib/competitions/group-stage';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { requirePublicEdition } from '@/lib/competitions/season-redirect';
import { getCupContentForSeason } from '@/lib/constants/cup-content';
import { BASE_URL } from '@/lib/constants/site';
import { defaultLocale, locales, type Locale } from '@/lib/i18n/config';
import { getCompetitionCalendarFixtures } from '@/lib/seo/competition-calendar-data';
import { competitionCalendarPath } from '@/lib/seo/competition-extra-sections';
import { isCompetitionEditionIndexable } from '@/lib/seo/competition-season-indexability';
import { isSeasonSegment } from '@/lib/seo/competition-tab-redirects';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';

interface PageProps {
  params: Promise<{ locale: string; tournament: string; season: string }>;
}

const loadPage = cache(async (locale: Locale, tournament: string, year: number) => {
  const entry = resolveCompetitionEntry(tournament);
  if (!entry) notFound();

  const [{ currentSeasonYear }, competition, fixtures, menu, t] = await Promise.all([
    requirePublicEdition(entry.competitionId, year),
    getCachedCompetition(entry.competitionId),
    getCompetitionCalendarFixtures(entry.competitionId, year),
    getTranslations({ locale, namespace: 'megaMenu' }),
    getTranslations({ locale, namespace: 'competitionCalendar' }),
  ]);
  if (!competition || fixtures.length === 0) notFound();

  const name = competitionHubDisplayName(
    entry.competitionId,
    competition.name,
    locale,
    menu.has(entry.labelKey) ? menu(entry.labelKey) : null,
    tournament.replace(/-/g, ' '),
  );
  const season = SINGLE_YEAR_EDITION_IDS.has(entry.competitionId)
    ? editionYearLabel(entry.competitionId, year)
    : formatSeasonLabel(year);
  const editionName =
    getCupContentForSeason(entry.competitionId, year)?.titles[locale] ??
    (name.endsWith(` ${season}`) ? name : `${name} ${season}`);
  const languages = Object.fromEntries(
    locales.map((language) => [
      language,
      new URL(competitionCalendarPath(entry, language, year), BASE_URL).href,
    ]),
  );
  languages['x-default'] = languages[defaultLocale];
  return {
    entry,
    locale,
    year,
    currentSeasonYear,
    name,
    editionName,
    competition,
    fixtures,
    title: t('title', { edition: editionName }),
    heading: t('heading', { edition: editionName }),
    description: t('description', { edition: editionName }),
    languages,
  };
});

async function pageData({ params }: PageProps) {
  const { locale, tournament, season } = await params;
  if (!isSeasonSegment(season) || !locales.includes(locale as Locale)) notFound();
  return loadPage(locale as Locale, tournament, Number(season));
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const page = await pageData(props);
  const { title, description, locale, languages } = page;
  const canonical = languages[locale];
  const indexable = await isCompetitionEditionIndexable(page.entry.competitionId, page.year);
  return {
    title: `${title} | DimaScore`,
    description,
    alternates: { canonical, languages },
    robots: { index: indexable, follow: true },
    openGraph: {
      title,
      description,
      url: canonical,
      locale: locale === 'fr' ? 'fr_FR' : locale === 'ar' ? 'ar_MA' : 'en_US',
      type: 'website',
      siteName: 'DimaScore',
      images: [DEFAULT_SHARE_IMAGE],
    },
    twitter: { card: 'summary_large_image', title, description, images: [DEFAULT_SHARE_IMAGE] },
  };
}

export default async function CompetitionCalendarPage(props: PageProps) {
  const { locale } = await props.params;
  setRequestLocale(locale);
  const page = await pageData(props);
  return <CompetitionCalendar {...page} pageUrl={page.languages[page.locale]} />;
}
