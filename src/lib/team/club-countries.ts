import { getCountryNames } from '@/lib/constants/country-names-i18n';
import { slugify } from '@/lib/ingestion/slug';
import { normalizeCountryDirectoryCode } from '@/lib/seo/country-directory-url';
import clubCountryCodes from './club-country-codes.json';

const COUNTRY_BY_CLUB_ID = new Map(
  Object.entries(clubCountryCodes.countries).flatMap(([code, ids]) =>
    ids.map((id) => [id, code] as const),
  ),
);
const UNSCOPED_TEAM_IDS = new Set(clubCountryCodes.unscopedTeamIds);

// Match the published football association names where the display dictionary differs.
const FOOTBALL_COUNTRY_SLUGS: Readonly<Partial<Record<string, string>>> = {
  CD: 'dr-congo',
  CG: 'congo',
  SD: 'sudan',
  SS: 'south-sudan',
  SX: 'sint-maarten',
  US: 'united-states',
};

export function clubCountryCode(id: number | null, storedCode?: string | null): string | null {
  if (id != null && UNSCOPED_TEAM_IDS.has(id)) return null;
  const verified = id == null ? undefined : COUNTRY_BY_CLUB_ID.get(id);
  return verified ?? (storedCode ? normalizeCountryDirectoryCode(storedCode) : null);
}

export function clubCountrySlug(code: string | null): string | null {
  if (!code) return null;
  const name = getCountryNames(code)?.en;
  return FOOTBALL_COUNTRY_SLUGS[code] ?? (name ? slugify(name) : null);
}
