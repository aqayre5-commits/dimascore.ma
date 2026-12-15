import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { findEntryByCompetitionId } from '@/lib/constants/competitions-mega-menu';
import type { Locale } from '@/lib/i18n/config';
import { competitionEditionPath } from '@/lib/seo/competition-canonical';

/** Current club fixtures can confirm league membership only in the current published edition. */
export async function resolveBotolaEditionLink(
  locale: Locale,
  section: '/standings' | '/stats',
  verifiedYears: readonly number[],
  currentClubYears: readonly number[] = [],
): Promise<{ href: string; year: number } | null> {
  if (verifiedYears.length === 0 && currentClubYears.length === 0) return null;

  const entry = findEntryByCompetitionId(LEAGUE_IDS.BOTOLA_PRO_1);
  if (!entry) return null;
  const publication = await resolveCompetitionSeason(LEAGUE_IDS.BOTOLA_PRO_1).catch(() => null);
  if (!publication) return null;

  const { currentSeasonYear, seasons } = publication;
  const edition = seasons.find(
    ({ year, fixtureCount }) =>
      fixtureCount > 0 &&
      (verifiedYears.includes(year) ||
        (year === currentSeasonYear && currentClubYears.includes(year))),
  );
  if (!edition) return null;

  return {
    href: competitionEditionPath(entry, locale, edition.year, currentSeasonYear, section),
    year: edition.year,
  };
}
