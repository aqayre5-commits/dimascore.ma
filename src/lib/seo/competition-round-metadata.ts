import type { Metadata } from 'next';
import { cacheLife } from 'next/cache';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { findEditionYearBySlug } from '@/lib/constants/cup-content';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { localizeRound } from '@/lib/i18n/feed-labels';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { editionYearLabel, SINGLE_YEAR_EDITION_IDS } from '@/lib/competitions/group-stage';
import { competitionAlternates } from './competition-canonical';
import { isCompetitionEditionIndexable } from './competition-season-indexability';
import { competitionRoundSlugs } from './competition-rounds';
import { lookupCompetitionRounds } from './competition-season-lookup';

export async function getCompetitionRouteRounds(competitionId: number, year: number) {
  'use cache';
  cacheLife('minutes');
  return lookupCompetitionRounds(competitionId, year);
}

export async function competitionRoundMetadata(
  locale: Locale,
  tournament: string,
  round: string,
  requestedYear?: number,
): Promise<Metadata> {
  const entry = resolveCompetitionEntry(tournament);
  if (!entry) notFound();
  const competitionId = entry.competitionId;
  const namedYear = findEditionYearBySlug(competitionId, entry.slugs.en);
  const { seasonYear, currentSeasonYear, requestedOutOfWindow } = await resolveCompetitionSeason(
    competitionId,
    requestedYear ?? namedYear ?? null,
  );
  if (seasonYear == null || requestedOutOfWindow) notFound();
  const [snapshot, tCup, tMenu, editionIndexable] = await Promise.all([
    getCompetitionRouteRounds(competitionId, seasonYear),
    getTranslations({ locale, namespace: 'domesticCup' }),
    getTranslations({ locale, namespace: 'megaMenu' }),
    isCompetitionEditionIndexable(competitionId, seasonYear),
  ]);
  const { available, indexable } = competitionRoundSlugs(competitionId, seasonYear, snapshot);
  if (!available.has(round)) notFound();
  const label = /^\d+$/.test(round)
    ? tCup('matchday', { n: Number(round) })
    : localizeRound(round.replace(/-/g, ' '), locale) || round.replace(/-/g, ' ');
  const edition = SINGLE_YEAR_EDITION_IDS.has(competitionId)
    ? editionYearLabel(competitionId, seasonYear)
    : formatSeasonLabel(seasonYear);
  return {
    title: `${tMenu(entry.labelKey)} ${edition} · ${label}`,
    alternates: competitionAlternates(
      entry,
      locale,
      seasonYear,
      currentSeasonYear,
      `/round/${round}`,
    ),
    robots: { index: editionIndexable && indexable.has(round), follow: true },
  };
}
