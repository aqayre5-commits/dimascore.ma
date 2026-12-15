import {
  AFCON_U23_QUALIFYING_COMPETITION_ID,
  isAfconU23QualifyingEdition,
} from '@/lib/competitions/afcon-u23-2027';
import { getCompetitionFormat } from '@/lib/competitions/formats';
import { BRACKET_ROUND_SLUGS } from '@/lib/competitions/bracket';
import { buildCupRounds, LEAGUE_PHASE_SLUG } from '@/lib/competitions/domestic-ties';
import { resolveRedirectRoundSlug } from '@/lib/competitions/round-redirect';
import {
  BEST_THIRDS_SLUG,
  GROUP_STAGE_TEMPLATE_IDS,
  GROUPS_SLUG,
  groupStageRoundSlug,
  groupTableSlug,
  knockoutPath,
  THIRD_PLACE_SLUG,
} from '@/lib/competitions/group-stage';

export interface CompetitionRoundSnapshot {
  type: string;
  rounds: { round: string | null; roundNumber: number | null }[];
  groupLabels: string[];
}

const UEFA_CUPS = new Set([2, 3, 848]);

export function supportsCompetitionBracket(competitionId: number, seasonYear?: number): boolean {
  if (competitionId === AFCON_U23_QUALIFYING_COMPETITION_ID) {
    return seasonYear == null || isAfconU23QualifyingEdition(competitionId, seasonYear);
  }
  return (
    UEFA_CUPS.has(competitionId) ||
    (GROUP_STAGE_TEMPLATE_IDS.has(competitionId) &&
      getCompetitionFormat(competitionId)?.kind !== 'qualifiers')
  );
}

/** The same stored labels and stage model used by the fixtures and stages pickers. */
export function competitionRoundSlugs(
  competitionId: number,
  seasonYear: number,
  snapshot: CompetitionRoundSnapshot,
): { available: Set<string>; indexable: Set<string> } {
  if (snapshot.type === 'League') {
    const indexable = new Set(
      snapshot.rounds.flatMap((r) => (r.roundNumber == null ? [] : [String(r.roundNumber)])),
    );
    return { available: indexable, indexable };
  }

  const format = getCompetitionFormat(competitionId, seasonYear);
  const groupMode =
    GROUP_STAGE_TEMPLATE_IDS.has(competitionId) ||
    format?.kind === 'finals-tournament' ||
    format?.kind === 'qualifiers' ||
    (competitionId === 2 && !!format?.groups);
  const leaguePhase = !groupMode && !!format?.leaguePhase;
  if (
    !groupMode &&
    !leaguePhase &&
    !UEFA_CUPS.has(competitionId) &&
    format?.kind !== 'domestic-cup'
  ) {
    return { available: new Set(), indexable: new Set() };
  }
  const rounds = buildCupRounds(
    competitionId,
    seasonYear,
    [],
    snapshot.rounds.flatMap((r) =>
      r.round?.trim() ? [{ round: r.round, roundNumber: r.roundNumber ?? 0 }] : [],
    ),
  );
  const indexable = new Set(
    rounds.map((round) => (groupMode ? groupStageRoundSlug(round.slug) : round.slug)),
  );
  const available = new Set(indexable);
  if (leaguePhase) {
    available.add(LEAGUE_PHASE_SLUG);
    for (const slug of BRACKET_ROUND_SLUGS) available.add(slug);
  }
  if (groupMode && !isAfconU23QualifyingEdition(competitionId, seasonYear)) {
    const groups = new Set(
      snapshot.groupLabels.map(groupTableSlug).filter((slug): slug is string => !!slug),
    );
    for (const slug of groups) available.add(slug);
    if (groups.size) available.add(GROUPS_SLUG);
    if (groups.size > 1 && format?.bestThirdsAdvance) available.add(BEST_THIRDS_SLUG);
    for (const slug of knockoutPath(rounds, format)) available.add(slug);
    if (format?.thirdPlaceMatch) available.add(THIRD_PLACE_SLUG);
  }
  return { available, indexable };
}

/** Find the existing round page containing this fixture, using the same labels as the round index. */
export function competitionFixtureRoundSlug(
  competitionId: number,
  seasonYear: number,
  snapshot: CompetitionRoundSnapshot,
  fixture: CompetitionRoundSnapshot['rounds'][number],
): string | null {
  const label = fixture.round?.trim();
  if (!label) return null;
  const { available } = competitionRoundSlugs(competitionId, seasonYear, snapshot);
  if (snapshot.type === 'League') {
    // League round pages filter by the stored number, even for a named play-off stage.
    const slug = String(fixture.roundNumber ?? '');
    return available.has(slug) ? slug : null;
  }
  const [round] = buildCupRounds(
    competitionId,
    seasonYear,
    [],
    [{ round: label, roundNumber: fixture.roundNumber ?? 0 }],
  );
  if (!round) return null;
  const slug = resolveRedirectRoundSlug(competitionId, round.slug, seasonYear) ?? round.slug;
  const groupSlug = groupStageRoundSlug(slug);
  if (available.has(groupSlug)) return groupSlug;
  return available.has(slug) ? slug : null;
}
