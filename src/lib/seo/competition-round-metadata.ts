import type { Metadata, ResolvingMetadata } from 'next';
import { cacheLife } from 'next/cache';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { findEditionYearBySlug } from '@/lib/constants/cup-content';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { localizeRound } from '@/lib/i18n/feed-labels';
import { botolaPageContent, botolaRoundStageLabel } from '@/lib/competitions/botola-page-content';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { editionYearLabel, SINGLE_YEAR_EDITION_IDS } from '@/lib/competitions/group-stage';
import { competitionAlternates } from './competition-canonical';
import { isCompetitionEditionIndexable } from './competition-season-indexability';
import { competitionRoundSlugs } from './competition-rounds';
import { lookupCompetitionRounds } from './competition-season-lookup';
import { DEFAULT_SHARE_IMAGE } from './default-share-image';
import { matchweekNumber } from '@/lib/match/match-view';
import { leaguePhaseMatchday } from '@/lib/competitions/domestic-ties';

function roundTitleLabel(round: string, label: string, locale: Locale): string {
  const qualifying =
    /^([1-9]\d*)(?:st|nd|rd|th)-qualifying-round-(semi-finals|3rd-place-finals)$/.exec(round);
  if (!qualifying) return label;
  const [, number, stage] = qualifying;
  const thirdPlace = stage === '3rd-place-finals';
  return {
    en: `Qualifying ${number} · ${thirdPlace ? '3rd place' : 'Semi-finals'}`,
    fr: `Qualifs ${number} · ${thirdPlace ? '3e place' : 'Demi-finales'}`,
    ar: `التصفيات ${number} · ${thirdPlace ? 'المركز الثالث' : 'نصف النهائي'}`,
  }[locale];
}

export async function getCompetitionRouteRounds(competitionId: number, year: number) {
  'use cache';
  cacheLife('minutes');
  return lookupCompetitionRounds(competitionId, year);
}

export async function competitionRoundMetadata(
  locale: Locale,
  tournament: string,
  round: string,
  options?: { year?: number; parent?: ResolvingMetadata },
): Promise<Metadata> {
  const entry = resolveCompetitionEntry(tournament);
  if (!entry) notFound();
  const competitionId = entry.competitionId;
  const namedYear = findEditionYearBySlug(competitionId, entry.slugs.en);
  const { seasonYear, currentSeasonYear, requestedOutOfWindow } = await resolveCompetitionSeason(
    competitionId,
    options?.year ?? namedYear ?? null,
  );
  if (seasonYear == null || requestedOutOfWindow) notFound();
  const roundNumber = /^\d+$/.test(round) ? Number(round) : null;
  const isBotola = competitionId === LEAGUE_IDS.BOTOLA_PRO_1;
  const stage =
    roundNumber == null
      ? undefined
      : botolaRoundStageLabel(competitionId, seasonYear, roundNumber, locale);
  const isBotolaMatchweek = isBotola && roundNumber != null && !stage;
  const [snapshot, tCup, tMenu, tLeague, editionIndexable, parentMetadata] = await Promise.all([
    getCompetitionRouteRounds(competitionId, seasonYear),
    getTranslations({ locale, namespace: 'domesticCup' }),
    getTranslations({ locale, namespace: 'megaMenu' }),
    roundNumber != null ? getTranslations({ locale, namespace: 'leaguePage' }) : undefined,
    isCompetitionEditionIndexable(competitionId, seasonYear),
    options?.parent,
  ]);
  const { available, indexable } = competitionRoundSlugs(competitionId, seasonYear, snapshot);
  if (!available.has(round)) notFound();
  const leagueRound = snapshot.type === 'League' && roundNumber != null;
  const phaseMatchday = leaguePhaseMatchday(round);
  const storedLabel = leagueRound
    ? snapshot.rounds.find((item) => item.roundNumber === roundNumber)?.round
    : null;
  const label =
    roundNumber != null
      ? (stage ??
        (!isBotola && storedLabel && matchweekNumber(storedLabel) == null
          ? localizeRound(storedLabel, locale)
          : null) ??
        (leagueRound && (!isBotola || locale === 'en')
          ? tLeague?.('roundNumber', { n: roundNumber })
          : undefined) ??
        tCup('matchday', { n: roundNumber }))
      : phaseMatchday != null
        ? `${tCup('leaguePhase')} · ${tCup('matchday', { n: phaseMatchday })}`
        : localizeRound(round.replace(/-/g, ' '), locale) || round.replace(/-/g, ' ');
  const edition = SINGLE_YEAR_EDITION_IDS.has(competitionId)
    ? editionYearLabel(competitionId, seasonYear)
    : formatSeasonLabel(seasonYear);
  const heading = `${tMenu(entry.labelKey)} ${edition}`;
  const title = `${heading} · ${roundTitleLabel(round, label, locale)}`;
  const documentTitle =
    isBotolaMatchweek && locale === 'ar' ? `مباريات ${label} من ${heading}` : title;
  const fullRound = `${heading} · ${label}`;
  const descriptions: Record<Locale, string> = {
    en: `${fullRound}. Fixtures, results, kick-off times and match details for the round.`,
    fr: `${fullRound}. Calendrier, horaires, résultats et fiches des matchs de ce tour.`,
    ar: `${fullRound}. جدول مباريات الجولة ونتائجها ومواعيد انطلاقها وتفاصيلها.`,
  };
  const matchweekDescription = isBotolaMatchweek
    ? botolaPageContent(locale).matchweekDescription?.(edition, roundNumber)
    : undefined;
  const description = indexable.has(round)
    ? (matchweekDescription ?? descriptions[locale])
    : undefined;
  const alternates = competitionAlternates(
    entry,
    locale,
    seasonYear,
    currentSeasonYear,
    `/round/${round}`,
  );
  const images = parentMetadata?.openGraph?.images;
  return {
    title: `${documentTitle} | DimaScore`,
    description,
    alternates,
    robots: { index: editionIndexable && indexable.has(round), follow: true },
    openGraph: {
      title,
      description,
      url: alternates.canonical,
      siteName: 'DimaScore',
      type: 'website',
      images: images?.length ? images : [DEFAULT_SHARE_IMAGE],
    },
  };
}
