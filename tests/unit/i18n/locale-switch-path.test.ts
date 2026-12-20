import { describe, expect, it } from 'vitest';
import { localeSwitchPath } from '@/lib/i18n/locale-switch-path';
import { resolveBotolaTrackerPath } from '@/lib/seo/botola-tracker-paths';
import { matchTabByHash } from '@/lib/ui/tab-hash';

describe('localeSwitchPath', () => {
  it('resolves localized Tracker aliases and preserves comparison query state', () => {
    const query = '?season=2025&chartMetric=points&chartRound=9&chartClubs=969%2C971';
    const arabic = '/ar/كرة-القدم/المغرب/البطولة-الاحترافية/تطور-الترتيب';
    const french = '/fr/football/maroc/botola-pro/suivi-du-classement';
    const tracker = '/football/morocco/botola-pro/tracker';
    const url = (source: string) => new URL('https://example.test' + source + query);

    expect(localeSwitchPath(url(arabic), 'fr')).toBe(
      '/fr/football/maroc/botola-pro/evolution-du-classement' + query,
    );
    expect(localeSwitchPath(url(french), 'en')).toBe('/en' + tracker + query);
    expect(localeSwitchPath(url('/en' + tracker), 'ar')).toBe(
      '/ar/كرة-القدم/المغرب/البطولة-الاحترافية/تطور-ترتيب-البطولة' + query,
    );
  });

  it('resolves the previous Arabic and French Tracker URLs directly to the new owner', () => {
    expect(
      resolveBotolaTrackerPath(encodeURI('/ar/كرة-القدم/المغرب/البطولة-الاحترافية/تطور-الترتيب')),
    ).toEqual({
      locale: 'ar',
      canonical: '/ar/كرة-القدم/المغرب/البطولة-الاحترافية/تطور-ترتيب-البطولة',
      renderer: '/ar/botola-tracker-preview',
    });
    expect(resolveBotolaTrackerPath('/fr/football/maroc/botola-pro/suivi-du-classement')).toEqual({
      locale: 'fr',
      canonical: '/fr/football/maroc/botola-pro/evolution-du-classement',
      renderer: '/fr/football/maroc/botola-pro/suivi-du-classement',
    });
    expect(resolveBotolaTrackerPath('/en/football/morocco/botola-pro/tracker')).toMatchObject({
      locale: 'en',
      canonical: '/en/football/morocco/botola-pro/tracker',
    });
    expect(resolveBotolaTrackerPath('/ar/botola-tracker-preview')).toBeNull();
  });

  it('preserves the historical Botola page and translates the Teams fragment', () => {
    const historical = '/football/morocco/botola-pro/2025';
    const french = new URL('https://example.test/fr' + historical + '#equipes');
    const ar = new URL(localeSwitchPath(french, 'ar'), french.origin);
    expect(ar.pathname).toBe(encodeURI('/ar/كرة-القدم/المغرب/البطولة-الاحترافية/2025'));
    expect(decodeURIComponent(ar.hash)).toBe('#الفرق');
    expect(localeSwitchPath(ar, 'en')).toBe('/en' + historical + '#teams');
    expect(localeSwitchPath(ar, 'fr')).toBe('/fr/football/maroc/botola-pro/2025#equipes');
  });

  it('preserves Botola matchweek and calendar context for each locale', () => {
    const fixtures = '/football/morocco/botola-pro/fixtures?matchweek=9';
    const from = new URL('https://example.test/ar' + fixtures);
    expect(localeSwitchPath(from, 'fr')).toBe('/fr/football/maroc/botola-pro/matchs?matchweek=9');
    const calendar = '/football/morocco/botola-pro/2026/calendar';
    expect(localeSwitchPath(new URL('https://example.test/fr' + calendar), 'ar')).toBe(
      '/ar/كرة-القدم/المغرب/البطولة-الاحترافية/2026/البرنامج',
    );
  });

  it('keeps the Calendar or Champions League section and season when switching language', () => {
    expect(
      localeSwitchPath(
        new URL('https://example.test/en/competition-calendar/premier-league/2025?ref=fixtures'),
        'ar',
      ),
    ).toBe('/ar/كرة-القدم/إنجلترا/الدوري-الإنجليزي-الممتاز/2025/البرنامج?ref=fixtures');
    expect(
      localeSwitchPath(
        new URL('https://example.test/ar/league-view/champions-league/stats/2025'),
        'fr',
      ),
    ).toBe('/fr/football/europe/ligue-des-champions/2025/statistiques');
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
