import { getTranslations } from 'next-intl/server';
import {
  afconU23QualifyingRoundLabel,
  isAfconU23QualifyingEdition,
} from '@/lib/competitions/afcon-u23-2027';
import { botolaRoundStageLabel } from '@/lib/competitions/botola-page-content';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import {
  findEntryByCompetitionId,
  isDomesticCup,
  isDomesticLeague,
} from '@/lib/constants/competitions-mega-menu';
import type { MatchDetail } from '@/lib/db/queries/match-detail';
import { getDirectoryCountry } from '@/lib/directory/country';
import type { Locale } from '@/lib/i18n/config';
import { localizeRound } from '@/lib/i18n/feed-labels';
import { matchweekNumber } from '@/lib/match/match-view';
import { canonicalCompetitionPath, competitionEditionPath } from './competition-canonical';
import { getCompetitionRouteRounds } from './competition-round-metadata';
import { competitionFixtureRoundSlug } from './competition-rounds';

type MatchRoundContext = Pick<
  MatchDetail,
  'competition' | 'groupLabel' | 'round' | 'roundNumber' | 'seasonYear'
>;

export async function getMatchNavigation(match: MatchRoundContext, locale: Locale) {
  const { competition, seasonYear } = match;
  const entry = findEntryByCompetitionId(competition.id);
  const round = match.round?.trim();
  const week = matchweekNumber(round);
  const countryCode = competition.countryCode;

  const [label, season, country] = await Promise.all([
    matchRoundLabel(match, locale, week),
    entry ? resolveCompetitionSeason(competition.id, seasonYear).catch(() => null) : null,
    entry && countryCode && (isDomesticLeague(entry) || isDomesticCup(entry))
      ? getDirectoryCountry(countryCode, locale).catch(() => null)
      : null,
  ]);

  // Botola’s undated hub serves the current edition. Link only after resolving the fixture’s
  // edition, so a failed lookup or an unpublished archive cannot lead to a different season.
  const isBotola = competition.id === LEAGUE_IDS.BOTOLA_PRO_1;
  const hubHref = entry ? canonicalCompetitionPath(entry, locale) : null;
  let editionHref: string | null = null;
  let roundHref: string | undefined;
  let roundKey: string | undefined;
  if (entry && season?.seasonYear === seasonYear && !season.requestedOutOfWindow) {
    editionHref = competitionEditionPath(entry, locale, seasonYear, season.currentSeasonYear);
    if (round && label) {
      const snapshot = await getCompetitionRouteRounds(competition.id, seasonYear).catch(
        () => null,
      );
      const slug =
        snapshot && competitionFixtureRoundSlug(competition.id, seasonYear, snapshot, match);
      if (slug) {
        roundKey = slug;
        roundHref = competitionEditionPath(
          entry,
          locale,
          seasonYear,
          season.currentSeasonYear,
          `/round/${slug}`,
        );
      }
    }
  }
  return {
    entry,
    editionHref,
    competitionHref: editionHref ?? (isBotola ? null : hubHref),
    roundHref,
    roundKey,
    roundLabel: label,
    country,
  };
}

async function matchRoundLabel(match: MatchRoundContext, locale: Locale, week: number | null) {
  const stage =
    match.roundNumber == null
      ? undefined
      : botolaRoundStageLabel(match.competition.id, match.seasonYear, match.roundNumber, locale);
  if (stage) return stage;

  const raw = match.round?.trim();
  if (week && match.competition.type === 'League') {
    const t = await getTranslations({ locale, namespace: 'matchCentre' });
    const n = week.toLocaleString(locale === 'ar' ? 'ar-MA' : locale);
    return t('board.matchweek', { n });
  }
  const groupDay = /^Group Stage\s*-\s*(\d+)$/i.exec(raw ?? '')?.[1];
  const matchday = week ?? (groupDay ? Number(groupDay) : null);
  if (matchday) {
    const t = await getTranslations({ locale, namespace: 'domesticCup' });
    const stage = localizeRound(match.groupLabel ?? (groupDay ? 'Group Stage' : null), locale);
    const day = t('matchday', { n: matchday });
    return stage ? `${stage} · ${day}` : day;
  }
  const label =
    raw && isAfconU23QualifyingEdition(match.competition.id, match.seasonYear)
      ? afconU23QualifyingRoundLabel(raw)
      : raw || match.groupLabel;
  return localizeRound(label, locale) || null;
}
