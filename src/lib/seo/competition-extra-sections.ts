import type { MegaMenuEntry } from '@/lib/constants/competitions-mega-menu';
import type { Locale } from '@/lib/i18n/config';
import { competitionEditionPath } from './competition-canonical';

export function competitionCalendarPath(entry: MegaMenuEntry, locale: Locale, year: number) {
  return competitionEditionPath(entry, locale, year, null, '/calendar');
}
