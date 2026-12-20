import {
  AFCON_U23_QUALIFYING_META,
  isAfconU23QualifyingEdition,
} from '@/lib/competitions/afcon-u23-2027';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { isCompetitionEditionIndexable } from '@/lib/seo/competition-season-indexability';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { locales, type Locale } from '@/lib/i18n/config';
import { findCupContentBySlug, findEditionYearBySlug } from '@/lib/constants/cup-content';
import { ALL_ENTRIES, TOP_NAV_COMPETITION_IDS } from '@/lib/constants/competitions-mega-menu';
import {
  getCachedCompetition,
  hasChampionsLeaguePhaseStandings,
} from '@/lib/competitions/cached-competition';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { editionYearLabel, SINGLE_YEAR_EDITION_IDS } from '@/lib/competitions/group-stage';
import { competitionHubDisplayName } from '@/lib/competitions/display-name';
import { regionalLeagueContent } from '@/lib/seo/regional-league-content';
import { buildLeagueMeta, buildTournamentMeta } from '@/lib/seo/hub-metadata';
import {
  BOTOLA_PRO_COMPETITION_ID,
  botolaProCompetitionMetaDescription,
  botolaProCompetitionPageTitle,
} from '@/lib/seo/botola-classement';
import { competitionRendererPath, competitionAlternates } from '@/lib/seo/competition-canonical';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';
import { CompetitionContent, resolveEntry } from './competition-content';
import { getCachedLeagueOverview } from './render-league-page';

interface PageProps {
  params: Promise<{ locale: string; country: string; tournament: string }>;
}

function needsCompetitionRuntimeData() {
  // A DB-less build must leave the competition data and graph to the request-time render.
  return process.env.CF_BUILD_NO_DB === '1';
}

// ── Static params ──
// Prebuild the default season for top competitions to speed up in-app navigation.
// The DB-less build prerenders the Botola shell and loads its league data on request.
// Non-top competitions still render on demand (dynamicParams defaults to true).

export function generateStaticParams() {
  const params: { locale: string; country: string; tournament: string }[] = [];
  for (const id of TOP_NAV_COMPETITION_IDS) {
    const entry = ALL_ENTRIES.find((e) => e.competitionId === id);
    if (!entry) continue;
    for (const locale of locales) {
      const [, , , country, tournament] = competitionRendererPath(entry, locale).split('/');
      params.push({ locale, country, tournament });
    }
  }
  return params;
}

// ── Metadata ──

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, tournament: rawTournament } = await params;
  const tournament = decodeURIComponent(rawTournament);
  const typedLocale = locale as Locale;
  const entry = resolveEntry(tournament);
  if (!entry) notFound();
  if (needsCompetitionRuntimeData()) await connection();
  const alternates = competitionAlternates(entry, typedLocale);

  const cupContent = findCupContentBySlug(tournament);
  if (cupContent) {
    const meta = cupContent.meta[typedLocale];
    const namedEdition = findEditionYearBySlug(entry.competitionId, entry.slugs.en);
    const indexable =
      namedEdition === undefined ||
      (await isCompetitionEditionIndexable(entry.competitionId, namedEdition));

    return {
      title: `${meta.title} | DimaScore`,
      description: meta.description,
      alternates,
      robots: { index: indexable, follow: true },
      openGraph: {
        title: meta.title,
        description: meta.description,
        url: alternates.canonical,
        siteName: 'DimaScore',
        locale: typedLocale === 'fr' ? 'fr_FR' : typedLocale === 'ar' ? 'ar_MA' : 'en_US',
        type: 'website',
        // Named editions render via an internal slug that would require an image redirect.
        images: [DEFAULT_SHARE_IMAGE],
      },
      twitter: {
        card: 'summary_large_image' as const,
        title: meta.title,
        description: meta.description,
      },
    };
  }

  // Try to resolve a proper name from mega menu + DB
  let displayName = tournament.replace(/-/g, ' ');
  let description = `${displayName} — DimaScore`;
  let title: string | null = null;
  let indexable = false;

  if (entry) {
    const [competition, tMenu] = await Promise.all([
      getCachedCompetition(entry.competitionId),
      getTranslations({ locale, namespace: 'megaMenu' }),
    ]);
    const localName = competitionHubDisplayName(
      entry.competitionId,
      competition?.name,
      typedLocale,
      tMenu.has(entry.labelKey) ? tMenu(entry.labelKey) : null,
      displayName,
    );
    displayName = localName;
    description = `${displayName} — DimaScore`;
    if (competition) {
      // The page already primes the shared season read for recognised competitions with data.
      const resolvedSeason = await resolveCompetitionSeason(entry.competitionId, null);
      indexable = resolvedSeason.seasons.some(
        (season) => season.year === resolvedSeason.seasonYear && season.fixtureCount > 0,
      );
      const { seasonYear } = resolvedSeason;
      const season = seasonYear
        ? SINGLE_YEAR_EDITION_IDS.has(competition.id)
          ? editionYearLabel(competition.id, seasonYear)
          : formatSeasonLabel(seasonYear)
        : '';
      displayName = season ? `${displayName} ${season}` : displayName;
      const regional = regionalLeagueContent(competition.id, typedLocale, season);
      if (regional) {
        title = regional.title;
        description = regional.description;
      } else if (isAfconU23QualifyingEdition(competition.id, seasonYear)) {
        const meta = AFCON_U23_QUALIFYING_META[typedLocale];
        title = meta.title;
        description = meta.description;
      } else if (competition.id === BOTOLA_PRO_COMPETITION_ID) {
        title = botolaProCompetitionPageTitle(typedLocale, season);
        description = botolaProCompetitionMetaDescription(typedLocale, displayName);
      } else {
        const meta =
          competition.type === 'League'
            ? buildLeagueMeta({
                competition: localName,
                seasonLabel: season,
                locale: typedLocale,
                hasStandings:
                  seasonYear != null &&
                  (await getCachedLeagueOverview(competition.id, seasonYear, false)).standings
                    .length > 0,
              })
            : buildTournamentMeta(displayName, typedLocale, {
                competitionId: competition.id,
                hasLeaguePhaseStandings: await hasChampionsLeaguePhaseStandings(
                  competition.id,
                  seasonYear,
                  resolvedSeason.currentSeasonYear,
                ),
              });
        title = meta.title;
        description = meta.description;
      }
    }
  }

  const pageTitle = title ?? displayName;
  return {
    title:
      entry.competitionId === BOTOLA_PRO_COMPETITION_ID ? pageTitle : `${pageTitle} | DimaScore`,
    description,
    alternates,
    robots: { index: indexable, follow: true },
    openGraph: {
      title: pageTitle,
      description,
      url: alternates.canonical,
      siteName: 'DimaScore',
      locale: typedLocale === 'fr' ? 'fr_FR' : typedLocale === 'ar' ? 'ar_MA' : 'en_US',
      type: 'website',
      // The route's opengraph-image file supplies the generated competition artwork.
    },
  };
}

// ── Default season page ──

export default async function CompetitionPage({ params }: PageProps) {
  const { locale, country: rawCountry, tournament: rawTournament } = await params;
  setRequestLocale(locale);
  if (needsCompetitionRuntimeData()) await connection();
  return (
    <CompetitionContent rawLocale={locale} rawCountry={rawCountry} rawTournament={rawTournament} />
  );
}
