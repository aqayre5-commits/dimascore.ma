/**
 * Pure model for the match centre (template "DimaScore Match Events"): incidents, stat rows,
 * the line-ups pitch and the live table. No React and no clock reads, so the server render and
 * the client (live) render produce the same output from the same props.
 */
import type {
  LineupPlayer,
  MatchEvent,
  MatchLineup,
  MatchTeamStats,
} from '@/lib/db/queries/match-detail';
import { coercePlayerId, keyLineups, normPlayerName, withStablePlayerIds } from './player-identity';
import {
  eventKind,
  isShootout,
  isVarOverturn,
  KEY_MOMENT_CAP,
  minuteKey,
  parseFormation,
  statNumber,
} from './match-view';

export type Side = 0 | 1;
export type Phase = 'upcoming' | 'live' | 'halftime' | 'finished' | 'interrupted';

// ── Incidents (Events tab, Key moments, header scorers, pitch badges) ─────────────────────

export type IncidentKind =
  | 'goal'
  | 'penaltyGoal'
  | 'ownGoal'
  | 'missedPenalty'
  | 'yellow'
  | 'secondYellow'
  | 'red'
  | 'sub'
  | 'var';

export interface Incident {
  key: string;
  minute: number;
  extra: number | null;
  /** Side the incident belongs to (the team credited with a goal, the team of a booked player). */
  side: Side;
  kind: IncidentKind;
  playerId: number | null;
  player: string | null;
  playerSlug?: string;
  /** Assist (goals). */
  assist: string | null;
  assistSlug?: string;
  /** Substitutions: the player coming on / going off. */
  inId: number | null;
  inName: string | null;
  inSlug?: string;
  outId: number | null;
  outName: string | null;
  outSlug?: string;
  /** VAR: the feed's decision text ("Goal cancelled", "Penalty confirmed"…). */
  detail: string | null;
  /** Score after a counted goal. */
  score: [number, number] | null;
}

export type IncidentFilter = 'all' | 'goals' | 'cards' | 'sub';

export const isGoal = (k: IncidentKind): k is 'goal' | 'penaltyGoal' | 'ownGoal' =>
  k === 'goal' || k === 'penaltyGoal' || k === 'ownGoal';
export const isCard = (k: IncidentKind) => k === 'yellow' || k === 'secondYellow' || k === 'red';

export function incidentFilter(k: IncidentKind): IncidentFilter | null {
  if (isGoal(k) || k === 'missedPenalty' || k === 'var') return 'goals';
  if (isCard(k)) return 'cards';
  if (k === 'sub') return 'sub';
  return null;
}

// Defensive: the events feed can carry a player whose name map is missing (unknown player row,
// or an older cached API response), and one bad row must not take the whole match centre down.
const nameOf = (n: { name: Record<string, string> | null } | null, locale: string) => {
  const names = n?.name;
  if (!names || typeof names !== 'object') return null;
  return names[locale] || names.en || Object.values(names).find((v) => !!v) || null;
};

/**
 * Events in chronological order as incidents. The substitution feed is not consistent about which
 * of `player` / `assist` is the incoming player, so the line-up decides: the incoming player is
 * the one listed among the substitutes. Shoot-out kicks are left out (they are not match events).
 */
export function buildIncidents(
  events: MatchEvent[],
  homeTeamId: number,
  lineups: MatchLineup[],
  locale: string,
): Incident[] {
  const keyed = keyLineups(lineups);
  const namesByTeam = new Map<number, Map<string, number | null>>();
  const bench = new Set<number>();
  for (const l of keyed) {
    const names = new Map<string, number | null>();
    for (const p of [...l.starters, ...l.substitutes]) {
      const key = normPlayerName(p.name);
      if (!key) continue;
      // A repeated name is ambiguous: attach the event to nobody rather than the wrong shirt.
      names.set(key, names.has(key) ? null : coercePlayerId(p.id));
    }
    namesByTeam.set(l.teamId, names);
    for (const p of l.substitutes) {
      const id = coercePlayerId(p.id);
      if (id != null) bench.add(id);
    }
  }
  const resolveId = (teamId: number | null, rawId: unknown, name: string | null): number | null => {
    const id = coercePlayerId(rawId);
    if (id != null) return id;
    const key = normPlayerName(name);
    if (teamId == null || !key) return null;
    return namesByTeam.get(teamId)?.get(key) ?? null;
  };
  const named = (who: MatchEvent['player'], teamId: number | null) => {
    if (!who) return null;
    const name = nameOf(who, locale);
    return { id: resolveId(teamId, who.id, name), name, slug: who.slug };
  };

  const sorted = events
    .map((e, i) => ({ e, i }))
    .sort((a, b) => minuteKey(a.e) - minuteKey(b.e) || a.i - b.i)
    .map((x) => x.e);
  let h = 0;
  let a = 0;
  const out: Incident[] = [];
  for (const e of sorted) {
    if (isShootout(e)) continue;
    const k = eventKind(e);
    if (k === 'other') continue;
    const side: Side = e.teamId === homeTeamId ? 0 : 1;
    // Own goals are credited to the team that benefits; the scorer is on the other side.
    const squadTeamId =
      k === 'ownGoal' ? (keyed.find((l) => l.teamId !== e.teamId)?.teamId ?? null) : e.teamId;
    const who = named(e.player, squadTeamId);
    const base: Incident = {
      key: String(e.id),
      minute: e.minute,
      extra: e.extraMinute,
      side,
      kind: 'goal',
      playerId: who?.id ?? null,
      player: who?.name ?? null,
      playerSlug: who?.slug,
      assist: null,
      inId: null,
      inName: null,
      outId: null,
      outName: null,
      detail: null,
      score: null,
    };
    if (k === 'goal' || k === 'penaltyGoal' || k === 'ownGoal') {
      if (side === 0) h++;
      else a++;
      const assist = k === 'goal' ? named(e.assist, e.teamId) : null;
      out.push({
        ...base,
        kind: k,
        assist: assist?.name ?? null,
        assistSlug: assist?.slug,
        score: [h, a],
      });
    } else if (k === 'missedPenalty') {
      out.push({ ...base, kind: 'missedPenalty' });
    } else if (k === 'yellowCard' || k === 'secondYellow' || k === 'redCard') {
      out.push({
        ...base,
        kind: k === 'yellowCard' ? 'yellow' : k === 'secondYellow' ? 'secondYellow' : 'red',
      });
    } else if (k === 'substitution') {
      const p = who;
      const q = named(e.assist, e.teamId);
      // Default (current feed): player = going off, assist = coming on.
      let on = q;
      let off = p;
      if (p && p.id != null && bench.has(p.id) && !(q && q.id != null && bench.has(q.id))) {
        on = p;
        off = q;
      }
      out.push({
        ...base,
        kind: 'sub',
        playerId: on?.id ?? null,
        player: on?.name ?? null,
        playerSlug: on?.slug,
        inId: on?.id ?? null,
        inName: on?.name ?? null,
        inSlug: on?.slug,
        outId: off?.id ?? null,
        outName: off?.name ?? null,
        outSlug: off?.slug,
      });
    } else if (k === 'var') {
      out.push({ ...base, kind: 'var', detail: e.detail });
    }
  }
  return out;
}

/**
 * Overview "Key moments" (chronological incidents in, newest first out, at most `cap`): goals,
 * red cards (a second yellow arrives as a red), missed penalties and VAR overturns. Yellows,
 * substitutions and VAR confirmations stay on the Events tab.
 */
export function keyMomentIncidents(
  incidents: Incident[],
  cap: number = KEY_MOMENT_CAP,
): Incident[] {
  return incidents
    .filter(
      (i) =>
        isGoal(i.kind) ||
        i.kind === 'missedPenalty' ||
        i.kind === 'red' ||
        i.kind === 'secondYellow' ||
        (i.kind === 'var' && isVarOverturn(i.detail)),
    )
    .reverse()
    .slice(0, cap);
}

export const minuteText = (i: Pick<Incident, 'minute' | 'extra'>) =>
  i.extra ? `${i.minute}+${i.extra}′` : `${i.minute}′`;

/** Goals per side for the header lines under the team names ("Neto 46′"). */
export function scorers(incidents: Incident[], side: Side): Incident[] {
  return incidents.filter((i) => isGoal(i.kind) && i.side === side);
}

/** One hero line: a player and the minutes they scored (own goals are a separate line). */
export interface HeroScorerGoal {
  key: string;
  minute: number;
  extra: number | null;
  kind: 'goal' | 'penaltyGoal' | 'ownGoal';
}

export interface HeroScorerLine {
  key: string;
  player: string | null;
  playerId: number | null;
  ownGoal: boolean;
  goals: HeroScorerGoal[];
}

/**
 * Group a side's goals into hero lines: one line per player, minutes in chronological order,
 * ordered by each player's first goal. Own goals stay on their own line so they are not mixed
 * with that player's goals for their own team.
 */
export function groupHeroScorers(incidents: Incident[], side: Side): HeroScorerLine[] {
  const lines: HeroScorerLine[] = [];
  const index = new Map<string, HeroScorerLine>();
  for (const g of scorers(incidents, side)) {
    const ownGoal = g.kind === 'ownGoal';
    const id =
      g.playerId != null
        ? `id:${g.playerId}:${ownGoal ? 'og' : 'g'}`
        : g.player
          ? `name:${g.player}:${ownGoal ? 'og' : 'g'}`
          : `anon:${g.key}`;
    let line = index.get(id);
    if (!line) {
      line = { key: g.key, player: g.player, playerId: g.playerId, ownGoal, goals: [] };
      index.set(id, line);
      lines.push(line);
    }
    const kind = g.kind;
    if (!isGoal(kind)) continue;
    line.goals.push({ key: g.key, minute: g.minute, extra: g.extra, kind });
  }
  return lines;
}

export type HeroScorerTags = { penalty: string; ownGoal: string };

/** Minutes of one line, each mark bound to its minute: "64′ 84′ (P)". Always LTR. */
export function formatHeroScorerMinutes(line: HeroScorerLine, tags: HeroScorerTags): string {
  return line.goals
    .map((g) => {
      const min = minuteText(g);
      // NBSP keeps "84′ (P)" together when a long line wraps.
      if (g.kind === 'penaltyGoal') return `${min} ${tags.penalty}`;
      if (g.kind === 'ownGoal') return `${min} ${tags.ownGoal}`;
      return min;
    })
    .join(' ');
}

/** "Jordan Henderson 2′ 70′", "Mbappé 64′ 84′ (P)", "Greaves 56′ (OG)". */
export function formatHeroScorerLine(line: HeroScorerLine, tags: HeroScorerTags): string {
  return [line.player ?? '', formatHeroScorerMinutes(line, tags)].filter(Boolean).join(' ');
}

/** Max scorer lines (players) on the hero card; the rest is a quiet +N that links to Events. */
export const HERO_SCORER_LIMIT = 5;

export function heroScorers(incidents: Incident[], side: Side) {
  const all = groupHeroScorers(incidents, side);
  return {
    shown: all.slice(0, HERO_SCORER_LIMIT),
    hidden: Math.max(0, all.length - HERO_SCORER_LIMIT),
  };
}

// ── Stats ─────────────────────────────────────────────────────────────────────────────────

export type MetricKey =
  | 'xg'
  | 'shots'
  | 'onTarget'
  | 'corners'
  | 'possession'
  | 'passes'
  | 'accurate'
  | 'yellow'
  | 'reds';

export interface Metric {
  key: MetricKey;
  home: number;
  away: number;
  homeText: string;
  awayText: string;
  /** Home share of the bar in %, or null when both are 0 (the template draws no bar). */
  share: number | null;
}

export type MetricGroup = 'attack' | 'passing' | 'discipline';

const FEED: Record<Exclude<MetricKey, 'yellow' | 'reds'>, Parameters<typeof statNumber>[1]> = {
  xg: 'xg',
  shots: 'totalShots',
  onTarget: 'shotsOnTarget',
  corners: 'corners',
  possession: 'possession',
  passes: 'totalPasses',
  accurate: 'accuratePasses',
};

export const METRIC_GROUPS: Array<{ id: MetricGroup; keys: MetricKey[] }> = [
  { id: 'attack', keys: ['xg', 'shots', 'onTarget', 'corners'] },
  { id: 'passing', keys: ['possession', 'passes', 'accurate'] },
  { id: 'discipline', keys: ['yellow', 'reds'] },
];
export const KEY_METRICS: MetricKey[] = ['xg', 'shots', 'onTarget', 'possession'];

function fmtMetric(key: MetricKey, n: number, numberLocale: string) {
  if (key === 'xg')
    return n.toLocaleString(numberLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${Math.round(n).toLocaleString(numberLocale)}${key === 'possession' ? '%' : ''}`;
}

/**
 * One stat row. Feed stats come from the team statistics; the discipline rows count the cards in
 * the events (as the template does), falling back to the feed totals when there are no events.
 * Null when the value is not known for either side (xG and possession need both sides).
 */
export function metric(
  key: MetricKey,
  stats: { home: MatchTeamStats | null; away: MatchTeamStats | null },
  incidents: Incident[] | null,
  numberLocale: string,
): Metric | null {
  let h: number | null;
  let a: number | null;
  if (key === 'yellow' || key === 'reds') {
    if (incidents && incidents.length > 0) {
      const count = (side: Side) =>
        incidents.filter(
          (i) =>
            i.side === side &&
            (key === 'yellow'
              ? i.kind === 'yellow'
              : i.kind === 'red' || i.kind === 'secondYellow'),
        ).length;
      h = count(0);
      a = count(1);
    } else {
      const feedKey = key === 'yellow' ? 'yellowCards' : 'redCards';
      h = stats.home ? statNumber(stats.home.stats, feedKey) : null;
      a = stats.away ? statNumber(stats.away.stats, feedKey) : null;
      if (h == null && a == null) return null;
    }
  } else {
    h = stats.home ? statNumber(stats.home.stats, FEED[key]) : null;
    a = stats.away ? statNumber(stats.away.stats, FEED[key]) : null;
    if (h == null && a == null) return null;
    if ((key === 'xg' || key === 'possession') && (h == null || a == null)) return null;
  }
  const hv = h ?? 0;
  const av = a ?? 0;
  const both = hv + av;
  return {
    key,
    home: hv,
    away: av,
    homeText: fmtMetric(key, hv, numberLocale),
    awayText: fmtMetric(key, av, numberLocale),
    share: both > 0 ? (100 * hv) / both : null,
  };
}

// ── Line-ups pitch ───────────────────────────────────────────────────────────────────────

export interface PitchPlayer {
  id: number;
  slug?: string;
  name: string;
  short: string;
  num: number | null;
  /** Provider position ("G", "D", "M", "F"). Used for kit role, never the shirt number. */
  pos: string | null;
  /** 0 keeper, 1 defender, 2 midfielder, 3 forward (null for substitutes). */
  role: 0 | 1 | 2 | 3 | null;
}

export interface PitchSide {
  formation: string;
  /** Starting XI ids in pitch order: row by row from the keeper, left to right. */
  xi: number[];
  /** Row sizes including the keeper row ([1, 4, 2, 3, 1]); null when no pitch can be drawn. */
  rows: number[] | null;
  bench: number[];
  players: Record<number, PitchPlayer>;
}

/** "A. Maitland-Niles" → "Maitland-Niles"; keeps one-word names. For the small pitch labels. */
export function shortName(name: string | null | undefined): string {
  const trimmed = name?.trim() ?? '';
  if (!trimmed) return '';
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return trimmed;
  const last = parts[parts.length - 1];
  return last.length <= 3 ? parts.slice(-2).join(' ') : last;
}

const gridOf = (p: LineupPlayer) => {
  const m = /^(\d+):(\d+)$/.exec(p.grid ?? '');
  return m ? { line: Number(m[1]), col: Number(m[2]) } : null;
};

/**
 * Pitch order for one team. Uses the feed's "line:column" grid when every starter has one (line 1
 * is the keeper; columns run left to right as seen from the team's own goal), otherwise the
 * formation string in feed order. `rows` is null when neither adds up to the XI (the template
 * then lists the XI instead of drawing the pitch).
 */
export function pitchSide(l: MatchLineup): PitchSide {
  // Assign a distinct id before any Record<id, player> write. Null ids would
  // otherwise collapse onto one key and every slot would show the last player.
  const keyed = withStablePlayerIds(l);
  const players: Record<number, PitchPlayer> = {};
  const add = (p: Omit<LineupPlayer, 'grid'>, role: PitchPlayer['role']) => {
    const id = coercePlayerId(p.id);
    if (id == null) return;
    players[id] = {
      id,
      ...(id > 0 && p.slug && p.name?.trim() ? { slug: p.slug } : {}),
      name: p.name ?? '',
      short: shortName(p.name),
      num: Number.isFinite(p.number) ? p.number : null,
      pos: p.pos,
      role,
    };
  };
  const idOf = (p: { id: unknown }): number => coercePlayerId(p.id) ?? 0;
  const starters = keyed.starters;
  const grids = starters.map(gridOf);
  let xi: number[] = starters.map(idOf);
  let rows: number[] | null = null;
  if (starters.length === 11 && grids.every(Boolean)) {
    const placed = starters
      .map((p, i) => ({ p, ...grids[i]! }))
      .sort((a, b) => a.line - b.line || a.col - b.col);
    const lines = [...new Set(placed.map((s) => s.line))];
    rows = lines.map((ln) => placed.filter((s) => s.line === ln).length);
    xi = placed.map((s) => idOf(s.p));
    for (const s of placed) {
      const line = lines.indexOf(s.line);
      add(s.p, line === 0 ? 0 : line === 1 ? 1 : line === lines.length - 1 ? 3 : 2);
    }
  } else {
    const shape = parseFormation(l.formation);
    if (starters.length === 11 && shape.reduce((s, n) => s + n, 0) === 10) {
      rows = [1, ...shape];
      let i = 0;
      rows.forEach((count, line) => {
        for (let c = 0; c < count; c++)
          add(starters[i++], line === 0 ? 0 : line === 1 ? 1 : line === rows!.length - 1 ? 3 : 2);
      });
    } else {
      for (const p of starters) add(p, null);
    }
  }
  for (const p of keyed.substitutes) {
    const id = coercePlayerId(p.id);
    if (id != null && players[id] == null) add(p, null);
  }
  const formation = l.formation ?? (rows && rows.length > 1 ? rows.slice(1).join('-') : '');
  return {
    formation,
    xi,
    rows,
    bench: keyed.substitutes.map(idOf),
    players,
  };
}

export type BadgeKind = 'goal' | 'own' | 'yellow' | 'secondYellow' | 'red' | 'on' | 'off';

export interface HistoryEntry {
  kind: BadgeKind;
  minute: number;
  extra: number | null;
  /** Substitution partner id. */
  partner: number | null;
}

/** A player's incidents in order: goals (own goals included), cards and substitutions. */
export function playerHistory(incidents: Incident[], id: number): HistoryEntry[] {
  const out: HistoryEntry[] = [];
  for (const i of incidents) {
    const at = { minute: i.minute, extra: i.extra };
    if (i.kind === 'sub') {
      if (i.outId === id) out.push({ kind: 'off', ...at, partner: i.inId });
      else if (i.inId === id) out.push({ kind: 'on', ...at, partner: i.outId });
      continue;
    }
    if (i.playerId !== id) continue;
    if (i.kind === 'goal' || i.kind === 'penaltyGoal')
      out.push({ kind: 'goal', ...at, partner: null });
    else if (i.kind === 'ownGoal') out.push({ kind: 'own', ...at, partner: null });
    else if (i.kind === 'yellow') out.push({ kind: 'yellow', ...at, partner: null });
    else if (i.kind === 'secondYellow') out.push({ kind: 'secondYellow', ...at, partner: null });
    else if (i.kind === 'red') out.push({ kind: 'red', ...at, partner: null });
  }
  return out;
}

export interface LineupBadge {
  kind: BadgeKind;
  /**
   * How many stored events this badge stands for. A second yellow is at least 2
   * (the two yellow cards), even when the feed also stores the dismissal as a red.
   */
  count: number;
}

/**
 * One badge per kind for a player's history. Several goals become one ball whose
 * count is the number of goals; own goals stay on their own badge. Two yellow
 * cards, or a feed row marked as a second yellow, become one second-yellow badge.
 * The red card the feed stores for that sending-off is not shown again. A straight
 * red (no second yellow) stays a red card.
 */
export function lineupBadges(entries: HistoryEntry[]): LineupBadge[] {
  let goals = 0;
  let own = 0;
  let yellows = 0;
  let markedSecond = 0;
  let reds = 0;
  let on = 0;
  let off = 0;
  for (const e of entries) {
    if (e.kind === 'goal') goals++;
    else if (e.kind === 'own') own++;
    else if (e.kind === 'yellow') yellows++;
    else if (e.kind === 'secondYellow') markedSecond++;
    else if (e.kind === 'red') reds++;
    else if (e.kind === 'on') on++;
    else if (e.kind === 'off') off++;
  }
  const out: LineupBadge[] = [];
  if (goals > 0) out.push({ kind: 'goal', count: goals });
  if (own > 0) out.push({ kind: 'own', count: own });
  const second = markedSecond > 0 || yellows >= 2;
  if (second) {
    out.push({ kind: 'secondYellow', count: Math.max(yellows, 2) });
    const extraReds = Math.max(0, reds - 1);
    if (extraReds > 0) out.push({ kind: 'red', count: extraReds });
  } else {
    if (yellows > 0) out.push({ kind: 'yellow', count: yellows });
    if (reds > 0) out.push({ kind: 'red', count: reds });
  }
  if (on > 0) out.push({ kind: 'on', count: on });
  if (off > 0) out.push({ kind: 'off', count: off });
  return out;
}

export interface PitchSlot {
  id: number;
  dismissed: boolean;
}

/**
 * The XI slots; in the "On pitch" view each substitution replaces the player who went off and a
 * red card — or a second yellow — leaves the slot vacant (template rule).
 */
export function pitchSlots(side: PitchSide, incidents: Incident[], onPitch: boolean): PitchSlot[] {
  const slots = side.xi.map((id) => ({ id, dismissed: false }));
  if (!onPitch) return slots;
  const yellows = new Map<number, number>();
  const dismiss = (id: number | null) => {
    if (id == null) return;
    const s = slots.find((x) => x.id === id);
    if (s) s.dismissed = true;
  };
  for (const i of incidents) {
    if (i.kind === 'sub' && i.outId != null && i.inId != null) {
      const s = slots.find((x) => x.id === i.outId && !x.dismissed);
      if (s) s.id = i.inId;
    }
    if (i.kind === 'yellow' && i.playerId != null) {
      const n = (yellows.get(i.playerId) ?? 0) + 1;
      yellows.set(i.playerId, n);
      if (n >= 2) dismiss(i.playerId);
    }
    if (i.kind === 'red' || i.kind === 'secondYellow') dismiss(i.playerId);
  }
  return slots;
}

/** Template pitch geometry: x = (col + .5) · 100 / count %, y = 91 − 82 · line / (rows − 1) %. */
export function slotPosition(rows: number[], index: number) {
  let line = 0;
  let pos = index;
  while (line < rows.length && pos >= rows[line]) {
    pos -= rows[line];
    line++;
  }
  const count = rows[line] ?? 1;
  return {
    line,
    x: ((pos + 0.5) * 100) / count,
    y: 91 - (82 * line) / Math.max(1, rows.length - 1),
    cell: 97 / count,
  };
}

// ── Table ────────────────────────────────────────────────────────────────────────────────

export interface TableTeam {
  teamId: number;
  name: string;
  logo: string | null;
  href: string | null;
}

export interface TableBase extends TableTeam {
  rank: number;
  played: number;
  goalDiff: number;
  points: number;
}

export interface TableResult {
  fixtureId?: number;
  homeTeamId: number;
  awayTeamId: number;
  homeScore: number;
  awayScore: number;
}

export interface LiveFixture extends TableResult {
  fixtureId: number;
  pendingFinal?: boolean;
  round?: string | null;
  statusCode?: string;
  standingHomePlayed?: number | null;
  standingAwayPlayed?: number | null;
}

export type TableScope = 'overall' | 'home' | 'away';

export interface TableRow extends TableTeam {
  played: number;
  goalDiff: number;
  points: number;
  /** Live score from this club's side ([for, against]) while one of its matches is in play. */
  live: [number, number] | null;
}

/**
 * Table rows for a scope. Overall starts from the provider table (which only counts finished
 * matches) and adds every fixture still in play; Home and Away are built from the finished
 * results of this group plus the live fixtures. Sorted by points, goal difference, then the
 * provider rank.
 */
export function tableRows(
  base: TableBase[],
  results: TableResult[],
  live: LiveFixture[],
  scope: TableScope,
): TableRow[] {
  const rows = new Map<number, TableRow & { order: number; gf: number }>();
  for (const b of base) {
    rows.set(b.teamId, {
      teamId: b.teamId,
      name: b.name,
      logo: b.logo,
      href: b.href,
      played: scope === 'overall' ? b.played : 0,
      goalDiff: scope === 'overall' ? b.goalDiff : 0,
      points: scope === 'overall' ? b.points : 0,
      live: null,
      order: b.rank,
      gf: 0,
    });
  }
  const apply = (f: TableResult, isLive: boolean) => {
    for (const [teamId, which, gf, ga] of [
      [f.homeTeamId, 'home', f.homeScore, f.awayScore],
      [f.awayTeamId, 'away', f.awayScore, f.homeScore],
    ] as const) {
      const r = rows.get(teamId);
      if (!r) continue;
      if (isLive) r.live = [gf, ga];
      if (scope !== 'overall' && scope !== which) continue;
      r.played += 1;
      r.goalDiff += gf - ga;
      r.gf += gf;
      r.points += gf > ga ? 3 : gf === ga ? 1 : 0;
    }
  };
  const liveIds = new Set(live.map((f) => f.fixtureId));
  if (scope !== 'overall')
    for (const f of results) if (f.fixtureId == null || !liveIds.has(f.fixtureId)) apply(f, false);
  for (const f of live) apply(f, !f.pendingFinal);
  const keepProviderOrder = scope === 'overall' && live.length === 0;
  return [...rows.values()]
    .sort((x, y) =>
      keepProviderOrder
        ? x.order - y.order
        : y.points - x.points || y.goalDiff - x.goalDiff || y.gf - x.gf || x.order - y.order,
    )
    .map((r) => ({
      teamId: r.teamId,
      name: r.name,
      logo: r.logo,
      href: r.href,
      played: r.played,
      goalDiff: r.goalDiff,
      points: r.points,
      live: r.live,
    }));
}
