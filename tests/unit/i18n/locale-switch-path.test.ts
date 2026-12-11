import { describe, expect, it } from 'vitest';
import { localeSwitchPath } from '@/lib/i18n/locale-switch-path';
import { matchTabByHash } from '@/lib/ui/tab-hash';

describe('localeSwitchPath', () => {
  it('preserves the selected Tracker season on the approved localized paths', () => {
    const arabic = '/ar/كرة-القدم/المغرب/البطولة-الاحترافية/تطور-الترتيب?season=2025';
    const french = '/fr/football/maroc/botola-pro/suivi-du-classement?season=2025';
    const english = '/en/football/morocco/botola-pro/tracker?season=2025';

    expect(localeSwitchPath(new URL('https://example.test' + arabic), 'fr')).toBe(french);
    expect(localeSwitchPath(new URL('https://example.test' + french), 'en')).toBe(english);
    expect(localeSwitchPath(new URL('https://example.test' + english), 'ar')).toBe(arabic);
  });

  it('maps club and national sections to the correct French route', () => {
    expect(localeSwitchPath(new URL('https://example.test/en/club/wydad-ac-968/squad'), 'fr')).toBe(
      '/fr/team/morocco/wydad-ac/squad',
    );
    expect(
      localeSwitchPath(
        new URL('https://example.test/en/teams/wales/new-club-1900000000/squad'),
        'ar',
      ),
    ).toBe('/ar/team/wales/new-club-1900000000/squad');
    expect(
      localeSwitchPath(new URL('https://example.test/en/national-team/morocco-31/matches'), 'fr'),
    ).toBe('/fr/team/morocco/men/matches');
    expect(
      localeSwitchPath(new URL('https://example.test/fr/selection/france-2/effectif'), 'ar'),
    ).toBe('/ar/team/france/men/squad');
    expect(
      localeSwitchPath(new URL('https://example.test/ar/team/france/women-u20/matches'), 'en'),
    ).toBe('/en/team/france/women-u20/matches');
  });

  it('keeps relative query and hash state across languages', () => {
    expect(localeSwitchPath(new URL('https://example.test/en?day=2026-11-29'), 'fr')).toBe(
      '/fr?day=2026-11-29',
    );
    expect(
      localeSwitchPath(new URL('https://example.test/en/edition/maroc?tab=results'), 'ar'),
    ).toBe('/ar/country/morocco?tab=results');
    expect(
      localeSwitchPath(
        new URL('https://example.test/en/match/a-vs-b-42?source=home#lineups'),
        'fr',
      ),
    ).toBe('/fr/match/a-vs-b-42?source=home#lineups');
  });

  it('switches the Morocco country hub and its legacy country-code alias across locales', () => {
    const arabic = encodeURI('/ar/كرة-القدم/دولة/المغرب/MAR');
    expect(localeSwitchPath(new URL('https://example.test/ar/country/ma?view=teams'), 'ar')).toBe(
      '/ar/country/morocco?view=teams',
    );
    expect(localeSwitchPath(new URL('https://example.test' + arabic + '?view=teams'), 'fr')).toBe(
      '/fr/country/morocco?view=teams',
    );
  });

  it('switches the Algeria and Tunisia country hubs with view filters', () => {
    expect(
      localeSwitchPath(new URL('https://example.test/en/country/dz?view=competitions'), 'ar'),
    ).toBe('/ar/country/algeria?view=competitions');
    expect(
      localeSwitchPath(new URL('https://example.test/ar/country/tunisia?view=teams'), 'fr'),
    ).toBe('/fr/country/tunisia?view=teams');
  });

  it('switches named country hubs and their code aliases with view filters', () => {
    expect(localeSwitchPath(new URL('https://example.test/fr/country/fr?view=teams'), 'ar')).toBe(
      '/ar/country/france?view=teams',
    );
    expect(
      localeSwitchPath(new URL('https://example.test/ar/country/england?view=competitions'), 'fr'),
    ).toBe('/fr/country/england?view=competitions');
  });

  it('translates a player fragment and reads it as a deep link after refresh', () => {
    const source = new URL('https://example.test/fr/joueur/hakimi-2780#carriere');
    const target = new URL(localeSwitchPath(source, 'ar'), source.origin);
    const tab = { key: 'career', hash: 'المسيرة' };
    expect(target.pathname).toBe('/ar/player/hakimi-2780');
    expect(matchTabByHash([tab], target.hash.slice(1))).toBe(tab);
    expect(localeSwitchPath(target, 'en')).toBe('/en/player/hakimi-2780#career');
  });
});
