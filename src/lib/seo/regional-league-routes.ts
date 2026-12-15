import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { getCountrySlug } from '@/lib/constants/country-slugs';
import type { Locale } from '@/lib/i18n/config';

const localizedLeagues = new Set<number>([
  LEAGUE_IDS.BOTOLA_2,
  LEAGUE_IDS.ALGERIA_LIGUE_1,
  LEAGUE_IDS.TUNISIA_LIGUE_1,
]);

export function usesLocalizedFootballRoute(competitionId: number): boolean {
  return localizedLeagues.has(competitionId);
}

export function regionalLeaguePath(
  entry: { countryKey: string; slugs: Record<Locale, string> },
  locale: Locale,
) {
  const sport = locale === 'ar' ? 'كرة-القدم' : 'football';
  return `/${locale}/${sport}/${getCountrySlug(entry.countryKey, locale)}/${entry.slugs[locale]}`;
}
