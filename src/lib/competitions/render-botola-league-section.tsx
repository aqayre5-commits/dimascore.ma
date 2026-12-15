import { notFound } from 'next/navigation';
import { renderLeaguePage } from '@/app/[locale]/(app)/competition/[country]/[tournament]/render-league-page';
import { getCachedCompetition } from '@/lib/competitions/cached-competition';
import { findEntryByCompetitionId } from '@/lib/constants/competitions-mega-menu';
import type { Locale } from '@/lib/i18n/config';

export async function renderBotolaLeagueSection(
  competitionId: number,
  locale: Locale,
  section: 'fixtures' | 'standings',
  anchors: readonly string[],
  selectedMatchweek?: number,
) {
  const entry = findEntryByCompetitionId(competitionId);
  const competition = await getCachedCompetition(competitionId);
  if (!entry || competition?.type !== 'League') notFound();

  return renderLeaguePage(competition, entry, locale, locale, undefined, undefined, {
    section,
    anchors,
    selectedMatchweek,
  });
}
