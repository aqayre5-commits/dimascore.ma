import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';
import { buildPlayerMeta, type Meta } from './hub-metadata';
import cohort from './player-title-pilot-cohort.json';

// Use the stable ID so a player's locale URLs all receive the same treatment.
const pilotPlayerIds = new Set<number>(cohort.playerIds);

const positionKeys = new Map<string, 'role0' | 'role1' | 'role2' | 'role3'>([
  ['Goalkeeper', 'role0'],
  ['Defender', 'role1'],
  ['Midfielder', 'role2'],
  ['Attacker', 'role3'],
  ['Forward', 'role3'],
]);

type PilotInput = {
  playerId: number;
  indexable: boolean;
  player: string;
  club?: string;
  locale: Locale;
  position: string | null;
};

export async function buildPlayerMetaForPilot(input: PilotInput): Promise<Meta> {
  const baseline = buildPlayerMeta(input);
  if (
    process.env.DIMASCORE_PLAYER_TITLE_PILOT_PREVIEW !== 'true' ||
    !input.indexable ||
    !pilotPlayerIds.has(input.playerId)
  ) {
    return baseline;
  }

  const { player, locale } = input;
  const positionKey = input.position ? positionKeys.get(input.position) : undefined;
  const position = positionKey
    ? (await getTranslations({ locale, namespace: 'matchCentre.lineups' }))(positionKey)
    : undefined;
  const separator = locale === 'ar' ? '، ' : ', ';
  const club = input.club?.trim();
  const details = [position, club].filter(Boolean);
  const identity = details.length ? `${player} – ${details.join(separator)}` : player;
  const clubTitle = club ? `${player} – ${club}` : player;

  // Keep the name intact even when the additional details do not fit.
  const title = [identity, clubTitle].find((candidate) => candidate.length <= 68) ?? player;
  return {
    title,
    description: baseline.description,
  };
}
