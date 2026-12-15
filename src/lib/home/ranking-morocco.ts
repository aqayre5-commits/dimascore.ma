import { LEAGUE_IDS, TEAM_IDS } from '@/lib/constants/canonical-ids';
import { VERIFIED_COMPETITIONS } from '@/lib/constants/competitions';
import { TEAM_SAMEAS } from '@/lib/constants/entity-links';
import { COMPETITION_PRESTIGE } from '@/lib/constants/match-magnitude';
import { TEAM_NAMES_AR } from '@/lib/constants/team-names-ar';
import { LEAGUE_ROSTERS } from '@/lib/match/season-kits/coverage';

/** DimaScore Homepage Ranking v1.0, Morocco edition. */
export const MOROCCO_RANKING_VERSION = 'morocco-v1';

export interface MoroccoCompetitionProfile {
  base: number;
  format: 'league' | 'finals' | 'cup' | 'qualifying' | 'friendly' | 'unmapped';
  internationalClub?: boolean;
  cafClub?: boolean;
  superCup?: boolean;
  worldCup?: boolean;
  olympic?: boolean;
  moroccoProtected?: boolean;
  protectedFinal?: boolean;
  clubPreliminaryBase?: 12 | 16;
  qualifierBase?: 12 | 24 | 26;
  internationalFriendly?: boolean;
}

type CompetitionBand = MoroccoCompetitionProfile & { ids: readonly number[] };

// API-Football competition IDs from the ingestion catalogue and existing competition metadata.
// Inclusion here only assigns points. A fixture still needs to be covered to enter the pool.
const competitions: readonly CompetitionBand[] = [
  {
    ids: [LEAGUE_IDS.WORLD_CUP, 8],
    base: 40,
    format: 'finals',
    worldCup: true,
    moroccoProtected: true,
    qualifierBase: 26,
  },
  {
    ids: [6, 922],
    base: 36,
    format: 'finals',
    protectedFinal: true,
    moroccoProtected: true,
    qualifierBase: 26,
  },
  {
    ids: [2],
    base: 36,
    format: 'cup',
    internationalClub: true,
    protectedFinal: true,
    clubPreliminaryBase: 16,
  },
  { ids: [140], base: 34, format: 'league' },
  { ids: [LEAGUE_IDS.BOTOLA_PRO_1], base: 33, format: 'league' },
  {
    ids: [12],
    base: 33,
    format: 'cup',
    internationalClub: true,
    cafClub: true,
    protectedFinal: true,
    clubPreliminaryBase: 16,
  },
  { ids: [39], base: 32, format: 'league' },
  { ids: [LEAGUE_IDS.COUPE_DU_TRONE], base: 30, format: 'cup' },
  { ids: [4], base: 30, format: 'finals', qualifierBase: 24 },
  {
    ids: [20],
    base: 30,
    format: 'cup',
    internationalClub: true,
    cafClub: true,
    clubPreliminaryBase: 16,
  },
  { ids: [15], base: 30, format: 'cup', internationalClub: true, clubPreliminaryBase: 12 },
  { ids: [3, 525], base: 29, format: 'cup', internationalClub: true, clubPreliminaryBase: 16 },
  { ids: [9], base: 29, format: 'finals' },
  { ids: [61, 135, 78], base: 28, format: 'league' },
  { ids: [307], base: 26, format: 'league' },
  { ids: [29, 30, 31, 32, 33, 34, 36, 37], base: 26, format: 'qualifying' },
  { ids: [45, 48, 66, 81, 137, 143], base: 24, format: 'cup', clubPreliminaryBase: 12 },
  { ids: [960], base: 24, format: 'qualifying' },
  { ids: [480, 524], base: 23, format: 'finals', olympic: true },
  { ids: [5], base: 23, format: 'finals' },
  { ids: [848], base: 23, format: 'cup', internationalClub: true, clubPreliminaryBase: 16 },
  { ids: [233, 186, 202, 203], base: 22, format: 'league' },
  { ids: [490, 587, 920, 950], base: 20, format: 'finals', qualifierBase: 12 },
  { ids: [1191], base: 20, format: 'cup', internationalClub: true, clubPreliminaryBase: 16 },
  { ids: [44, 142, 82, 139], base: 19, format: 'league' },
  { ids: [528], base: 18, format: 'cup', superCup: true },
  { ids: [531, 533], base: 18, format: 'cup', superCup: true, internationalClub: true },
  {
    ids: [301, 88, 94, 144, 179, 197, 207, 210, 218, 262, 286, 305, 333, 345],
    base: 18,
    format: 'league',
  },
  { ids: [LEAGUE_IDS.BOTOLA_2], base: 18, format: 'league' },
  { ids: [25, 860, 913], base: 18, format: 'finals' },
  { ids: [13, 17, 768], base: 18, format: 'cup', internationalClub: true, clubPreliminaryBase: 16 },
  { ids: [538, 973, 1015], base: 16, format: 'finals', qualifierBase: 12 },
  { ids: [953], base: 12, format: 'qualifying' },
  { ids: [10], base: 8, format: 'friendly', internationalFriendly: true },
  { ids: [667], base: 5, format: 'friendly' },
];

const unmappedCompetition: MoroccoCompetitionProfile = { base: 10, format: 'unmapped' };

const competitionProfiles = (() => {
  const supported = new Set([
    ...VERIFIED_COMPETITIONS.map(({ id }) => id),
    ...Object.keys(COMPETITION_PRESTIGE).map(Number),
    48, // League Cup, scripts/backfill-team-statistics.ts
    528, // Community Shield, scripts/backfill-team-statistics.ts
    667, // Club Friendlies, homepage route catalogue
  ]);
  const profiles = new Map<number, MoroccoCompetitionProfile>();
  for (const { ids, ...profile } of competitions) {
    for (const id of ids) {
      if (!supported.has(id) || profiles.has(id)) {
        throw new Error(`Invalid ${MOROCCO_RANKING_VERSION} competition ID ${id}`);
      }
      profiles.set(id, profile);
    }
  }
  for (const { id } of VERIFIED_COMPETITIONS) {
    if (!profiles.has(id))
      throw new Error(`Missing ${MOROCCO_RANKING_VERSION} competition ID ${id}`);
  }
  return profiles;
})();

export function getMoroccoCompetitionProfile(competitionId: number): MoroccoCompetitionProfile {
  return competitionProfiles.get(competitionId) ?? unmappedCompetition;
}

type Appeal = 4 | 7 | 10;

// Exact IDs from the provider fixture catalogue in tests/unit/top-matches/golden.json.
const U17_TEAMS = {
  BRAZIL: 12502,
  SPAIN: 12520,
  ARGENTINA: 12500,
  ITALY: 12510,
  MOROCCO: 21302,
} as const;

const knownTeamIds = new Set([
  ...Object.values(TEAM_IDS),
  ...Object.keys(TEAM_SAMEAS).map(Number),
  ...Object.keys(TEAM_NAMES_AR).map(Number),
  ...LEAGUE_ROSTERS.flatMap(({ teams }) => teams.map(({ id }) => id)),
  ...Object.values(U17_TEAMS),
]);

// Exact team IDs from match-magnitude.ts, team-names-ar.ts, the 2026/27 roster catalogue,
// entity-links.ts (senior national sides), and the top-matches provider fixtures (U17).
const teamAppeal: readonly { points: Appeal; ids: readonly number[] }[] = [
  {
    points: 10,
    ids: [
      TEAM_IDS.RAJA,
      TEAM_IDS.WYDAD,
      541,
      529,
      42,
      50,
      40,
      33,
      85,
      157,
      2932,
      2939,
      6,
      26,
      2,
      9,
      10, // Brazil, Argentina, France, Spain, England (senior men)
    ],
  },
  {
    points: 7,
    ids: [
      969,
      962,
      530,
      49,
      47,
      34,
      1577,
      980,
      2865,
      505,
      489,
      496,
      165,
      27,
      25,
      1118,
      32,
      13,
      1532, // Portugal, Germany, Netherlands, Egypt, Senegal, Algeria
    ],
  },
  {
    points: 4,
    ids: [
      548,
      55,
      63,
      36,
      52,
      51,
      35,
      536,
      U17_TEAMS.BRAZIL,
      U17_TEAMS.SPAIN,
      U17_TEAMS.ARGENTINA,
      U17_TEAMS.ITALY,
    ],
  },
];

const appealByTeam = (() => {
  const weights = new Map<number, Appeal>();
  for (const { points, ids } of teamAppeal) {
    for (const id of ids) {
      if (!knownTeamIds.has(id) || weights.has(id)) {
        throw new Error(`Invalid ${MOROCCO_RANKING_VERSION} team ID ${id}`);
      }
      weights.set(id, points);
    }
  }
  return weights;
})();

export function moroccoTeamAppeal(teamId: number): number {
  return appealByTeam.get(teamId) ?? 0;
}

/** IDs with a known age category. Other Moroccan selections use verified stage/team metadata. */
export function moroccoNationalCategory(teamId: number): 'senior' | 'youth' | undefined {
  if (teamId === TEAM_IDS.MOROCCO_MEN || teamId === TEAM_IDS.MOROCCO_WOMEN) return 'senior';
  if (teamId === U17_TEAMS.MOROCCO || teamId === TEAM_IDS.MOROCCO_MEN_U23) return 'youth';
  return undefined;
}

const pairKey = (one: number, two: number) => `${Math.min(one, two)}:${Math.max(one, two)}`;

const majorRivalries: ReadonlyArray<readonly [number, number]> = [
  [TEAM_IDS.RAJA, TEAM_IDS.WYDAD],
  [529, 541], // El Clásico
];

// The named pairs from the existing match-magnitude catalogue, set for this edition's v1.
const regionalRivalries: ReadonlyArray<readonly [number, number]> = [
  [TEAM_IDS.WYDAD, 969], // Moroccan Classico
  [541, 530], // Madrid derby
  [50, 33], // Manchester derby
  [40, 33], // North-West derby
  [42, 47], // North London derby
  [505, 489], // Derby della Madonnina
  [496, 505], // Derby d'Italia
  [497, 487], // Rome derby
  [157, 165], // Der Klassiker
  [85, 81], // Le Classique
  [1577, 1040], // Cairo derby
  [980, 988], // Tunis derby
  [906, 910], // Algiers derby
  [2932, 2939], // Riyadh derby
  [2938, 2929], // Jeddah derby
  [645, 611], // Istanbul derby
  [247, 257], // Old Firm
  [194, 209], // De Klassieker
  [211, 212], // O Clássico
  [211, 228], // Lisbon derby
  [45, 40], // Merseyside derby
  [549, 645], // Beşiktaş–Galatasaray
  [549, 611], // Beşiktaş–Fenerbahçe
];

const rivalries = (() => {
  const weights = new Map<string, number>();
  for (const [points, pairs] of [
    [14, majorRivalries],
    [6, regionalRivalries],
  ] as const) {
    for (const [one, two] of pairs) {
      const key = pairKey(one, two);
      if (!knownTeamIds.has(one) || !knownTeamIds.has(two) || one === two || weights.has(key)) {
        throw new Error(`Invalid ${MOROCCO_RANKING_VERSION} rivalry pair ${key}`);
      }
      weights.set(key, points);
    }
  }
  return weights;
})();

export function moroccoRivalryPoints(homeTeamId: number, awayTeamId: number): number {
  return rivalries.get(pairKey(homeTeamId, awayTeamId)) ?? 0;
}
