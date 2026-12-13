'use client';

import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { useTranslations } from 'next-intl';
import type { MatchLineup } from '@/lib/db/queries/match-detail';
import {
  lineupBadges,
  pitchSide,
  pitchSlots,
  playerHistory,
  slotPosition,
  type BadgeKind,
  type HistoryEntry,
  type Incident,
  type LineupBadge,
  type Phase,
  type PitchPlayer,
  type PitchSide,
  type Side,
} from '@/lib/match/match-centre';
import { EventIcon, type EventArt } from './icons';
import { PitchField, PitchGraphics, PitchShirt } from './PitchGraphics';
import type { McMatch, McTeam } from './types';
import { isGoalkeeperPos, kitCssVars, type KitPalette } from '@/lib/match/kit-colours';
import { playerDisplayName } from '@/lib/match/player-identity';
import type { LineupState } from '@/lib/match/lineup-state';
import { TeamMark } from '@/components/shared/TeamMark';
import { playerHref } from '@/lib/seo/person-paths';

type Status = 'sent' | 'off' | 'starter' | 'ready' | 'live' | 'finished';

const art = (k: BadgeKind): EventArt =>
  k === 'own' ? 'goal' : k === 'secondYellow' ? 'secondYellow' : k;

const kitStyle = (palette: KitPalette | null | undefined) =>
  (palette ? kitCssVars(palette) : {}) as CSSProperties;

const isKeeper = (pos: string | null | undefined, line?: number) =>
  isGoalkeeperPos(pos) || (pos == null && line === 0);

const outfieldRoleKeys: Partial<Record<string, 'role1' | 'role2' | 'role3'>> = {
  D: 'role1',
  DEFENDER: 'role1',
  M: 'role2',
  MIDFIELDER: 'role2',
  F: 'role3',
  FORWARD: 'role3',
  ATTACKER: 'role3',
};

const recordedRoleKey = (pos: PitchPlayer['pos']) =>
  isGoalkeeperPos(pos) ? 'role0' : outfieldRoleKeys[pos?.trim().toUpperCase() ?? ''];

export function Lineups({
  m,
  phase,
  lineups,
  incidents,
  state,
}: {
  m: McMatch;
  phase: Phase;
  lineups: [MatchLineup, MatchLineup];
  incidents: Incident[];
  state: LineupState;
}) {
  const t = useTranslations('matchCentre.lineups');
  const [view, setView] = useState<'start' | 'live'>('start');
  const [shown, setShown] = useState<Side>(0);
  const [selected, setSelected] = useState<[Side, number] | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sides = useMemo(() => {
    const built = lineups.map(pitchSide) as [PitchSide, PitchSide];
    // list: keep the XI and bench, but never infer a pitch from the formation string alone.
    if (state === 'list')
      return built.map((side) => ({ ...side, rows: null })) as [PitchSide, PitchSide];
    return built;
  }, [lineups, state]);
  const teams: [McTeam, McTeam] = [m.home, m.away];
  const started = phase !== 'upcoming';
  const n = (v: number) => v.toLocaleString(m.bcp);
  const minute = (e: { minute: number; extra: number | null }) => (
    <bdi dir="ltr">{`${n(e.minute)}${e.extra ? `+${n(e.extra)}` : ''}′`}</bdi>
  );
  const minuteStr = (e: { minute: number; extra: number | null }) =>
    `${n(e.minute)}${e.extra ? `+${n(e.extra)}` : ''}′`;

  const subNames = new Map<number, string>();
  for (const i of incidents)
    if (i.kind === 'sub') {
      if (i.inId != null && i.inName) subNames.set(i.inId, i.inName);
      if (i.outId != null && i.outName) subNames.set(i.outId, i.outName);
    }
  const player = (s: Side, id: number) => {
    const found: PitchPlayer = sides[s].players[id] ?? {
      id,
      name: subNames.get(id) ?? '',
      short: subNames.get(id) ?? '',
      num: null,
      pos: null,
      role: null,
    };
    const name = playerDisplayName(found.name, found.num, t('unknownPlayer'));
    return {
      ...found,
      name,
      short: found.name.trim() ? found.short || name : name,
    };
  };
  const history = (id: number) => playerHistory(incidents, id);
  const status = (s: Side, id: number, h: HistoryEntry[]): Status => {
    if (lineupBadges(h).some((b) => b.kind === 'red' || b.kind === 'secondYellow')) return 'sent';
    if (h.some((e) => e.kind === 'off')) return 'off';
    const starter = sides[s].xi.includes(id);
    if (!started) return starter ? 'starter' : 'ready';
    return starter || h.some((e) => e.kind === 'on')
      ? phase === 'finished'
        ? 'finished'
        : 'live'
      : 'ready';
  };
  const statusText = (st: Status) => (st === 'live' ? t('onPitch') : t(st));
  const describe = (s: Side, e: HistoryEntry) =>
    t(e.kind) +
    (e.partner != null
      ? ` · ${t(e.kind === 'on' ? 'replaced' : 'by')} ${player(s, e.partner).name}`
      : '');
  const badgeText = ({ kind, count }: LineupBadge) => {
    const args = { count, n: n(count) };
    switch (kind) {
      case 'goal':
        return count === 1 ? t(kind) : t('goalsCount', args);
      case 'own':
        return count === 1 ? t(kind) : t('ownGoalsCount', args);
      case 'yellow':
        return count === 1 ? t(kind) : t('yellowCount', args);
      case 'secondYellow':
        return t('secondYellowLabel', args);
      case 'red':
        return count === 1 ? t(kind) : t('redCount', args);
      default:
        return t(kind);
    }
  };
  const minuteList = new Intl.ListFormat(m.bcp, { style: 'short', type: 'unit' });
  const playerButtonLabel = (s: Side, p: PitchPlayer, events: HistoryEntry[], role?: string) => {
    const name = p.num == null ? p.name : `#${n(p.num)} ${p.name}`;
    const currentStatus = status(s, p.id, events);
    const badges = lineupBadges(events);
    const summary = badges.map((badge) => {
      const matching = events.filter(
        (event) =>
          event.kind === badge.kind || (badge.kind === 'secondYellow' && event.kind === 'yellow'),
      );
      const label = badgeText(badge);
      // If the provider also logged the dismissal as a red, avoid assigning
      // its minute to a separate red-card badge.
      if (badge.kind === 'red' && matching.length !== badge.count) return label;
      return `${label} (${minuteList.format([...new Set(matching.map(minuteStr))])})`;
    });
    const statusInSummary =
      currentStatus === 'off' || badges.some((badge) => badge.kind === 'secondYellow');
    return [name, role, statusInSummary ? null : statusText(currentStatus), ...summary]
      .filter(Boolean)
      .join(' · ');
  };
  const open = (s: Side, id: number) => {
    setSelected([s, id]);
    dialogRef.current?.showModal();
  };

  const mark = (b: LineupBadge) => {
    const counted = b.count > 1 && b.kind !== 'secondYellow' && b.kind !== 'on' && b.kind !== 'off';
    const cls = [
      'lu-tag',
      counted || b.kind === 'own' ? 'lu-has-count' : '',
      b.kind === 'own' ? 'lu-own' : '',
      b.kind === 'secondYellow' ? 'lu-second' : '',
    ]
      .filter(Boolean)
      .join(' ');
    return (
      <span key={b.kind} className={cls}>
        <EventIcon kind={art(b.kind)} />
        {b.kind === 'own' && <bdi className="lu-own-mark">{t('ownShort')}</bdi>}
        {counted && (
          <bdi dir="ltr" className="lu-count">
            {`×${n(b.count)}`}
          </bdi>
        )}
      </span>
    );
  };
  const badges = (h: HistoryEntry[]) => lineupBadges(h).map(mark);
  const rowBadges = (h: HistoryEntry[]) =>
    lineupBadges(h)
      .filter((b) => b.kind !== 'on' && b.kind !== 'off')
      .map(mark);

  const row = (s: Side, id: number, dir?: 'on' | 'off') => {
    const p = player(s, id);
    const events = history(id);
    return (
      <button
        type="button"
        className={`lu-player-row${dir ? ` lu-${dir}-row` : ''}`}
        aria-label={playerButtonLabel(s, p, events)}
        onClick={() => open(s, id)}
      >
        {dir && <EventIcon kind={dir} className="lu-direction" />}
        <span className="lu-num">{p.num == null ? '' : n(p.num)}</span>
        <bdi className="lu-who">{p.name}</bdi>
        <span className="lu-incidents" aria-hidden="true">
          {rowBadges(events)}
        </span>
      </button>
    );
  };

  const pitch = (s: Side) => {
    const side = sides[s];
    if (!side.rows)
      return (
        <ul className="lu-roster">
          {side.xi.map((id) => (
            <li key={id}>{row(s, id)}</li>
          ))}
        </ul>
      );
    const slots = pitchSlots(side, incidents, view === 'live' && started);
    return (
      <div className="lu-pitch" dir="ltr">
        <PitchField />
        {slots.map(({ id, dismissed }, idx) => {
          const pos = slotPosition(side.rows!, idx);
          const p = player(s, id);
          const events = history(id);
          const roleKey = recordedRoleKey(p.pos);
          return (
            <button
              key={`${idx}-${id}`}
              type="button"
              className={`lu-player${isKeeper(p.pos, pos.line) ? ' lu-keeper' : ''}${dismissed ? ' lu-vacant' : ''}`}
              data-kit-role={isKeeper(p.pos, pos.line) ? 'goalkeeper' : 'player'}
              style={
                {
                  '--x': `${pos.x}%`,
                  '--y': `${pos.y}%`,
                  '--cell': `${pos.cell}%`,
                  ...(isKeeper(p.pos, pos.line) ? kitStyle(lineups[s].colors?.goalkeeper) : {}),
                } as CSSProperties
              }
              aria-label={playerButtonLabel(s, p, events, roleKey && t(roleKey))}
              onClick={() => open(s, id)}
            >
              <span className="lu-kit-wrap">
                {dismissed ? (
                  <span className="lu-vacancy">
                    <EventIcon
                      kind={
                        lineupBadges(events).some((b) => b.kind === 'secondYellow')
                          ? 'secondYellow'
                          : 'red'
                      }
                    />
                  </span>
                ) : (
                  <>
                    <PitchShirt number={p.num == null ? null : n(p.num)} />
                    <span className="lu-marks" aria-hidden="true">
                      {badges(events)}
                    </span>
                  </>
                )}
              </span>
              <span className="lu-name" dir="auto">
                {dismissed ? t('sent') : p.short || p.name}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  const card = (s: Side) => {
    const side = sides[s];
    const team = teams[s];
    const swaps = incidents.filter((i) => i.kind === 'sub' && i.side === s && i.inId != null);
    const used = new Set(swaps.map((i) => i.inId));
    const unused = side.bench.filter((id) => !used.has(id));
    return (
      <section
        key={s}
        className={`lu-team ${s ? 'lu-away' : 'lu-home'}`}
        data-index={s}
        data-team-id={team.id}
        data-selected={shown === s}
        style={kitStyle(lineups[s].colors?.player)}
      >
        <header className="lu-card-head">
          <div className="lu-card-club">
            <TeamMark
              src={team.logo}
              status={team.logoStatus}
              name={team.name}
              code={team.code}
              primary={team.primary}
              secondary={team.secondary}
              size={26}
            />
            <h2 dir="auto">{team.name}</h2>
          </div>
          <bdi className="lu-shape">{side.formation}</bdi>
        </header>
        <div className="lu-pitch-wrap">{pitch(s)}</div>
        <div className="lu-bench">
          {swaps.length > 0 && (
            <>
              <h3>{t('subs')}</h3>
              <ol className="lu-swaps">
                {swaps.map((i) => (
                  <li key={i.key} className="lu-swap">
                    <time>{minute(i)}</time>
                    <div className="lu-pair">
                      {row(s, i.inId!, 'on')}
                      {i.outId != null && row(s, i.outId, 'off')}
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}
          <details className="lu-unused">
            <summary>
              {`${t(swaps.length ? 'unused' : 'bench')} (${n(unused.length)})`}
              <EventIcon kind="down" className="lu-chev" />
            </summary>
            <ul>
              {unused.map((id) => (
                <li key={id}>{row(s, id)}</li>
              ))}
            </ul>
          </details>
        </div>
      </section>
    );
  };

  const canSwitch = started && state === 'full';
  const kinds: BadgeKind[] = ['goal', 'yellow', 'secondYellow', 'red', 'on', 'off'];
  const sel = selected;
  const selPlayer = sel ? player(sel[0], sel[1]) : null;
  const selHistory = sel ? history(sel[1]) : [];
  const roleText =
    selPlayer?.role == null ? '' : t(recordedRoleKey(selPlayer.pos) ?? `role${selPlayer.role}`);

  return (
    <PitchGraphics>
      <section className="lu-panel">
        <div className="lu-toolbar">
          <div>
            <h2>{t('title')}</h2>
          </div>
          {canSwitch && (
            <div className="lu-tabs lu-mode" role="group" aria-label={t('formation')}>
              {(['start', 'live'] as const).map((k) => (
                <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>
                  {t(k === 'live' && phase === 'finished' ? 'end' : k)}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="lu-tabs lu-mobile-team" role="group" aria-label={t('select')}>
          {teams.map((tm, i) => (
            <button
              key={tm.id}
              type="button"
              aria-pressed={shown === i}
              onClick={() => setShown(i as Side)}
            >
              {tm.name}
            </button>
          ))}
        </div>
        <ul className="lu-legend" aria-label={t('key')}>
          {kinds.map((k) => (
            <li key={k} className="lu-key-item">
              <EventIcon kind={art(k)} />
              {t(k)}
            </li>
          ))}
        </ul>
        <div className="lu-teams">{[card(0), card(1)]}</div>
      </section>
      <dialog
        ref={dialogRef}
        className="lu-dialog"
        aria-labelledby="mc-lu-detail-name"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        {sel && selPlayer && (
          <>
            <div className="lu-modal-top">
              <div>
                <h2 id="mc-lu-detail-name">
                  {selPlayer.slug ? (
                    <a className="lu-player-profile" href={playerHref(m.locale, selPlayer.slug)}>
                      <bdi>{selPlayer.name}</bdi>
                    </a>
                  ) : (
                    selPlayer.name
                  )}
                </h2>
                <p>
                  {[
                    teams[sel[0]].name,
                    selPlayer.num == null ? '' : `#${n(selPlayer.num)}`,
                    roleText,
                    statusText(status(sel[0], sel[1], selHistory)),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <button
                type="button"
                className="lu-close"
                aria-label={t('close')}
                autoFocus
                onClick={() => dialogRef.current?.close()}
              >
                ×
              </button>
            </div>
            <ul className="lu-detail-list">
              {selHistory.map((e, i) => (
                <li key={i} className="lu-entry">
                  <time>{minute(e)}</time>
                  <EventIcon kind={art(e.kind)} />
                  <span>{describe(sel[0], e)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </dialog>
    </PitchGraphics>
  );
}
