import type { Locale } from '@/lib/i18n/config';
import { canonicalRoundLabel } from './round-labels';

export const AFCON_U23_QUALIFYING_COMPETITION_ID = 1015;
export const AFCON_U23_QUALIFYING_YEAR = 2027;

// The provider files the qualifying campaign under the 2027 tournament.
const QUALIFYING_ROUNDS = new Map([
  ['Quarter-finals', '1st Qualifying Round'],
  ['Semi-finals', '2nd Qualifying Round'],
  ['Final', '3rd Qualifying Round'],
]);

export function isAfconU23QualifyingEdition(
  competitionId: number,
  seasonYear: number | null | undefined,
): boolean {
  return (
    competitionId === AFCON_U23_QUALIFYING_COMPETITION_ID &&
    seasonYear === AFCON_U23_QUALIFYING_YEAR
  );
}

export function afconU23QualifyingRoundLabel(raw: string): string {
  const label = canonicalRoundLabel(raw);
  return QUALIFYING_ROUNDS.get(label) ?? label;
}

export const AFCON_U23_QUALIFYING_META: Record<Locale, { title: string; description: string }> = {
  en: {
    title: '2027 AFCON U23 qualifiers | Fixtures and results',
    description:
      'Follow the three two-legged qualifying rounds for the 2027 U23 Africa Cup of Nations in Egypt, with fixtures, results and aggregate scores.',
  },
  fr: {
    title: 'Qualifications CAN U23 2027 | Calendrier et résultats',
    description:
      'Suivez les trois tours aller-retour des qualifications pour la CAN U23 2027 en Égypte, avec le calendrier, les résultats et les scores cumulés.',
  },
  ar: {
    title: 'تصفيات كأس أمم أفريقيا تحت 23 سنة 2027 | المباريات والنتائج',
    description:
      'تابع الأدوار التأهيلية الثلاثة المؤهلة إلى كأس أمم أفريقيا تحت 23 سنة 2027 في مصر، مع المباريات والنتائج ومجموع أهداف الذهاب والإياب.',
  },
};
