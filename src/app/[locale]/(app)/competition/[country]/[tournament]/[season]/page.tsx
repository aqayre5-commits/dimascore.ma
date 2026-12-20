import {
  AFCON_U23_QUALIFYING_META,
  isAfconU23QualifyingEdition,
} from '@/lib/competitions/afcon-u23-2027';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { type Locale } from '@/lib/i18n/config';
import {
  getCachedCompetition,
  hasChampionsLeaguePhaseStandings,
} from '@/lib/competitions/cached-competition';
import { regionalLeagueContent } from '@/lib/seo/regional-league-content';
import { buildLeagueMeta, buildTournamentMeta } from '@/lib/seo/hub-metadata';
import { competitionHubDisplayName } from '@/lib/competitions/display-name';
import {
  BOTOLA_PRO_COMPETITION_ID,
  botolaProCompetitionMetaDescription,
  botolaProCompetitionPageTitle,
} from '@/lib/seo/botola-classement';
import { editionYearLabel, SINGLE_YEAR_EDITION_IDS } from '@/lib/competitions/group-stage';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { isSeasonSegment } from '@/lib/seo/competition-tab-redirects';
import { isCompetitionEditionIndexable } from '@/lib/seo/competition-season-indexability';
import { requirePublicEdition } from '@/lib/competitions/season-redirect';
import { competitionAlternates } from '@/lib/seo/competition-canonical';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';
import { CompetitionContent, resolveEntry } from '../competition-content';
import { getCachedLeagueOverview } from '../render-league-page';

interface PageProps {
  params: Promise<{ locale: string; country: string; tournament: string; season: string }>;
}

const ARCHIVE_TITLES: Record<number, Record<number, Partial<Record<Locale, string>>>> = {
  [LEAGUE_IDS.WORLD_CUP]: {
    2018: { en: 'World Cup 2018 — Results and group standings' },
    2022: { en: 'World Cup 2022 — Results and group standings' },
  },
  [LEAGUE_IDS.EURO]: {
    2020: {
      ar: 'يورو 2020 — نتائج المباريات',
      fr: 'Euro 2020 — Résultats des matchs',
    },
  },
  [LEAGUE_IDS.AFCON]: {
    2021: { fr: 'CAN 2021 — Résultats des matchs' },
    2023: { fr: 'CAN 2023 — Résultats et classements des groupes' },
  },
};

// ── Metadata ──
// Historical-season pages need their own season-specific title + a canonical, else every season of
// every competition ships the generic root-layout title ("DimaScore") with no canonical — hundreds
// of near-duplicate pages. The current-season URL (…/{currentYear}) duplicates the base page, so it
// canonicalises there; past seasons canonicalise to themselves.
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, tournament: rawTournament, season } = await params;
  const typedLocale = locale as Locale;
  const tournament = decodeURIComponent(rawTournament);
  // Only a four-digit season year is a page. Other words (the old /fixtures, /standings, /stats
  // tab paths are 301'd in next.config.ts) get a real 404 here, in the blocking metadata phase.
  if (!isSeasonSegment(season)) notFound();
  const seasonYear = Number(season);

  const entry = resolveEntry(tournament);
  if (!entry) notFound();

  // Verify the archive before deriving edition-specific metadata.
  const [{ currentSeasonYear }, competition, tMenu, indexable] = await Promise.all([
    requirePublicEdition(entry.competitionId, seasonYear),
    getCachedCompetition(entry.competitionId),
    getTranslations({ locale, namespace: 'megaMenu' }),
    isCompetitionEditionIndexable(entry.competitionId, seasonYear),
  ]);
  const displayName = competitionHubDisplayName(
    entry.competitionId,
    competition?.name,
    typedLocale,
    tMenu.has(entry.labelKey) ? tMenu(entry.labelKey) : null,
    tournament.replace(/-/g, ' '),
  );
  const seasonLabel = SINGLE_YEAR_EDITION_IDS.has(entry.competitionId)
    ? editionYearLabel(entry.competitionId, seasonYear)
    : formatSeasonLabel(seasonYear);
  const fullName = seasonLabel ? `${displayName} ${seasonLabel}` : displayName;
  const regional = regionalLeagueContent(entry.competitionId, typedLocale, seasonLabel);
  const botolaProTitle =
    entry.competitionId === BOTOLA_PRO_COMPETITION_ID
      ? botolaProCompetitionPageTitle(typedLocale, seasonLabel || null)
      : null;
  const leagueMeta =
    seasonLabel && competition?.type === 'League' && !regional && !botolaProTitle
      ? buildLeagueMeta({
          competition: displayName,
          seasonLabel,
          locale: typedLocale,
          archived: currentSeasonYear != null && seasonYear < currentSeasonYear,
          hasStandings:
            (
              await getCachedLeagueOverview(
                competition.id,
                seasonYear,
                currentSeasonYear != null && seasonYear < currentSeasonYear,
              )
            ).standings.length > 0,
        })
      : null;
  const tournamentMeta = buildTournamentMeta(fullName, typedLocale, {
    competitionId: entry.competitionId,
    hasLeaguePhaseStandings: await hasChampionsLeaguePhaseStandings(
      entry.competitionId,
      seasonYear,
      currentSeasonYear,
    ),
  });
  const qualifyingMeta = isAfconU23QualifyingEdition(entry.competitionId, seasonYear)
    ? AFCON_U23_QUALIFYING_META[typedLocale]
    : null;
  const title =
    qualifyingMeta?.title ??
    regional?.title ??
    botolaProTitle ??
    leagueMeta?.title ??
    ARCHIVE_TITLES[entry.competitionId]?.[seasonYear]?.[typedLocale] ??
    tournamentMeta.title;
  const description =
    qualifyingMeta?.description ??
    regional?.description ??
    (entry.competitionId === BOTOLA_PRO_COMPETITION_ID
      ? botolaProCompetitionMetaDescription(typedLocale, fullName)
      : (leagueMeta?.description ?? tournamentMeta.description));

  const alternates = competitionAlternates(entry, typedLocale, seasonYear, currentSeasonYear);

  return {
    title: entry.competitionId === BOTOLA_PRO_COMPETITION_ID ? title : `${title} | DimaScore`,
    description,
    alternates,
    robots: { index: indexable, follow: true },
    openGraph: {
      title,
      description,
      url: alternates.canonical,
      siteName: 'DimaScore',
      locale: typedLocale === 'fr' ? 'fr_FR' : typedLocale === 'ar' ? 'ar_MA' : 'en_US',
      type: 'website',
      images: [DEFAULT_SHARE_IMAGE],
    },
  };
}

// Historical-season view (e.g. /competition/morocco/botola-pro/2024). Dynamic
// on demand — the default (current-season) page is the static one. The season
// segment is dynamic, so the static `/bracket` segment still takes precedence.
export default async function CompetitionSeasonPage({ params }: PageProps) {
  const { locale, country: rawCountry, tournament: rawTournament, season } = await params;
  setRequestLocale(locale);
  const seasonYear = Number(season);
  return (
    <CompetitionContent
      rawLocale={locale}
      rawCountry={rawCountry}
      rawTournament={rawTournament}
      season={Number.isFinite(seasonYear) ? seasonYear : undefined}
    />
  );
}
