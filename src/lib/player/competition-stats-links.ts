import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { findEntryByCompetitionId, isDomesticLeague } from '@/lib/constants/competitions-mega-menu';
import type { PlayerSeasonStat } from '@/lib/db/queries/player';
import type { Locale } from '@/lib/i18n/config';
import { competitionEditionPath } from '@/lib/seo/competition-canonical';

export type LinkedPlayerSeasonStat = PlayerSeasonStat & { competitionHref?: string };

/** Link recorded player seasons to the same edition policy the Stats routes use. */
export async function linkPlayerCompetitionStats(
  stats: readonly PlayerSeasonStat[],
  locale: Locale,
): Promise<LinkedPlayerSeasonStat[]> {
  const leagueIds = new Set(
    stats.filter((stat) => stat.competitionType === 'League').map((stat) => stat.competitionId),
  );
  const publications = new Map(
    await Promise.all(
      [...leagueIds].map(async (id) => {
        const entry = findEntryByCompetitionId(id);
        if (!entry || !isDomesticLeague(entry)) return [id, null] as const;
        const season = await resolveCompetitionSeason(id).catch(() => null);
        if (!season) return [id, null] as const;
        const years = new Set(
          season.seasons.filter((option) => option.fixtureCount > 0).map((option) => option.year),
        );
        return [id, { entry, years, currentYear: season.currentSeasonYear }] as const;
      }),
    ),
  );

  return stats.map((stat) => {
    const publication = publications.get(stat.competitionId);
    if (!publication?.years.has(stat.seasonYear)) return stat;
    const { entry, currentYear } = publication;
    return {
      ...stat,
      competitionHref: competitionEditionPath(
        entry,
        locale,
        stat.seasonYear,
        currentYear,
        '/stats',
      ),
    };
  });
}
