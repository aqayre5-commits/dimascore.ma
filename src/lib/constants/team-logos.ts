import { usableLogoUrl, type LogoStatus } from '@/lib/logos/status';

/** Earlier verified fallbacks for clubs without a provider crest. */
export type TeamLogoOverride = {
  src: string;
  compact?: string;
};

export const TEAM_LOGO_OVERRIDES: Record<number, TeamLogoOverride> = {
  3458: { src: '/logos/teams/3458.svg' },
  12427: { src: '/logos/teams/12427.svg', compact: '/logos/teams/12427-64.webp' },
  15562: { src: '/logos/teams/15562.svg', compact: '/logos/teams/15562-64.webp' },
  18753: { src: '/logos/teams/18753.svg', compact: '/logos/teams/18753-64.webp' },
};

// Source details and identity checks are in docs/reviews/crest-quality-audit.md.
const VERIFIED_CLUB_CRESTS = new Set([
  33, 34, 35, 36, 40, 42, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 55, 57, 63, 64, 65, 66, 74, 77,
  79, 81, 83, 84, 85, 94, 96, 97, 108, 111, 112, 114, 121, 124, 127, 157, 160, 162, 163, 165, 168,
  169, 170, 172, 173, 174, 175, 182, 185, 186, 194, 197, 201, 209, 211, 212, 217, 227, 247, 249,
  250, 251, 252, 256, 257, 275, 276, 319, 321, 325, 337, 338, 339, 352, 354, 356, 366, 386, 387,
  388, 394, 398, 410, 415, 435, 451, 487, 488, 489, 490, 492, 494, 495, 497, 499, 500, 502, 503,
  504, 505, 512, 517, 520, 523, 529, 530, 532, 533, 534, 535, 537, 539, 540, 541, 542, 543, 544,
  545, 547, 548, 549, 552, 556, 564, 566, 572, 575, 582, 583, 586, 598, 602, 604, 606, 607, 609,
  610, 611, 614, 617, 619, 632, 634, 637, 645, 646, 649, 650, 652, 656, 657, 661, 667, 669, 677,
  685, 692, 694, 697, 700, 702, 705, 708, 713, 715, 717, 718, 719, 722, 723, 724, 726, 727, 728,
  731, 746, 747, 759, 781, 797, 798, 799, 801, 853, 861, 867, 904, 905, 906, 907, 909, 910, 911,
  914, 915, 918, 931, 962, 964, 971, 973, 974, 976, 977, 980, 983, 984, 986, 988, 989, 990, 991,
  992, 996, 998, 1001, 1004, 1005, 1009, 1011, 1012, 1030, 1031, 1036, 1037, 1039, 1040, 1041, 1044,
  1046, 1120, 1122, 1163, 1164, 1165, 1191, 1298, 1333, 1334, 1336, 1338, 1339, 1342, 1344, 1345,
  1346, 1347, 1351, 1353, 1356, 1362, 1364, 1368, 1369, 1373, 1374, 1375, 1376, 1426, 1572, 1574,
  1575, 1577, 1579, 1595, 1605, 1612, 1615, 1660, 1818, 1819, 1820, 1821, 1822, 1823, 1824, 1830,
  1832, 1834, 1836, 1839, 1840, 1841, 1842, 2036, 2149, 2170, 2184, 2191, 2194, 2249, 2250, 2260,
  2262, 2266, 2276, 2280, 2282, 2292, 2467, 2537, 2599, 2643, 2691, 2699, 2700, 2746, 2865, 2869,
  2870, 2871, 2872, 2873, 2874, 2875, 2877, 2879, 2928, 2929, 2930, 2931, 2932, 2933, 2934, 2936,
  2938, 2939, 2940, 2944, 2956, 2977, 2992, 3403, 3453, 3454, 3484, 3491, 3499, 3528, 3554, 3589,
  3603, 3683, 3713, 3854, 3858, 3870, 3872, 3874, 3998, 4135, 4165, 4220, 4331, 4346, 4348, 4358,
  4359, 4360, 4374, 4501, 4563, 4626, 4633, 4665, 4677, 4678, 4679, 4682, 4684, 4685, 4686, 4687,
  4689, 4690, 4691, 4692, 4694, 4695, 4696, 4699, 4700, 4701, 4702, 4704, 4707, 4708, 4709, 4711,
  4905, 4907, 5171, 5175, 5185, 5191, 5192, 5251, 5254, 5259, 5262, 5273, 5274, 5279, 5280, 5281,
  5308, 5354, 5370, 5504, 6253, 6343, 6411, 6432, 7214, 7216, 7224, 7236, 7248, 7250, 7257, 7265,
  7266, 7411, 7520, 7612, 7616, 7619, 7622, 7628, 7644, 7645, 7656, 7668, 7671, 7675, 7676, 7678,
  7680, 7692, 7693, 7695, 7700, 7706, 7707, 7708, 7711, 7714, 7715, 7717, 7720, 7721, 7723, 7726,
  7727, 7728, 7730, 7732, 7735, 7737, 7738, 7740, 7742, 7743, 7745, 7746, 7752, 7754, 7756, 7758,
  7761, 7808, 8146, 8147, 8149, 8157, 8650, 8654, 8655, 8656, 8657, 8658, 8660, 8663, 8664, 8672,
  8681, 8685, 8690, 8708, 8737, 8760, 8783, 8785, 8812, 8822, 8846, 8870, 8884, 8885, 8899, 8904,
  8950, 8953, 8955, 8986, 9004, 9009, 9010, 9380, 9381, 9385, 9387, 9388, 9406, 9407, 9408, 9418,
  9568, 9580, 9586, 9593, 9605, 9617, 9675, 9686, 9692, 9714, 9742, 9756, 9770, 9791, 9811, 9823,
  9827, 10124, 10368, 10509, 10511, 10513, 10534, 10625, 10752, 10777, 10780, 11936, 12255, 12360,
  13358, 13819, 13822, 14281, 14411, 14651, 14806, 14864, 15537, 15736, 15847, 16431, 16994, 17161,
  17993, 18284, 20022, 20034, 20277, 20406, 21712, 22218, 22569, 24757, 26738,
]);

const PROVIDER_TEAM_CREST = /^https:\/\/media\.api-sports\.io\/football\/teams\/(\d+)\.png$/;
const LOCAL_TEAM_VECTOR = /^\/logos\/teams\/(\d+)\.svg$/;
const COMPACT_PROVIDER_TEAMS = new Set([895, 969, 979, 3452, 5213, 6387, 24353, 25058, 26496]);
const COMPACT_VECTOR_TEAMS = new Set([45, 64, 10780]);

export function providerTeamId(logoUrl: string | null | undefined): number | undefined {
  const match = logoUrl?.match(PROVIDER_TEAM_CREST);
  return match ? Number(match[1]) : undefined;
}

/** The custom crest for a team if one exists, otherwise the provided DB logo url. */
export function resolveTeamLogo(
  teamId: number | null | undefined,
  dbLogoUrl: string | null,
  logoStatus?: LogoStatus | null,
): string | null {
  if (teamId != null && TEAM_LOGO_OVERRIDES[teamId]) {
    return TEAM_LOGO_OVERRIDES[teamId].src;
  }
  const clubId = teamId ?? providerTeamId(dbLogoUrl);
  if (clubId != null && VERIFIED_CLUB_CRESTS.has(clubId)) return `/logos/teams/${clubId}.svg`;
  return usableLogoUrl(dbLogoUrl, logoStatus);
}

/**
 * Prefer a 64 or 96 px variant of the same crest in slots up to 32 CSS px.
 * The primary artwork remains available for larger marks.
 */
export function compactTeamLogoSrc(src: string | null | undefined, size?: number): string | null {
  if (!src) return null;
  if (size == null || size > 32) return src;

  const localMatch = src.match(LOCAL_TEAM_VECTOR);
  if (localMatch) {
    const id = Number(localMatch[1]);
    const override = TEAM_LOGO_OVERRIDES[id];
    if (override?.src === src && override.compact) return override.compact;
    if (COMPACT_VECTOR_TEAMS.has(id)) return `/logos/teams/${id}-96.webp`;
  }
  const providerId = providerTeamId(src);
  if (providerId != null && COMPACT_PROVIDER_TEAMS.has(providerId))
    return `/logos/teams/${providerId}-96.webp`;
  return src;
}
