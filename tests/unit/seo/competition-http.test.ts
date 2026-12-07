import { describe, expect, it, vi } from 'vitest';
import { resolveCompetitionRequest } from '@/lib/seo/competition-http';
import { competitionAlternates, rewriteCompetitionPath } from '@/lib/seo/competition-canonical';
import { competitionFixtureRoundSlug, competitionRoundSlugs } from '@/lib/seo/competition-rounds';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';

const year = (value: number, isCurrent = false) => ({ year: value, fixtureCount: 42, isCurrent });
const loadSeasons = async (id: number) => ({
  currentSeasonYear: id === 922 ? 2025 : 2026,
  availableSeasons: [
    year(2022),
    year(2023),
    year(2024),
    year(2025, id === 922),
    year(2026, id !== 922),
  ],
});
const leagueIds = new Set<number>([
  LEAGUE_IDS.BOTOLA_PRO_1,
  LEAGUE_IDS.BOTOLA_2,
  LEAGUE_IDS.ALGERIA_LIGUE_1,
  LEAGUE_IDS.TUNISIA_LIGUE_1,
]);
const loadRounds = async (id: number) => ({
  type: leagueIds.has(id) ? 'League' : 'Cup',
  groupLabels: ['Group Stage - Group A', 'Group B'],
  rounds: [
    { round: 'Quarter-finals', roundNumber: null },
    { round: 'Regular Season - 9', roundNumber: 9 },
  ],
});
const resolve = (path: string, query = '') =>
  resolveCompetitionRequest(path, new URLSearchParams(query), loadSeasons, loadRounds);

const BOTOLA = '/en/competition/morocco/botola-pro';
const UCL = '/en/competition/europe/uefa-champions-league';

describe('2027 AFCON U23 qualifying links', () => {
  const loadQualifierSeasons = async () => ({
    currentSeasonYear: 2027,
    availableSeasons: [{ ...year(2027, true), startDate: '2026-09-20', endDate: '2027-03-30' }],
  });
  const loadQualifierRounds = async () => ({
    type: 'Cup',
    groupLabels: [],
    rounds: ['Quarter-finals', 'Semi-finals', 'Final'].map((round) => ({
      round,
      roundNumber: null,
    })),
  });

  it.each(['ar', 'fr', 'en'])(
    'retains round links as direct localized redirects in %s',
    async (locale) => {
      const base = `/${locale}/competition/africa/afcon-u23`;
      const resolveRound = (path: string) =>
        resolveCompetitionRequest(
          path,
          new URLSearchParams(),
          loadQualifierSeasons,
          loadQualifierRounds,
        );
      for (const [legacy, ordinal] of [
        ['quarter-finals', '1st'],
        ['semi-finals', '2nd'],
        ['final', '3rd'],
      ]) {
        const target = `${base}/round/${ordinal}-qualifying-round`;
        expect(await resolveRound(`${base}/round/${legacy}`)).toEqual({
          kind: 'redirect',
          pathname: target,
          dropSeasonQuery: false,
          status: 308,
        });
        expect(await resolveRound(target)).toBeNull();
      }
      expect(await resolveRound(`${base}/round/group-a`)).toEqual({ kind: 'missing' });
      expect(await resolveRound(`${base}/bracket`)).toBeNull();
    },
  );
});

describe('competition routing before streaming', () => {
  it.each([
    '/en/competition/dummy/botola-pro',
    '/en/leagues/morocco/premier-league',
    '/en/competition/england/la-liga/fixtures',
    '/en/competition/spain/fa-cup',
    '/en/competition/england/fa-cup/bracket',
    '/en/competition/tunisia/algeria-ligue-1',
    '/en/competition/algeria/tunisia-ligue-1',
    '/en/competition/morocco/not-a-league',
    '/en/competition/morocco/botola-pro/unpublished-section',
    '/en/competition/morocco/botola-pro/2024/round',
    '/en/competition/morocco/botola-pro/2024/round/never-a-round',
    '/en/competition/morocco/botola-pro/2024/round/11',
    '/en/competition/morocco/botola-pro/bracket',
    '/en/competition/uefa/champions-league/2031',
    '/en/competition/africa/uefa-champions-league',
    '/en/competition/europe/caf-champions-league/2025/bracket',
    '/en/competition/uefa/champions-league/2023/round/knockout-play-offs',
  ])('rejects %s with an HTTP-level missing result', async (path) => {
    expect(await resolve(path)).toEqual({ kind: 'missing' });
  });

  it('sends the previous Botola hub to the localized URL and preserves historic seasons', async () => {
    const legacy = '/ar/competition/maroc/botola-pro';
    const localized = '/ar/competition/morocco/botola-pro';
    expect(await resolve(legacy)).toEqual({
      kind: 'redirect',
      pathname: localized,
      dropSeasonQuery: false,
      status: 308,
    });
    expect(await resolve(encodeURI(localized))).toBeNull();
    expect(await resolve(`${legacy}/2024`)).toMatchObject({
      pathname: `${localized}/2024`,
      status: 308,
    });
    expect(rewriteCompetitionPath(encodeURI(localized), 'en')).toBe(BOTOLA);
  });

  it.each(['ar', 'fr', 'en'])(
    'migrates the published Morocco competition families in %s',
    async (locale) => {
      const bases = [
        [
          'leagues/botola-pro',
          'competition/morocco/botola-pro',
          [
            '',
            '/fixtures',
            '/standings',
            '/stats',
            '/2024',
            '/2024/fixtures',
            '/2026',
            '/2026/round/9',
          ],
        ],
        [
          'leagues/botola-2',
          'competition/morocco/botola-2',
          [
            '',
            '/fixtures',
            '/standings',
            '/stats',
            '/2024',
            '/2024/round/9',
            '/2026/round/9',
            '/round/9',
          ],
        ],
        [
          'competitions/coupe-du-trone',
          'competition/morocco/coupe-du-trone',
          ['', '/2024', '/2024/round/quarter-finals'],
        ],
      ] as const;
      for (const [oldBase, newBase, suffixes] of bases) {
        for (const suffix of suffixes) {
          const before = `/${locale}/${oldBase}${suffix}`;
          const final = `/${locale}/${newBase}${suffix}`;
          expect(await resolve(before)).toEqual({
            kind: 'redirect',
            pathname: final,
            dropSeasonQuery: false,
            status: 308,
          });
          expect(await resolve(final)).toBeNull();
        }
      }
    },
  );

  it('handles a recorded ISO-code alias and season queries without following another alias', async () => {
    expect(await resolve('/ar/competition/ma/botola-2')).toMatchObject({
      pathname: '/ar/competition/morocco/botola-2',
      status: 308,
    });
    const archive = '/fr/competition/morocco/botola-2/2025/standings';
    expect(await resolve('/fr/leagues/botola-2/standings', 'season=2025&utm=archive')).toEqual({
      kind: 'redirect',
      pathname: archive,
      dropSeasonQuery: true,
      status: 308,
    });
    expect(await resolve(archive, 'utm=archive')).toBeNull();
    const currentTable = '/ar/competition/morocco/botola-pro/standings';
    expect(await resolve('/ar/leagues/botola-pro/2026/standings')).toEqual({
      kind: 'redirect',
      pathname: currentTable,
      dropSeasonQuery: false,
      status: 307,
    });
    expect(await resolve(currentTable)).toBeNull();
  });

  it.each(['ar', 'fr', 'en'] as const)(
    'migrates the Algerian and Tunisian leagues and all their published section routes in %s',
    async (locale) => {
      for (const [country, slug] of [
        ['algeria', 'algeria-ligue-1'],
        ['tunisia', 'tunisia-ligue-1'],
      ]) {
        const oldHub = `/${locale}/leagues/${slug}`;
        const newHub = `/${locale}/competition/${country}/${slug}`;
        for (const suffix of [
          '',
          '/fixtures',
          '/standings',
          '/stats',
          '/tracker',
          '/2024',
          '/2024/stats',
          '/2024/round/9',
          '/2026/round/9',
          '/round/9',
          '/opengraph-image-i9zysm',
        ]) {
          for (const previous of [oldHub, `/${locale}/leagues/${country}/${slug}`]) {
            expect(await resolve(`${previous}${suffix}`)).toEqual({
              kind: 'redirect',
              pathname: `${newHub}${suffix}`,
              dropSeasonQuery: false,
              status: suffix === '/tracker' ? 301 : 308,
            });
          }
          expect(await resolve(`${newHub}${suffix}`)).toBeNull();
        }
        expect(await resolve(`${oldHub}/standings`, 'season=2025&scope=away')).toEqual({
          kind: 'redirect',
          pathname: `${newHub}/2025/standings`,
          dropSeasonQuery: true,
          status: 308,
        });
        expect(await resolve(`${newHub}/2025/standings`, 'scope=away')).toBeNull();
        expect(await resolve(`${oldHub}/2026/fixtures`)).toMatchObject({
          pathname: `${newHub}/fixtures`,
          status: 307,
        });
      }
    },
  );

  it.each([
    ['en', 'dz/algeria-ligue-1', 'algeria/algeria-ligue-1'],
    ['fr', 'algerie/ligue-1-algerie', 'algeria/algeria-ligue-1'],
    ['ar', 'الجزائر/الدوري-الجزائري', 'algeria/algeria-ligue-1'],
    ['en', 'tn/tunisia-ligue-1', 'tunisia/tunisia-ligue-1'],
    ['fr', 'tunisie/ligue-1-tunisie', 'tunisia/tunisia-ligue-1'],
    ['ar', 'تونس/الدوري-التونسي', 'tunisia/tunisia-ligue-1'],
  ])(
    'resolves old %s competition names to the final league and round',
    async (locale, old, next) => {
      const target = `/${locale}/competition/${next}/2025/round/9`;
      expect(await resolve(encodeURI(`/${locale}/competition/${old}/2025/round/09`))).toEqual({
        kind: 'redirect',
        pathname: target,
        dropSeasonQuery: false,
        status: 308,
      });
      expect(await resolve(target)).toBeNull();
    },
  );

  it.each([
    ['en', 'england/fa-cup', 'gb-eng/fa-cup'],
    ['fr', 'spain/copa-del-rey', 'espagne/coupe-du-roi'],
    ['ar', 'england/fa-cup', 'إنجلترا/كأس-إنجلترا'],
  ])('migrates cup rounds and tab aliases in one hop in %s', async (locale, canonical, legacy) => {
    const final = `/${locale}/competition/${canonical}`;
    const slug = canonical.split('/')[1];
    for (const alias of [`/${locale}/competitions/${slug}`, `/${locale}/competition/${legacy}`]) {
      expect(await resolve(alias)).toMatchObject({ pathname: final, status: 308 });
      expect(await resolve(`${alias}/stats`)).toMatchObject({ pathname: final, status: 301 });
      expect(await resolve(`${alias}/2024/round/quarter-finals`)).toMatchObject({
        pathname: `${final}/2024/round/quarter-finals`,
        status: 308,
      });
      expect(await resolve(`${alias}/fixtures`, 'season=2024&ref=cup')).toEqual({
        kind: 'redirect',
        pathname: `${final}/2024`,
        dropSeasonQuery: true,
        status: 308,
      });
    }
    expect(await resolve(final)).toBeNull();
    expect(await resolve(`${final}/2024/round/quarter-finals`)).toBeNull();
    expect(await resolve(`${final}/2024`, 'ref=cup')).toBeNull();
  });

  it('validates the archive and keeps the explicit current edition available across its rollover', async () => {
    expect(await resolve(`${BOTOLA}/2024/round/9`)).toBeNull();
    expect(await resolve(`${BOTOLA}/2026`)).toBeNull();
  });

  it('moves fixed Botola 2026 rounds permanently and keeps the seasonless route flexible', async () => {
    const target = '/ar/competition/morocco/botola-pro/2026/round/9';
    expect(await resolve('/ar/competition/maroc/botola-pro/2026/round/09')).toEqual({
      kind: 'redirect',
      pathname: target,
      dropSeasonQuery: false,
      status: 308,
    });
    expect(await resolve('/ar/competition/maroc/botola-pro/round/9')).toEqual({
      kind: 'redirect',
      pathname: target,
      dropSeasonQuery: false,
      status: 307,
    });
    expect(await resolve(encodeURI(target))).toBeNull();
    expect(await resolve('/fr/competition/maroc/botola-pro/2026/journee/9')).toMatchObject({
      pathname: '/fr/competition/morocco/botola-pro/2026/round/9',
      status: 308,
    });
    expect(await resolve('/fr/competition/maroc/botola-pro/2026/journee/30')).toEqual({
      kind: 'missing',
    });
  });

  it('routes published leagues to the tracker and keeps the season on aliases', async () => {
    expect(
      await resolve('/en/competition/england/premier-league/tracker', 'season=2024'),
    ).toBeNull();
    expect(
      await resolve('/en/competition/angleterre/premier-league/tracker', 'season=2024'),
    ).toEqual({
      kind: 'redirect',
      pathname: '/en/competition/england/premier-league/tracker',
      dropSeasonQuery: false,
      status: 301,
    });
    expect(await resolve('/en/competition/france/ligue-1/tracker')).toBeNull();
    expect(await resolve('/en/competition/saudi-arabia/saudi-pro-league/tracker')).toBeNull();
    expect(await resolve(`${BOTOLA}/tracker`)).toBeNull();
    expect(await resolve('/en/competition/morocco/coupe-du-trone/tracker')).toEqual({
      kind: 'missing',
    });
    expect(await resolve(`${UCL}/tracker`)).toEqual({ kind: 'missing' });
  });

  it('sends a country-code URL with an archive query straight to the final tab', async () => {
    const target = '/en/competition/england/premier-league/2025/fixtures';
    for (const alias of [
      '/en/competition/gb-eng/premier-league/fixtures',
      '/en/leagues/england/premier-league/fixtures',
      '/en/competitions/england/premier-league/fixtures',
    ]) {
      expect(await resolve(alias, 'season=2025&utm=archive')).toEqual({
        kind: 'redirect',
        pathname: target,
        dropSeasonQuery: true,
        status: 308,
      });
    }
    expect(await resolve(target, 'utm=archive')).toBeNull();
  });

  it.each(['ar', 'fr', 'en'])(
    'keeps a shared Fixtures matchweek on its season in %s',
    async (locale) => {
      const base = `/${locale}/competition/england/premier-league`;
      const current = `${base}/2026/fixtures`;
      const archived = `${base}/2025/fixtures`;
      const query = 'matchweek=19&utm=share';

      expect(await resolve(current, query)).toBeNull();
      expect(await resolve(archived, query)).toBeNull();
      expect(await resolve(`${base}/fixtures`, `season=2026&${query}`)).toEqual({
        kind: 'redirect',
        pathname: current,
        dropSeasonQuery: true,
        status: 307,
      });
      expect(
        await resolve(`/${locale}/leagues/england/premier-league/2026/fixtures`, query),
      ).toEqual({
        kind: 'redirect',
        pathname: current,
        dropSeasonQuery: false,
        status: 307,
      });

      const afterRollover = async () => ({
        currentSeasonYear: 2027,
        availableSeasons: [year(2025), year(2026), year(2027, true)],
      });
      expect(
        await resolveCompetitionRequest(
          current,
          new URLSearchParams(query),
          afterRollover,
          loadRounds,
        ),
      ).toBeNull();
    },
  );

  it.each(['', 'matchweek=0', 'matchweek=01', 'matchweek=1&matchweek=2'])(
    'flattens a current dated Fixtures path without a valid matchweek (%s)',
    async (query) => {
      expect(await resolve('/en/competition/england/premier-league/2026/fixtures', query)).toEqual({
        kind: 'redirect',
        pathname: '/en/competition/england/premier-league/fixtures',
        dropSeasonQuery: false,
        status: 307,
      });
    },
  );

  it('resolves all parts of a compound alias directly to the locale and edition destination', async () => {
    expect(
      await resolve('/ar/competition/المغرب/البطولة-الاحترافية/2024/round/matchday-09'),
    ).toEqual({
      kind: 'redirect',
      pathname: '/ar/competition/morocco/botola-pro/2024/round/9',
      dropSeasonQuery: false,
      status: 308,
    });
    expect(await resolve('/fr/competitions/morocco/botola-pro/fixtures')).toEqual({
      kind: 'redirect',
      pathname: '/fr/competition/morocco/botola-pro/fixtures',
      dropSeasonQuery: false,
      status: 308,
    });
    expect(await resolve('/en/competition/uefa/ucl/bracket', 'season=2024&utm=fixture')).toEqual({
      kind: 'redirect',
      pathname: `${UCL}/2024/bracket`,
      dropSeasonQuery: true,
      status: 308,
    });
    expect(await resolve(`${UCL}/2024/bracket`)).toBeNull();
  });

  it.each(['ar', 'fr', 'en'])(
    'preserves flat, federation and transitional aliases in %s',
    async (locale) => {
      const target = `/${locale}/competition/europe/uefa-champions-league`;
      for (const alias of [
        'competitions/champions-league',
        'competition/uefa/champions-league',
        'competitions/europe/uefa-champions-league',
      ]) {
        const previous = `/${locale}/${alias}`;
        expect(await resolve(previous)).toMatchObject({ pathname: target, status: 308 });
        expect(await resolve(`${previous}/2024/round/round-of-32`)).toEqual({
          kind: 'redirect',
          pathname: `${target}/2024/round/knockout-play-offs`,
          dropSeasonQuery: false,
          status: 308,
        });
      }
      expect(await resolve(target)).toBeNull();
      expect(await resolve(`${target}/2024/round/knockout-play-offs`)).toBeNull();
      expect(await resolve(`/${locale}/competition/caf/caf-champions-league`)).toMatchObject({
        pathname: `/${locale}/competition/africa/caf-champions-league`,
        status: 308,
      });
    },
  );

  it.each(['ar', 'fr', 'en'])(
    'uses the stable World Cup hub and keeps archives in %s',
    async (locale) => {
      const worldCup = `/${locale}/competition/world/world-cup`;
      const edition = `${worldCup}/2026`;
      for (const alias of [
        'competitions/world-cup-2026',
        'competitions/world/world-cup-2026',
        'competition/fifa/world-cup-2026',
      ]) {
        const previous = `/${locale}/${alias}`;
        expect(await resolve(previous)).toMatchObject({ pathname: edition, status: 308 });
        if (alias.endsWith('/2026')) continue;
        expect(await resolve(`${previous}/2022/bracket`)).toMatchObject({
          pathname: `${worldCup}/2022/bracket`,
          status: 308,
        });
      }
      expect(await resolve(worldCup)).toBeNull();
      expect(await resolve(edition)).toBeNull();
      expect(await resolve(`${worldCup}/2022/bracket`)).toBeNull();
    },
  );

  it.each(['ar', 'fr', 'en'])('localizes named AFCON and WAFCON editions in %s', async (locale) => {
    for (const [old, target] of [
      ['afcon-2025', 'afcon/2025'],
      ['wafcon-2024', 'wafcon/2024'],
      ['wafcon-2026', 'wafcon/2026'],
    ]) {
      const url = `/${locale}/competition/africa/${target}`;
      expect(await resolve(`/${locale}/competitions/${old}`)).toMatchObject({
        pathname: url,
        status: 308,
      });
      expect(await resolve(`/${locale}/competition/caf/${old}`)).toMatchObject({
        pathname: url,
        status: 308,
      });
      expect(await resolve(url)).toBeNull();
      expect(await resolve(`${url}/bracket`)).toBeNull();
    }
    expect(await resolve(`/${locale}/competition/africa/afcon`)).toBeNull();
    expect(await resolve(`/${locale}/competition/africa/wafcon`)).toBeNull();
  });

  it('prefers the corresponding editorial edition slug over a redundant numeric suffix', async () => {
    expect(await resolve('/en/competition/caf/wafcon-2026/2024')).toEqual({
      kind: 'redirect',
      pathname: '/en/competition/africa/wafcon/2024',
      dropSeasonQuery: false,
      status: 308,
    });
    expect(await resolve('/en/competition/africa/wafcon/2024/bracket')).toBeNull();
  });

  it('serves only known league-phase knockout placeholders and validates years by edition', async () => {
    expect(await resolve(`${UCL}/2024/round/round-of-32`)).toEqual({
      kind: 'redirect',
      pathname: `${UCL}/2024/round/knockout-play-offs`,
      dropSeasonQuery: false,
      status: 308,
    });
    expect(await resolve(`${UCL}/bracket`, 'season=bad')).toEqual({ kind: 'missing' });
    expect(await resolve(`${UCL}/opengraph-image/example`)).toBeNull();
  });

  it('lets Next serve a generated Open Graph image, preserving the suffix on canonical redirects', async () => {
    const suffix = '/opengraph-image-i9zysm';
    const league = '/en/competition/england/premier-league';
    const lookup = vi.fn(loadSeasons);
    expect(
      await resolveCompetitionRequest(league + suffix, new URLSearchParams('asset-v'), lookup),
    ).toBeNull();
    expect(lookup).not.toHaveBeenCalled();
    expect(await resolve('/en/competition/angleterre/premier-league' + suffix)).toEqual({
      kind: 'redirect',
      pathname: league + suffix,
      dropSeasonQuery: false,
      status: 308,
    });
    expect(await resolve(league + '/opengraph-image-invalid-suffix')).toEqual({ kind: 'missing' });
  });

  it('distinguishes a failed database probe from a missing archive', async () => {
    const down = vi.fn(async () => {
      throw new Error('offline');
    });
    expect(await resolveCompetitionRequest(`${BOTOLA}/2024`, new URLSearchParams(), down)).toEqual({
      kind: 'unavailable',
    });
  });

  it('only indexes stored rounds, while keeping valid bracket stage placeholders reachable', async () => {
    const snapshot = await loadRounds(2);
    const { available, indexable } = competitionRoundSlugs(2, 2024, snapshot);
    expect(available.has('knockout-play-offs')).toBe(true);
    expect(indexable.has('knockout-play-offs')).toBe(false);
    expect(indexable.has('quarter-finals')).toBe(true);
    expect(available.has('invented-round')).toBe(false);
  });

  it('serves round and group links for a tournament that used the legacy cup renderer', async () => {
    const snapshot = await loadRounds(15);
    const { available, indexable } = competitionRoundSlugs(15, 2025, snapshot);
    expect(available.has('group-a')).toBe(true);
    expect(indexable.has('quarter-finals')).toBe(true);
    expect(available.has('invented-round')).toBe(false);
  });
});

describe('edition-aware language paths', () => {
  it('uses the Arabic canonical Botola slug for the same archive and round', () => {
    const entry = resolveCompetitionEntry('botola-pro')!;
    const { canonical, languages } = competitionAlternates(entry, 'ar', 2024, 2026, '/round/9');
    expect(new URL(canonical).pathname).toBe('/ar/competition/morocco/botola-pro/2024/round/9');
    expect(languages['x-default']).toBe(languages.ar);
    expect(rewriteCompetitionPath(`${BOTOLA}/2024/round/9`, 'ar')).toBe(
      new URL(canonical).pathname,
    );
  });

  it('canonicalizes the current duplicate to its hub cluster and preserves historical World Cup URLs', () => {
    expect(
      new URL(
        competitionAlternates(resolveCompetitionEntry('botola-pro')!, 'en', 2026, 2026).canonical,
      ).pathname,
    ).toBe(BOTOLA);
    const { languages } = competitionAlternates(
      resolveCompetitionEntry('world-cup-2026')!,
      'en',
      2022,
      2026,
      '/bracket',
    );
    expect(new URL(languages.fr).pathname).toBe('/fr/competition/world/world-cup/2022/bracket');
  });
});

describe('match round navigation', () => {
  it('keeps the published league round address for both a matchweek and a play-off final', () => {
    const week = { round: 'Regular Season - 9', roundNumber: 9 };
    const final = { round: 'Final', roundNumber: 37 };
    const snapshot = { type: 'League', rounds: [week, final], groupLabels: [] };
    expect(competitionFixtureRoundSlug(LEAGUE_IDS.BOTOLA_PRO_1, 2025, snapshot, week)).toBe('9');
    expect(competitionFixtureRoundSlug(LEAGUE_IDS.BOTOLA_PRO_1, 2025, snapshot, final)).toBe('37');
    expect(
      competitionFixtureRoundSlug(LEAGUE_IDS.BOTOLA_PRO_1, 2025, snapshot, {
        round: 'Relegation Round',
        roundNumber: null,
      }),
    ).toBeNull();
  });

  it.each([
    [2, 2026, 'League Stage - 4', 4, 'league-stage-4'],
    [2, 2026, 'Round of 32', 32, 'knockout-play-offs'],
    [1, 2026, '3rd Place Final', 36, 'third-place-match'],
    [1015, 2027, 'Final', 37, '3rd-qualifying-round'],
    [10, 2026, 'Friendlies 1', null, null],
  ])('uses the exact available stage for competition %i', (id, year, round, roundNumber, slug) => {
    const fixture = { round, roundNumber };
    const snapshot = { type: 'Cup', rounds: [fixture], groupLabels: [] };
    expect(competitionFixtureRoundSlug(id, year, snapshot, fixture)).toBe(slug);
  });
});
