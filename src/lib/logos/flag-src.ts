import type { LogoStatus } from './status';
import { providerTeamId, resolveTeamLogo } from '@/lib/constants/team-logos';
import { TEAM_IDS } from '@/lib/constants/canonical-ids';

const PROVIDER_FLAGS = 'https://media.api-sports.io/flags/';
const LOCAL_FLAGS = new Set([
  'ae',
  'ba',
  'bq',
  'de',
  'dz',
  'eg',
  'es',
  'fr',
  'gb-eng',
  'it',
  'ma',
  'mq',
  'nc',
  'sa',
  'tn',
  'tr',
]);

// Verified national sides whose provider record lacks or misidentifies the country.
const NATIONAL_COUNTRY_OVERRIDES: Readonly<Partial<Record<number, string>>> = {
  1494: 'ST',
  1496: 'SS',
  1499: 'SL',
  1521: 'GQ',
  1527: 'CF',
  1533: 'CV',
  1544: 'MO',
  1561: 'KP',
  1734: 'CI',
  4767: 'MO',
  5163: 'NC',
  5165: 'SB',
  5166: 'LK',
  5169: 'TC',
  5536: 'KN',
  5537: 'TL',
  5539: 'PR',
  5540: 'LC',
  5541: 'VC',
  8168: 'VG',
  8169: 'KY',
  8170: 'MS',
  8172: 'VI',
  8173: 'AS',
  8174: 'CK',
  8175: 'PG',
  8203: 'XK',
  10302: 'SN',
  10306: 'US',
  10340: 'NL',
  10341: 'MK',
  10359: 'BA',
  10366: 'IL',
  10939: 'KP',
  10985: 'SX',
  11010: 'VC',
  11044: 'SL',
  12509: 'HU',
  16065: 'CF',
  16199: 'BO',
  16203: 'PE',
  17122: 'DJ',
  17126: 'SS',
  17871: 'DO',
  17943: 'BA',
  17946: 'CY',
  17948: 'DK',
  17953: 'GE',
  17956: 'GR',
  17965: 'MD',
  17966: 'ME',
  17967: 'MK',
  17968: 'GB-NIR',
  17969: 'NO',
  17976: 'GB-SCT',
  17977: 'RS',
  17983: 'UA',
  18951: 'PR',
  19154: 'SG',
  20528: 'IN',
  20529: 'MA',
  20540: 'BJ',
  20545: 'GM',
  20548: 'GW',
  20550: 'MG',
  20559: 'SL',
  20993: 'DO',
  21443: 'QA',
  21461: 'BA',
  21463: 'BG',
  21478: 'RU',
  21481: 'GB-WLS',
  22342: 'US',
  22343: 'UA',
  22431: 'JP',
  22437: 'RS',
  22439: 'AE',
  22498: 'HU',
  22503: 'NC',
  22592: 'KR',
  23206: 'KP',
  23312: 'IL',
  23375: 'AR',
  23381: 'VE',
  23460: 'EC',
  23618: 'AU',
  23619: 'KP',
  24059: 'SB',
  24097: 'KE',
  24098: 'ZM',
  25096: 'HK',
  25097: 'IN',
  25102: 'MV',
  25108: 'SG',
  25229: 'MX',
  25280: 'RU',
  25282: 'US',
  25359: 'CN',
  26071: 'FJ',
  26085: 'NC',
  26529: 'CA',
  26531: 'UZ',
  26826: 'WS',
  26919: 'CV',
  27060: 'IE',
  27062: 'LU',
  27067: 'UZ',
  27068: 'UY',
  27070: 'SA',
  27072: 'US',
  27115: 'DE',
  27117: 'GH',
  27219: 'GB-ENG',
  27260: 'MK',
  27263: 'ME',
  27551: 'EG',
  27552: 'IQ',
  27739: 'CD',
  27740: 'ET',
  27741: 'GH',
  27742: 'MZ',
  27755: 'OM',
  27791: 'TN',
  28364: 'BJ',
  28365: 'IT',
  28366: 'NC',
  28367: 'PL',
  28368: 'PT',
  28369: 'TZ',
  28453: 'KM',
  28454: 'GQ',
  28455: 'ST',
  28456: 'ZW',
  28471: 'MW',
  28534: 'TD',
};

export function nationalFlagCountry(
  teamId: number | null | undefined,
  isNational: boolean | null | undefined,
  countryCode: string | null | undefined,
): string | null {
  const verified = teamId == null ? undefined : NATIONAL_COUNTRY_OVERRIDES[teamId];
  return verified ?? (isNational ? (countryCode ?? null) : null);
}
export function countryFlagSrc(countryCode: string | null | undefined): string | null {
  const code = countryCode?.trim().toLowerCase();
  if (!code || !/^[a-z]{2}(?:-[a-z]{3})?$/.test(code)) return null;
  return LOCAL_FLAGS.has(code) ? `/flags/${code}.svg` : `${PROVIDER_FLAGS}${code}.svg`;
}

export function isCountryFlagSrc(src: string | null): boolean {
  return !!src && (src.startsWith('/flags/') || src.startsWith(PROVIDER_FLAGS));
}

export type FlagImageInput = {
  teamId?: number | null;
  countryCode?: string | null;
  logoUrl?: string | null;
  isNational?: boolean | null;
  logoStatus?: LogoStatus | null;
};

/** National sides use their country flag. Clubs use their verified crest. */
export function flagImageSrc({
  teamId,
  countryCode,
  logoUrl,
  isNational,
  logoStatus,
}: FlagImageInput): string | null {
  const id = teamId ?? providerTeamId(logoUrl);
  const nationalCountry = nationalFlagCountry(id, isNational, countryCode);
  if (id !== TEAM_IDS.BASQUE_COUNTRY && (nationalCountry || isNational)) {
    return countryFlagSrc(nationalCountry);
  }
  const crest = resolveTeamLogo(teamId, logoUrl ?? null, logoStatus);
  return crest ?? (isNational == null ? countryFlagSrc(countryCode) : null);
}
