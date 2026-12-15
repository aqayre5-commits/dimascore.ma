import { usesLocalizedFootballRoute } from '@/lib/seo/regional-league-routes';
import { describe, expect, it } from 'vitest';
import { botolaProCompetitionHreflang } from '@/lib/seo/botola-classement';
import {
  canonicalCompetitionPath,
  canonicalCompetitionRedirect,
  competitionPathWithoutTrailingSlash,
  competitionAlternates,
  rewriteCompetitionPath,
} from '@/lib/seo/competition-canonical';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import {
  ALL_ENTRIES,
  isDomesticCup,
  isDomesticLeague,
} from '@/lib/constants/competitions-mega-menu';
import {
  countryDirectoryCodeFromSlug,
  countryDirectoryPath,
} from '@/lib/seo/country-directory-url';
import { locales } from '@/lib/i18n/config';

const BOTOLA_AR = '/ar/كرة-القدم/المغرب/البطولة-الاحترافية';
const BOTOLA_FR = '/fr/football/maroc/botola-pro';

describe('canonicalCompetitionRedirect', () => {
  it('maps an English URL that used the French country slug', () => {
    expect(canonicalCompetitionRedirect('/en/competition/maroc/botola-pro')).toBe(
      '/en/football/morocco/botola-pro',
    );
  });

  it('maps a French URL that used the English country slug, and keeps a season suffix', () => {
    expect(canonicalCompetitionRedirect('/fr/competitions/morocco/botola-pro/2025')).toBe(
      `${BOTOLA_FR}/2025`,
    );
  });

  it('redirects the earlier Arabic Botola URL to the localized hub', () => {
    const target = canonicalCompetitionRedirect('/ar/competition/المغرب/البطولة-الاحترافية');
    expect(target).toBe(BOTOLA_AR);
    const languages = botolaProCompetitionHreflang('https://dimascore.ma');
    for (const locale of locales) {
      const entry = resolveCompetitionEntry('botola-pro');
      expect(entry).toBeTruthy();
      expect(new URL(canonicalCompetitionPath(entry!, locale), 'https://dimascore.ma').href).toBe(
        languages[locale],
      );
    }
  });

  it('uses localized Botola section slugs in every language and keeps round years', () => {
    const entry = resolveCompetitionEntry('botola-pro')!;
    const expected = {
      ar: `${BOTOLA_AR}/2026/الجولة/9`,
      fr: `${BOTOLA_FR}/2026/journee/9`,
      en: '/en/football/morocco/botola-pro/2026/round/9',
    };
    const { languages } = competitionAlternates(entry, 'en', 2026, 2026, '/round/9');
    for (const locale of locales) {
      expect(new URL(languages[locale]).pathname).toBe(encodeURI(expected[locale]));
      expect(canonicalCompetitionRedirect(encodeURI(expected[locale]))).toBeNull();
    }
    expect(languages['x-default']).toBe(languages.ar);
    expect(rewriteCompetitionPath(`${BOTOLA_FR}/2025/matchs`, 'ar')).toBe(
      `${BOTOLA_AR}/2025/المباريات`,
    );
    expect(canonicalCompetitionRedirect('/fr/football/morocco/botola-pro/tracker')).toBe(
      `${BOTOLA_FR}/evolution-du-classement`,
    );
  });

  it('leaves the canonical URL alone and ignores unknown tournaments', () => {
    expect(canonicalCompetitionRedirect('/en/football/morocco/botola-pro')).toBeNull();
    expect(canonicalCompetitionRedirect('/en/competition/england/not-a-league')).toBeNull();
    expect(canonicalCompetitionRedirect('/en/equipe/raja-ca-31')).toBeNull();
  });

  it('maps a Premier League URL that used the wrong country slug', () => {
    expect(canonicalCompetitionRedirect('/fr/competition/angleterre/premier-league')).toBe(
      '/fr/competition/england/premier-league',
    );
  });

  it.each(
    ALL_ENTRIES.filter(
      (entry) =>
        isDomesticLeague(entry) &&
        entry.labelKey !== 'botolaPro' &&
        !usesLocalizedFootballRoute(entry.competitionId),
    ),
  )('uses the named directory country and the same Latin league slug for $labelKey', (entry) => {
    const country = canonicalCompetitionPath(entry, 'en').split('/')[3];
    const code = countryDirectoryCodeFromSlug(country);
    expect(code).toBeDefined();
    expect(country).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
    for (const locale of locales) {
      const path = `/${locale}/competition/${country}/${entry.slugs.en}`;
      expect(canonicalCompetitionPath(entry, locale)).toBe(path);
      expect(countryDirectoryPath(locale, code!)).toBe(`/${locale}/country/${country}`);
      expect(canonicalCompetitionRedirect(path)).toBeNull();
      for (const namespace of ['leagues', 'competitions']) {
        const previousPath = `/${locale}/${namespace}/${country}/${entry.slugs.en}`;
        for (const suffix of ['', '/tracker', '/2025/fixtures', '/round/9']) {
          expect(canonicalCompetitionRedirect(previousPath + suffix)).toBe(path + suffix);
        }
      }
      expect(canonicalCompetitionRedirect(`/${locale}/leagues/${entry.slugs.en}/fixtures`)).toBe(
        `${path}/fixtures`,
      );
      expect(
        canonicalCompetitionRedirect(`/${locale}/competition/${code}/${entry.slugs[locale]}`),
      ).toBe(path);
    }
  });

  it.each([
    [
      'botola-2',
      '/ar/كرة-القدم/المغرب/بطولة-القسم-الثاني',
      '/fr/football/maroc/botola-2',
      '/en/football/morocco/botola-2',
    ],
    [
      'algeria-ligue-1',
      '/ar/كرة-القدم/الجزائر/الدوري-الجزائري',
      '/fr/football/algerie/ligue-1-algerie',
      '/en/football/algeria/algeria-ligue-1',
    ],
    [
      'tunisia-ligue-1',
      '/ar/كرة-القدم/تونس/الدوري-التونسي',
      '/fr/football/tunisie/ligue-1-tunisie',
      '/en/football/tunisia/tunisia-ligue-1',
    ],
  ])('uses localized %s alternates for the same edition and tab', (slug, ar, fr, en) => {
    const entry = resolveCompetitionEntry(slug)!;
    const hubs = { ar, fr, en };
    const sections = { ar: 'المباريات', fr: 'matchs', en: 'fixtures' };
    for (const locale of locales) {
      expect(canonicalCompetitionPath(entry, locale)).toBe(hubs[locale]);
      const { canonical, languages } = competitionAlternates(
        entry,
        locale,
        2025,
        2026,
        '/fixtures',
      );
      expect(decodeURI(new URL(canonical).pathname)).toBe(
        `${hubs[locale]}/2025/${sections[locale]}`,
      );
      for (const other of locales) {
        const path = `${hubs[other]}/2025/${sections[other]}`;
        expect(decodeURI(new URL(languages[other]).pathname)).toBe(path);
        expect(canonicalCompetitionRedirect(path)).toBeNull();
      }
      expect(languages['x-default']).toBe(languages.ar);
    }
  });

  it.each(ALL_ENTRIES.filter((entry) => !isDomesticLeague(entry) && !isDomesticCup(entry)))(
    'keeps the same geographic path across locales for $labelKey and redirects old public routes',
    (entry) => {
      const paths = locales.map((locale) => canonicalCompetitionPath(entry, locale));
      expect(new Set(paths.map((path) => path.slice(3))).size).toBe(1);
      for (const [index, locale] of locales.entries()) {
        const path = paths[index];
        expect(path).toMatch(
          /^\/[a-z]{2}\/competition\/[a-z-]+\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/\d{4})?$/,
        );
        expect(canonicalCompetitionRedirect(path)).toBeNull();
        for (const previous of [
          `/${locale}/competitions/${entry.slugs.en}`,
          `/${locale}/competition/${entry.countryKey}/${entry.slugs[locale]}`,
        ]) {
          expect(canonicalCompetitionRedirect(previous)).toBe(path);
        }
      }
    },
  );

  it.each([
    ['uefa-champions-league', 'europe/uefa-champions-league'],
    ['caf-champions-league', 'africa/caf-champions-league'],
    ['world-cup-2026', 'world/world-cup/2026'],
    ['afcon-2025', 'africa/afcon/2025'],
    ['wafcon-2024', 'africa/wafcon/2024'],
    ['wafcon-2026', 'africa/wafcon/2026'],
    ['wc-qualifiers-africa', 'africa/wc-qualifiers-africa'],
    ['wc-qualifiers-europe', 'europe/wc-qualifiers-europe'],
    ['wc-qualifiers-concacaf', 'north-america/wc-qualifiers-concacaf'],
    ['wc-qualifiers-south-america', 'south-america/wc-qualifiers-south-america'],
    ['wc-qualifiers-asia', 'asia/wc-qualifiers-asia'],
    ['wc-qualifiers-oceania', 'oceania/wc-qualifiers-oceania'],
    ['wc-qualifiers-intercontinental', 'world/wc-qualifiers-intercontinental'],
    ['copa-america', 'south-america/copa-america'],
    ['olympics-women', 'world/olympics-women'],
  ])('uses the competition geography for %s', (slug, final) => {
    const entry = resolveCompetitionEntry(slug)!;
    expect(canonicalCompetitionPath(entry, 'en')).toBe(`/en/competition/${final}`);
  });

  it.each([
    ['england', 'fa-cup'],
    ['spain', 'copa-del-rey'],
    ['morocco', 'coupe-du-trone'],
  ])('uses the named country for %s cup archive and round alternates', (country, slug) => {
    const entry = resolveCompetitionEntry(slug)!;
    const { canonical, languages } = competitionAlternates(
      entry,
      'ar',
      2025,
      2026,
      '/round/quarter-finals',
    );
    for (const locale of locales) {
      const hub = `/${locale}/competition/${country}/${slug}`;
      expect(canonicalCompetitionPath(entry, locale)).toBe(hub);
      expect(new URL(languages[locale]).pathname).toBe(`${hub}/2025/round/quarter-finals`);
    }
    expect(canonical).toBe(languages.ar);
  });
});

describe('international edition language paths', () => {
  it('retains only the requested archive year on both public and renderer URLs', () => {
    for (const previous of [
      '/en/competition/world/world-cup/2022/bracket',
      '/en/competition/fifa/world-cup-2026/2022/bracket',
    ]) {
      expect(rewriteCompetitionPath(previous, 'fr')).toBe(
        '/fr/competition/world/world-cup/2022/bracket',
      );
    }
  });

  it('uses the named edition’s official year when switching languages', () => {
    expect(rewriteCompetitionPath('/ar/competition/caf/wafcon-2026/2025', 'en')).toBe(
      '/en/competition/africa/wafcon/2026',
    );
    expect(rewriteCompetitionPath('/ar/competition/africa/wafcon/2024', 'en')).toBe(
      '/en/competition/africa/wafcon/2024',
    );
    expect(canonicalCompetitionRedirect('/en/competition/africa/wafcon')).toBeNull();
  });
});

describe('competitionPathWithoutTrailingSlash', () => {
  it.each([
    '/ar/competitions/africa/caf-champions-league',
    '/fr/competitions/champions-league/2025/round/1st-qualifying-round',
    '/en/competition/uefa/champions-league',
    '/en/leagues/england/premier-league',
    '/fr/matchs-botola-pro',
    '/en/botola-pro-2026-27-calendar',
    encodeURI(`${BOTOLA_AR}/تطور-ترتيب-البطولة`),
    encodeURI('/ar/بطولة/المغرب/البطولة-الاحترافية'),
  ])('normalizes a trailing slash on %s', (pathname) => {
    expect(competitionPathWithoutTrailingSlash(`${pathname}/`)).toBe(pathname);
    expect(competitionPathWithoutTrailingSlash(pathname)).toBeNull();
  });

  it.each(['/en/', '/ar/country/morocco/', '/en/competitions/invalid-slug/'])(
    'lets Next handle the trailing slash on %s',
    (pathname) => {
      expect(competitionPathWithoutTrailingSlash(pathname)).toBeNull();
    },
  );
});
