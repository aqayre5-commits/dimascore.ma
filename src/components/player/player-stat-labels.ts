import { editionYearLabel, SINGLE_YEAR_EDITION_IDS } from '@/lib/competitions/group-stage';
import type { PlayerSeasonStat } from '@/lib/db/queries/player';
import type { Locale } from '@/lib/i18n/config';
import { formatSeason } from '@/lib/utils/date';
import { getLocalizedCompetitionName } from '@/lib/constants/competition-names-i18n';
import { teamLabel } from '@/lib/i18n/localized-names';

const AFCON_QUALIFIERS_ID = 36;

export function playerEditionLabel(competitionId: number | null, year: number): string {
  if (competitionId === AFCON_QUALIFIERS_ID) return String(year);
  return competitionId != null && SINGLE_YEAR_EDITION_IDS.has(competitionId)
    ? editionYearLabel(competitionId, year)
    : formatSeason(year);
}

export function playerStatEdition(stat: PlayerSeasonStat): string {
  if (
    stat.seasonStartDate &&
    stat.seasonEndDate &&
    stat.seasonStartDate.slice(0, 4) === stat.seasonEndDate.slice(0, 4)
  ) {
    return editionYearLabel(stat.competitionId, stat.seasonYear);
  }
  return playerEditionLabel(stat.competitionId, stat.seasonYear);
}

export function playerStatTeam(stat: PlayerSeasonStat, locale: Locale) {
  return teamLabel(
    {
      id: stat.teamId,
      name: stat.teamName,
      countryCode: stat.teamCountryCode,
      isNational: stat.teamIsNational,
    },
    locale,
  );
}

export function playerStatCompetition(stat: PlayerSeasonStat, locale: Locale) {
  return getLocalizedCompetitionName(
    {
      id: stat.competitionId,
      name: stat.competitionName,
      slug: '',
    },
    locale,
  );
}

export function playerStatKey(stat: PlayerSeasonStat) {
  return `${stat.seasonYear}-${stat.competitionId}-${stat.teamId}`;
}

export function orderedPlayerStats<T extends PlayerSeasonStat>(
  stats: readonly T[],
  currentTeamId?: number,
): T[] {
  return [...stats].sort(
    (first, second) =>
      second.seasonYear - first.seasonYear ||
      Number(second.teamId === currentTeamId) - Number(first.teamId === currentTeamId) ||
      (second.metrics.appearances ?? -1) - (first.metrics.appearances ?? -1) ||
      first.competitionId - second.competitionId ||
      first.teamId - second.teamId,
  );
}

/** Use the most recent club season even when some headline metrics are unavailable. */
export function playerSeasonHighlight<T extends PlayerSeasonStat>(
  ordered: readonly T[],
  currentClubId?: number,
): T | undefined {
  const latest = ordered.find((stat) => !stat.teamIsNational) ?? ordered[0];
  if (!latest) return undefined;

  const candidates = ordered.filter(
    (stat) =>
      stat.seasonYear === latest.seasonYear && stat.teamIsNational === latest.teamIsNational,
  );
  const hasReportedMetrics = (stat: PlayerSeasonStat) =>
    Object.values(stat.metrics).some((value) => value != null);

  return (
    candidates.find((stat) => stat.teamId === currentClubId && hasReportedMetrics(stat)) ??
    candidates.find(hasReportedMetrics) ??
    latest
  );
}
