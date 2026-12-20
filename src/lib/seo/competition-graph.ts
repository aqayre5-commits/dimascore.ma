import { sameAsForCompetition } from '@/lib/constants/entity-links';
import {
  buildCompetitionSeriesHref,
  type MegaMenuEntry,
} from '@/lib/constants/competitions-mega-menu';
import type { Locale } from '@/lib/i18n/config';
import { BASE_URL } from '@/lib/constants/site';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import {
  buildBotolaLeague,
  buildSportsLeague,
  competitionEntityId,
  type JsonLdNode,
} from './jsonld';

/** The competition's identity persists when a new edition takes over the landing page. */
export function buildFootballCompetitionEntity({
  entry,
  locale,
  name,
  league,
  country,
}: {
  entry: MegaMenuEntry;
  locale: Locale;
  name: string;
  league: boolean;
  country?: { name: string; url?: string };
}): JsonLdNode & { '@id': string } {
  const id = entry.competitionId;
  if (id === LEAGUE_IDS.BOTOLA_PRO_1) return buildBotolaLeague(BASE_URL, locale, name);
  const url = new URL(buildCompetitionSeriesHref(entry, locale), BASE_URL).href;
  const sameAs = sameAsForCompetition(id);
  if (league)
    return buildSportsLeague({ baseUrl: BASE_URL, competitionId: id, name, url, country, sameAs });
  return {
    '@type': 'Thing',
    '@id': competitionEntityId(BASE_URL, id),
    name,
    url,
    ...(sameAs?.length ? { sameAs } : {}),
  };
}
