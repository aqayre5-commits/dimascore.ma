import { describe, expect, it, vi } from 'vitest';
import { resolveCompetitionRequest } from '@/lib/seo/competition-http';
import { competitionAlternates, rewriteCompetitionPath } from '@/lib/seo/competition-canonical';
import { competitionRoundSlugs } from '@/lib/seo/competition-rounds';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';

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
const loadRounds = async (id: number) => ({
  type: id === 200 ? 'League' : 'Cup',
  groupLabels: ['Group Stage - Group A', 'Group B'],
  rounds: [
    { round: 'Quarter-finals', roundNumber: null },
    { round: 'Regular Season - 9', roundNumber: 9 },
  ],
});
const resolve = (path: string, query = '') =>
  resolveCompetitionRequest(path, new URLSearchParams(query), loadSeasons, loadRounds);

const BOTOLA = '/en/competition/morocco/botola-pro';
const UCL = '/en/competition/uefa/champions-league';

describe('competition routing before streaming', () => {
  it.each([
    '/en/competition/dummy/botola-pro',
    '/en/competition/morocco/not-a-league',
    '/en/competition/morocco/botola-pro/unpublished-section',
    '/en/competition/morocco/botola-pro/2024/round',
    '/en/competition/morocco/botola-pro/2024/round/never-a-round',
    '/en/competition/morocco/botola-pro/2024/round/11',
    '/en/competition/morocco/botola-pro/bracket',
    '/en/competition/uefa/champions-league/2031',
    '/en/competition/uefa/champions-league/2023/round/knockout-play-offs',
  ])('rejects %s with an HTTP-level missing result', async (path) => {
    expect(await resolve(path)).toEqual({ kind: 'missing' });
  });

  it('sends the previous Botola hub to the localized URL and preserves historic seasons', async () => {
    const legacy = '/ar/competition/maroc/botola-pro';
    const localized = '/ar/بطولة/المغرب/البطولة-الاحترافية';
    expect(await resolve(legacy)).toEqual({
      kind: 'redirect',
      pathname: localized,
      dropSeasonQuery: false,
      status: 308,
    });
    expect(await resolve(encodeURI(localized))).toBeNull();
    expect(await resolve(`${legacy}/2024`)).toBeNull();
    expect(rewriteCompetitionPath(encodeURI(localized), 'en')).toBe(BOTOLA);
  });

  it('validates the archive and keeps the explicit current edition available across its rollover', async () => {
    expect(await resolve(`${BOTOLA}/2024/round/9`)).toBeNull();
    expect(await resolve(`${BOTOLA}/2026`)).toBeNull();
  });

  it('moves fixed Botola 2026 rounds permanently and keeps the seasonless route flexible', async () => {
    const target = '/ar/بطولة/المغرب/البطولة-الاحترافية/2026/الجولة/9';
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
    expect(await resolve('/fr/competition/maroc/botola-pro/2026/journee/9')).toBeNull();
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

  it('resolves all parts of a compound alias directly to the locale and edition destination', async () => {
    expect(
      await resolve('/ar/competition/المغرب/البطولة-الاحترافية/2024/round/matchday-09'),
    ).toEqual({
      kind: 'redirect',
      pathname: '/ar/competition/maroc/botola-pro/2024/round/9',
      dropSeasonQuery: false,
      status: 308,
    });
    expect(await resolve('/fr/competition/morocco/botola-pro/fixtures')).toEqual({
      kind: 'redirect',
      pathname: '/fr/competition/maroc/botola-pro',
      dropSeasonQuery: false,
      status: 301,
    });
    expect(await resolve('/en/competition/uefa/ucl/bracket', 'season=2024&utm=fixture')).toEqual({
      kind: 'redirect',
      pathname: `${UCL}/2024/bracket`,
      dropSeasonQuery: true,
      status: 308,
    });
    expect(await resolve(`${UCL}/2024/bracket`)).toBeNull();
  });

  it('prefers the corresponding editorial edition slug over a redundant numeric suffix', async () => {
    expect(await resolve('/en/competition/caf/wafcon-2026/2024')).toEqual({
      kind: 'redirect',
      pathname: '/en/competition/caf/wafcon-2024',
      dropSeasonQuery: false,
      status: 308,
    });
    expect(await resolve('/en/competition/caf/wafcon-2024/bracket')).toBeNull();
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
    expect(new URL(canonical).pathname).toBe('/ar/competition/maroc/botola-pro/2024/round/9');
    expect(languages['x-default']).toBe(languages.en);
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
    expect(new URL(languages.fr).pathname).toBe(
      '/fr/competition/fifa/coupe-du-monde-2026/2022/bracket',
    );
  });
});
