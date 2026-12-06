import type { Locale } from '@/lib/i18n/config';
import type { MegaMenuEntry } from '@/lib/constants/competitions-mega-menu';
import type { getCompetitionById } from '@/lib/db/queries/league';
import { renderDomesticCupPage } from './render-domestic-cup-page';

/** Render remaining finals and qualifiers with the shared fixtures, standings and draw. */
export function renderGenericCupPage(
  competition: NonNullable<Awaited<ReturnType<typeof getCompetitionById>>>,
  entry: MegaMenuEntry,
  locale: Locale,
  rawLocale: string,
  seasonParam?: string,
  roundSlug?: string,
  bracket = false,
) {
  return renderDomesticCupPage(
    competition,
    entry,
    locale,
    rawLocale,
    seasonParam,
    roundSlug,
    bracket,
    { legacyGroupStage: true },
  );
}
