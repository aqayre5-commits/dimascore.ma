import { describe, expect, it } from 'vitest';
import { crestAlt, goalMarker, localizeRound, matchupLabel } from '@/lib/i18n/feed-labels';
import {
  afconU23QualifyingRoundLabel,
  isAfconU23QualifyingEdition,
} from '@/lib/competitions/afcon-u23-2027';
import { flagImageSrc } from '@/components/shared/Flag';

describe('fixture labels', () => {
  it('never says "vs" in Arabic', () => {
    expect(matchupLabel('المغرب', 'إسبانيا', 'ar')).toBe('المغرب ضد إسبانيا');
    expect(matchupLabel('Morocco', 'Spain', 'en')).toBe('Morocco vs Spain');
    expect(goalMarker('penalty', 'ar')).not.toMatch(/[A-Za-z]/);
    expect(goalMarker('ownGoal', 'ar')).not.toMatch(/[A-Za-z]/);
    expect(crestAlt('المغرب', 'ar', true)).toBe('علم المغرب');
  });

  it('localizes the final qualifying round for the 2027 AFCON U23 campaign', () => {
    expect(isAfconU23QualifyingEdition(1015, 2027)).toBe(true);
    expect(isAfconU23QualifyingEdition(1015, 2023)).toBe(false);
    expect(isAfconU23QualifyingEdition(953, 2027)).toBe(false);

    const round = afconU23QualifyingRoundLabel('Final');
    expect(localizeRound(round, 'en')).toBe('3rd Qualifying Round');
    expect(localizeRound(round, 'fr')).toBe('3e tour de qualification');
    expect(localizeRound(round, 'ar')).toBe('الدور التأهيلي الثالث');
  });
});

describe('flagImageSrc (the image the header shows, reused by the SportsEvent image)', () => {
  it('is the flag for a national team and the crest for a club', () => {
    expect(flagImageSrc({ countryCode: 'MA', logoUrl: 'https://x/31.png', isNational: true })).toBe(
      '/flags/ma.svg',
    );
    expect(
      flagImageSrc({ countryCode: 'GB', logoUrl: 'https://x/50.png', isNational: false }),
    ).toBe('https://x/50.png');
  });
});
