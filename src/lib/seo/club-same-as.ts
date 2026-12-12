import { sameAsForTeam } from '@/lib/constants/entity-links';
import type { Locale } from '@/lib/i18n/config';
import { teamHubKind } from '@/lib/team/hub-paths';
import links from './club-identity-links.json';

interface ClubIdentity {
  wikidata: string;
  articles: Partial<Record<Locale, string>>;
}

const reviewedClubs: Readonly<Partial<Record<number, ClubIdentity>>> = links.clubs;

export function sameAsForSportsTeam(
  team: { id: number; isNational?: boolean | null } | null | undefined,
  locale: Locale,
): string[] | undefined {
  if (!team) return undefined;
  if (teamHubKind(team) === 'national') return sameAsForTeam(team.id);

  const club = reviewedClubs[team.id];
  if (!club) return undefined;

  const wikidata = `https://www.wikidata.org/wiki/${club.wikidata}`;
  const article = club.articles[locale];
  return article ? [wikidata, article] : [wikidata];
}
