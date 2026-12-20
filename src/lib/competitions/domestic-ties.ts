/**
 * Group domestic-cup fixtures into ties and ordered rounds.
 * Uses the format registry (two-legged rounds) and the shared tie key from PR 1.
 */

import {
  afconU23QualifyingRoundLabel,
  isAfconU23QualifyingEdition,
} from '@/lib/competitions/afcon-u23-2027';
import { getCompetitionFormat } from '@/lib/competitions/formats';
import { slugifyRound } from '@/lib/competitions/paths';
import { canonicalRoundLabel } from '@/lib/competitions/round-labels';
import { normalizeTieRound, tieKey } from '@/lib/competitions/tie';
import { isFinished, isLive, SCORED_STATUSES_ARRAY } from '@/lib/match-status';
import type { FixtureWithTeams } from '@/lib/db/queries';
import type { RoundInfo } from '@/lib/db/queries/league';

export const EARLIER_ROUNDS_SLUG = 'earlier-rounds';

const NAMED_KNOCKOUT = [
  'final',
  'semi-finals',
  'semifinals',
  'semi-final',
  'quarter-finals',
  'quarterfinals',
  'quarter-final',
  'round-of-16',
  'round-of-32',
  'round-of-64',
  'fifth-round',
  'fourth-round',
  'third-round',
  'second-round',
  'first-round',
  'first-round-proper',
  'third-round-proper',
  'qualifying-round',
  'preliminary-round',
];

export interface CupTie {
  competitionId?: number;
  key: string;
  round: string;
  roundSlug: string;
  twoLegged: boolean;
  awayGoals?: boolean;
  /** Chronological; a third fixture in a single-leg round is treated as a replay. */
  fixtures: FixtureWithTeams[];
  homeTeamId: number;
  awayTeamId: number;
}

export interface CupRound {
  label: string;
  slug: string;
  earlier: boolean;
  twoLegged: boolean;
  ties: CupTie[];
  fixtures: FixtureWithTeams[];
}

function kickoffTime(f: FixtureWithTeams): number {
  const v = f.kickoffAt;
  return v instanceof Date ? v.getTime() : new Date(v).getTime();
}

function isTwoLeggedRound(competitionId: number, seasonYear: number, roundLabel: string): boolean {
  const format = getCompetitionFormat(competitionId, seasonYear);
  if (format?.allRoundsTwoLegged) return true;
  const listed = format?.twoLeggedRounds ?? [];
  const key = normalizeTieRound(roundLabel);
  return listed.some((name) => normalizeTieRound(name) === key);
}

function isNamedKnockout(label: string): boolean {
  const slug = slugifyRound(label);
  return (
    NAMED_KNOCKOUT.includes(slug) ||
    /round-of-\d+|semi|quarter|final|qualifying|preliminary/.test(slug)
  );
}

/** Stable display order: configured format order, else later knockout rounds last. */
const FALLBACK_ORDER = [
  'qualifying-round',
  'preliminary-round',
  'first-round',
  'first-round-proper',
  'second-round',
  'third-round',
  'third-round-proper',
  'fourth-round',
  'fifth-round',
  'round-of-256',
  'round-of-128',
  'round-of-64',
  'round-of-32',
  'knockout-round-play-offs',
  'knockout-play-offs',
  'round-of-16',
  'quarter-finals',
  'quarterfinals',
  'semi-finals',
  'semifinals',
  'final',
];

/** UEFA league-phase matchday ("League Stage - 5"); not a knockout round. */
export const LEAGUE_PHASE_SLUG = 'league-phase';
const LEAGUE_STAGE_RE = /^league[- ](stage|phase)\s*-\s*(\d+)$/i;

/** One name for the UEFA league-phase cups' two-leg play-off round, however the feed labels it. */
export const KNOCKOUT_PLAYOFFS_LABEL = 'Knockout play-offs';
export const KNOCKOUT_PLAYOFFS_SLUG = 'knockout-play-offs';

/**
 * Production labels the UCL / UEL / UECL play-off round "Round of 32" (2025/26) or
 * "Knockout Round Play-offs" (earlier editions). Both are the knockout play-offs.
 */
export function canonicalUefaRound(label: string): string {
  const slug = slugifyRound(label);
  if (
    slug === 'round-of-32' ||
    slug === 'knockout-round-play-offs' ||
    slug === 'knockout-play-offs'
  ) {
    return KNOCKOUT_PLAYOFFS_LABEL;
  }
  return label;
}

export function leaguePhaseMatchday(label: string | null | undefined): number | null {
  const m = LEAGUE_STAGE_RE.exec((label ?? '').trim());
  return m ? Number(m[2]) : null;
}

/** UEFA qualifying rounds ("1st Qualifying Round", "Preliminary Round", qualifying "Play-offs"). */
export function isQualifyingRound(label: string | null | undefined): boolean {
  const slug = slugifyRound(label ?? '');
  return /qualifying|preliminary/.test(slug) || isQualifyingPlayoffs(slug);
}

/** The August qualifying play-off round ("Play-offs", "Playoff round", "Play-off Round"). */
function isQualifyingPlayoffs(slug: string): boolean {
  return /^play-?offs?(-round)?$/.test(slug);
}

function rankRound(label: string): number {
  const slug = slugifyRound(label);
  // European cups: qualifying → play-offs → league-phase matchdays → knockout rounds.
  const q = /^(\d+)(st|nd|rd|th)-qualifying-round$/.exec(slug);
  if (q) return -3 + Number(q[1]) / 10;
  if (isQualifyingPlayoffs(slug)) return -1.5;
  const md = leaguePhaseMatchday(label);
  if (md != null) return -1 + md / 100;
  const i = FALLBACK_ORDER.indexOf(slug);
  return i === -1 ? 50 : i;
}

export function buildCupRounds(
  competitionId: number,
  seasonYear: number,
  fixtures: FixtureWithTeams[],
  roundInfos: RoundInfo[] = [],
): CupRound[] {
  const uefaPhase = getCompetitionFormat(competitionId, seasonYear)?.leaguePhase != null;
  const afconU23Qualifying = isAfconU23QualifyingEdition(competitionId, seasonYear);
  const nameOf = (raw: string) => {
    if (afconU23Qualifying) return afconU23QualifyingRoundLabel(raw);
    const name = canonicalRoundLabel(raw);
    return uefaPhase ? canonicalUefaRound(name) : name;
  };
  const byLabel = new Map<string, FixtureWithTeams[]>();
  for (const f of fixtures) {
    const label = nameOf((f.round ?? '').trim() || 'Round');
    const list = byLabel.get(label) ?? [];
    list.push(f);
    byLabel.set(label, list);
  }
  for (const info of roundInfos) {
    const label = nameOf((info.round ?? '').trim());
    if (label && !byLabel.has(label)) byLabel.set(label, []);
  }

  const labels = [...byLabel.keys()].sort(
    (a, b) => rankRound(a) - rankRound(b) || a.localeCompare(b),
  );

  // Coupe du Trône and similar: fold unverified preliminary/regional names together.
  const format = getCompetitionFormat(competitionId, seasonYear);
  const groupEarlier = format?.unverified?.some((u) => /round/i.test(u)) ?? false;

  const earlierFixtures: FixtureWithTeams[] = [];
  const earlierLabels: string[] = [];
  const rounds: CupRound[] = [];

  for (const label of labels) {
    const list = (byLabel.get(label) ?? []).slice().sort((a, b) => kickoffTime(a) - kickoffTime(b));
    if (groupEarlier && !isNamedKnockout(label)) {
      earlierLabels.push(label);
      earlierFixtures.push(...list);
      continue;
    }
    rounds.push(makeRound(competitionId, seasonYear, label, slugifyRound(label), false, list));
  }

  if (earlierFixtures.length > 0 || earlierLabels.length > 0) {
    rounds.unshift(
      makeRound(
        competitionId,
        seasonYear,
        'Earlier rounds',
        EARLIER_ROUNDS_SLUG,
        true,
        earlierFixtures,
      ),
    );
  }

  return rounds;
}

function makeRound(
  competitionId: number,
  seasonYear: number,
  label: string,
  slug: string,
  earlier: boolean,
  fixtures: FixtureWithTeams[],
): CupRound {
  const twoLegged = !earlier && isTwoLeggedRound(competitionId, seasonYear, label);
  const ties = groupTies(competitionId, seasonYear, label, slug, twoLegged, fixtures);
  return { label, slug, earlier, twoLegged, ties, fixtures };
}

function groupTies(
  competitionId: number,
  seasonYear: number,
  label: string,
  slug: string,
  twoLegged: boolean,
  fixtures: FixtureWithTeams[],
): CupTie[] {
  const awayGoals = getCompetitionFormat(competitionId, seasonYear)?.awayGoals;
  const groups = new Map<string, FixtureWithTeams[]>();
  for (const f of fixtures) {
    if (f.homeTeamId == null || f.awayTeamId == null) continue;
    const key = tieKey({
      competitionId,
      seasonYear,
      round: label,
      homeTeamId: f.homeTeamId,
      awayTeamId: f.awayTeamId,
    });
    const list = groups.get(key) ?? [];
    list.push(f);
    groups.set(key, list);
  }

  const ties: CupTie[] = [];
  for (const [key, list] of groups) {
    const sorted = list.slice().sort((a, b) => kickoffTime(a) - kickoffTime(b));
    const first = sorted[0];
    ties.push({
      key,
      round: label,
      roundSlug: slug,
      twoLegged,
      awayGoals,
      competitionId,
      fixtures: sorted,
      homeTeamId: first.homeTeamId!,
      awayTeamId: first.awayTeamId!,
    });
  }
  return ties.sort((a, b) => kickoffTime(a.fixtures[0]) - kickoffTime(b.fixtures[0]));
}

export function findCupRound(
  rounds: CupRound[],
  slug: string | null | undefined,
): CupRound | undefined {
  if (!slug) return undefined;
  return rounds.find((r) => r.slug === slug);
}

/** Active stage: live round, else next upcoming, else last completed. */
export function defaultCupRound(rounds: CupRound[], now: Date): CupRound | undefined {
  if (rounds.length === 0) return undefined;
  const nowMs = now.getTime();
  const live = rounds.find((r) => r.fixtures.some((f) => isLive(f.statusCode)));
  if (live) return live;
  const upcoming = rounds.find((r) =>
    r.fixtures.some((f) => !isFinished(f.statusCode) && kickoffTime(f) >= nowMs),
  );
  if (upcoming) return upcoming;
  for (let i = rounds.length - 1; i >= 0; i--) {
    if (rounds[i].fixtures.some((f) => isFinished(f.statusCode))) return rounds[i];
  }
  return rounds[rounds.length - 1];
}

/** Finished editions open on the last played round, even if later slots exist. */
export function defaultCupFixtureRound(
  rounds: CupRound[],
  now: Date,
  seasonOver: boolean,
): CupRound | undefined {
  const fallback = defaultCupRound(rounds, now) ?? rounds[0];
  if (!seasonOver) return fallback;
  return (
    rounds.findLast((round) => round.fixtures.some((fixture) => isFinished(fixture.statusCode))) ??
    fallback
  );
}

export function fixtureLegLabel(
  tie: CupTie,
  fixture: FixtureWithTeams,
): 'first' | 'second' | 'replay' | null {
  const index = tie.fixtures.findIndex((f) => f.id === fixture.id);
  if (index < 0) return null;
  if (tie.twoLegged) {
    if (index === 0) return 'first';
    if (index === 1) return 'second';
    return 'replay';
  }
  if (tie.fixtures.length < 2) return null;
  return index > 0 ? 'replay' : null;
}

const hasResult = (fixture: FixtureWithTeams) =>
  (SCORED_STATUSES_ARRAY as readonly string[]).includes(fixture.statusCode) &&
  fixture.homeScore != null &&
  fixture.awayScore != null;

function shootoutWinner(fixture: FixtureWithTeams): number | null {
  if (
    fixture.statusCode !== 'PEN' ||
    fixture.homeScorePen == null ||
    fixture.awayScorePen == null ||
    fixture.homeScorePen === fixture.awayScorePen
  )
    return null;
  return fixture.homeScorePen > fixture.awayScorePen ? fixture.homeTeamId : fixture.awayTeamId;
}

export function singleMatchWinner(fixture: FixtureWithTeams): number | null {
  if (!hasResult(fixture)) return null;
  if (fixture.homeScore === fixture.awayScore) return shootoutWinner(fixture);
  return fixture.homeScore! > fixture.awayScore! ? fixture.homeTeamId : fixture.awayTeamId;
}

/** An unresolved or incomplete leg never declares a winner. */
export function cupTieWinner(tie: CupTie): number | null {
  const { fixtures, homeTeamId: home, awayTeamId: away } = tie;
  if (!tie.twoLegged) return fixtures.length === 1 ? singleMatchWinner(fixtures[0]) : null;
  if (fixtures.length !== 2 || !fixtures.every(hasResult)) return null;
  const aggregate = (team: number) =>
    fixtures.reduce((sum, f) => sum + (f.homeTeamId === team ? f.homeScore! : f.awayScore!), 0);
  const diff = aggregate(home) - aggregate(away);
  if (diff) return diff > 0 ? home : away;

  if (tie.awayGoals || tie.competitionId === 12 || tie.competitionId === 20) {
    const road = (team: number) =>
      fixtures.reduce((sum, f) => sum + (f.awayTeamId === team ? f.awayScore! : 0), 0);
    const awayDiff = road(home) - road(away);
    if (awayDiff) return awayDiff > 0 ? home : away;
  }

  return shootoutWinner(fixtures[1]);
}
