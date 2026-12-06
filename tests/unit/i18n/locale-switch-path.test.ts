import { describe, expect, it } from 'vitest';
import { localeSwitchPath } from '@/lib/i18n/locale-switch-path';
import { matchTabByHash } from '@/lib/ui/tab-hash';

describe('localeSwitchPath', () => {
  it('maps club and national sections to the correct French route', () => {
    expect(localeSwitchPath(new URL('https://example.test/en/club/wydad-ac-795/squad'), 'fr')).toBe(
      '/fr/club/wydad-ac-795/effectif',
    );
    expect(
      localeSwitchPath(new URL('https://example.test/en/national-team/morocco-31/matches'), 'fr'),
    ).toBe('/fr/selection/morocco-31/matchs');
  });

  it('keeps relative query and hash state across languages', () => {
    expect(localeSwitchPath(new URL('https://example.test/en?day=2026-11-29'), 'fr')).toBe(
      '/fr?day=2026-11-29',
    );
    expect(
      localeSwitchPath(new URL('https://example.test/en/edition/maroc?tab=results'), 'ar'),
    ).toBe(encodeURI('/ar/كرة-القدم/دولة/المغرب/MAR?tab=results'));
    expect(
      localeSwitchPath(new URL('https://example.test/en/match/a-b-42?source=home#lineups'), 'fr'),
    ).toBe('/fr/match/a-b-42?source=home#lineups');
  });

  it('switches the Morocco country hub and its legacy country-code alias across locales', () => {
    const arabic = encodeURI('/ar/كرة-القدم/دولة/المغرب/MAR');
    expect(localeSwitchPath(new URL('https://example.test/ar/country/ma?view=teams'), 'ar')).toBe(
      `${arabic}?view=teams`,
    );
    expect(localeSwitchPath(new URL('https://example.test' + arabic + '?view=teams'), 'fr')).toBe(
      '/fr/edition/maroc?view=teams',
    );
  });

  it('translates a player fragment and reads it as a deep link after refresh', () => {
    const source = new URL('https://example.test/fr/joueur/hakimi-2780#carriere');
    const target = new URL(localeSwitchPath(source, 'ar'), source.origin);
    const tab = { key: 'career', hash: 'المسيرة' };
    expect(target.pathname).toBe('/ar/joueur/hakimi-2780');
    expect(matchTabByHash([tab], target.hash.slice(1))).toBe(tab);
    expect(localeSwitchPath(target, 'en')).toBe('/en/joueur/hakimi-2780#career');
  });
});
