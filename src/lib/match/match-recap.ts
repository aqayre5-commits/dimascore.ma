import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import type { MatchEvent } from '@/lib/db/queries/match-detail';
import { verifiedArabicPlayerName } from '@/lib/i18n/localized-names';
import {
  chronological,
  eventKind,
  isGoalKind,
  isShootout,
  isVarOverturn,
  minuteKey,
  minuteLabel,
  shortPlayerName,
} from './match-view';

type Score = [number | null, number | null];
type Side = 0 | 1;

interface RecapInput {
  status: string;
  teams: [{ id: number; name: string }, { id: number; name: string }];
  score: Score;
  penalties: Score;
  events: MatchEvent[];
  locale: string;
  competitionId?: number;
}

type MomentKey =
  | 'redDefeat'
  | 'red'
  | 'comeback'
  | 'comebackPlayer'
  | 'lateWin'
  | 'lateWinPlayer'
  | 'lateDraw'
  | 'lateDrawPlayer'
  | 'shootout'
  | 'openingGoal'
  | 'openingTeam'
  | 'openingOwnGoal'
  | 'missedPenalty';

type Moment = { key: MomentKey; values?: Record<string, string> };
type Goal = { event: MatchEvent; side: Side; score: [number, number]; ownGoal: boolean };

// The match recap uses this verified spelling without changing the player's existing profile H1.
// https://snrtnews.com/ar/article/157085
const RECAP_ARABIC_NAMES: Readonly<Partial<Record<number, string>>> = { 146786: 'عبد الله خفيفي' };
const ARABIC_RECAP_PLAYER_IDS = new Set([1100, 161904]); // Haaland and Barcola

function playerName(event: MatchEvent, locale: string, useVerifiedArabic: boolean) {
  const { id, name: names } = event.player ?? {};
  const verified =
    id != null && (useVerifiedArabic || ARABIC_RECAP_PLAYER_IDS.has(id))
      ? (RECAP_ARABIC_NAMES[id] ?? verifiedArabicPlayerName(id, locale))
      : undefined;
  const name = verified || names?.[locale]?.trim() || names?.en?.trim();
  return name && !/^(unknown(?: player)?|n\/a|null|[-–—]+)$/i.test(name)
    ? shortPlayerName(name)
    : null;
}

/** Only use a goal sequence that accounts for the entire official score. */
export function confirmedGoals(events: MatchEvent[], homeId: number, official: [number, number]) {
  const running: [number, number] = [0, 0];
  const goals: Goal[] = [];
  for (const event of events) {
    const kind = eventKind(event);
    if (!isGoalKind(kind) || isVarOverturn(event.detail)) continue;
    const side = event.teamId === homeId ? 0 : 1;
    running[side]++;
    goals.push({ event, side, score: [...running], ownGoal: kind === 'ownGoal' });
  }
  return running[0] === official[0] && running[1] === official[1] ? goals : [];
}

function selectMoment(
  matchEvents: MatchEvent[],
  teams: RecapInput['teams'],
  score: [number, number],
  locale: string,
  useVerifiedArabic: boolean,
): Moment | null {
  const goals = confirmedGoals(matchEvents, teams[0].id, score);
  const winner = score[0] === score[1] ? null : score[0] > score[1] ? 0 : 1;
  const loser = winner === 0 ? 1 : 0;
  const redCards = matchEvents.flatMap((event) => {
    const kind = eventKind(event);
    if (kind !== 'redCard' && kind !== 'secondYellow') return [];
    const player = playerName(event, locale, useVerifiedArabic);
    return player ? [{ event, player }] : [];
  });
  const matchRed = redCards.find(({ event }) => {
    if (winner == null || teams[loser].id !== event.teamId || goals.length === 0) return false;
    const prior = goals.findLast(({ event: goal }) => minuteKey(goal) < minuteKey(event))?.score;
    return !prior || Math.abs(prior[0] - prior[1]) <= 1;
  });
  if (matchRed) return { key: 'redDefeat', values: { player: matchRed.player } };

  const decisiveGoal =
    winner == null
      ? goals.findLast(({ score }) => score[0] === score[1])
      : goals.findLast(({ side, score }) => side === winner && score[winner] - score[loser] === 1);
  const scorer =
    decisiveGoal && !decisiveGoal.ownGoal
      ? playerName(decisiveGoal.event, locale, useVerifiedArabic)
      : null;
  if (winner != null && goals.some(({ score }) => score[winner] < score[loser])) {
    return scorer ? { key: 'comebackPlayer', values: { player: scorer } } : { key: 'comeback' };
  }
  if (decisiveGoal && decisiveGoal.event.minute >= 80) {
    if (winner == null) {
      return scorer ? { key: 'lateDrawPlayer', values: { player: scorer } } : { key: 'lateDraw' };
    }
    return scorer ? { key: 'lateWinPlayer', values: { player: scorer } } : { key: 'lateWin' };
  }

  const opening = goals[0];
  if (opening) {
    if (opening.ownGoal) return { key: 'openingOwnGoal' };
    const player = playerName(opening.event, locale, useVerifiedArabic);
    return player
      ? { key: 'openingGoal', values: { player } }
      : { key: 'openingTeam', values: { minute: minuteLabel(opening.event) } };
  }

  const red = redCards[0];
  if (red) {
    const inDefeat = winner != null && teams[loser].id === red.event.teamId;
    return { key: inDefeat ? 'redDefeat' : 'red', values: { player: red.player } };
  }
  for (const event of matchEvents) {
    if (eventKind(event) !== 'missedPenalty') continue;
    const player = playerName(event, locale, useVerifiedArabic);
    if (player) return { key: 'missedPenalty', values: { player } };
  }
  return null;
}

export function buildMatchRecap({
  status,
  score: [homeScore, awayScore],
  penalties: [homePen, awayPen],
  teams,
  events,
  locale,
  competitionId,
}: RecapInput): { moment: Moment; score: { home: number; away: number } } | null {
  const phase = status.toUpperCase();
  if (!['FT', 'AET', 'PEN'].includes(phase) || homeScore == null || awayScore == null) return null;
  const score = { home: homeScore, away: awayScore };

  if (phase === 'PEN') {
    if (homePen == null || awayPen == null || homePen === awayPen) return null;
    return {
      moment: {
        key: 'shootout',
        values: {
          team: teams[homePen > awayPen ? 0 : 1].name,
          score: `${Math.max(homePen, awayPen)}-${Math.min(homePen, awayPen)}`,
        },
      },
      score,
    };
  }

  const matchEvents = chronological(
    events.filter((event) => teams.some(({ id }) => id === event.teamId) && !isShootout(event)),
  );
  const moment = selectMoment(
    matchEvents,
    teams,
    [homeScore, awayScore],
    locale,
    competitionId === LEAGUE_IDS.BOTOLA_PRO_1 && locale === 'ar',
  );
  return moment ? { moment, score } : null;
}
