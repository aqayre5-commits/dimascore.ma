import { describe, expect, it } from 'vitest';
import { botolaProCompetitionHreflang } from '@/lib/seo/botola-classement';
import {
  canonicalCompetitionPath,
  canonicalCompetitionRedirect,
  competitionAlternates,
} from '@/lib/seo/competition-canonical';
import { resolveCompetitionEntry } from '@/lib/competitions/resolve-competition';
import { ALL_ENTRIES, isDomesticLeague } from '@/lib/constants/competitions-mega-menu';
import {
  countryDirectoryCodeFromSlug,
  countryDirectoryPath,
} from '@/lib/seo/country-directory-url';
import { locales } from '@/lib/i18n/config';

describe('canonicalCompetitionRedirect', () => {
  it('maps an English URL that used the French country slug', () => {
    expect(canonicalCompetitionRedirect('/en/competition/maroc/botola-pro')).toBe(
      '/en/competitions/morocco/botola-pro',
    );
  });

  it('maps a French URL that used the English country slug, and keeps a season suffix', () => {
    expect(canonicalCompetitionRedirect('/fr/competition/morocco/botola-pro/2025')).toBe(
      '/fr/competitions/morocco/botola-pro/2025',
    );
  });

  it('redirects the earlier Arabic Botola URL to the localized hub', () => {
    const target = canonicalCompetitionRedirect('/ar/competition/المغرب/البطولة-الاحترافية');
    expect(target).toBe('/ar/competitions/morocco/botola-pro');
    const languages = botolaProCompetitionHreflang('https://dimascore.ma');
    for (const locale of locales) {
      const entry = resolveCompetitionEntry('botola-pro');
      expect(entry).toBeTruthy();
      expect(`https://dimascore.ma${canonicalCompetitionPath(entry!, locale)}`).toBe(
        languages[locale],
      );
    }
  });

  it('leaves the canonical URL alone and ignores unknown tournaments', () => {
    expect(canonicalCompetitionRedirect('/en/competitions/morocco/botola-pro')).toBeNull();
    expect(canonicalCompetitionRedirect('/en/competition/england/not-a-league')).toBeNull();
    expect(canonicalCompetitionRedirect('/en/equipe/raja-ca-31')).toBeNull();
  });

  it('maps a Premier League URL that used the wrong country slug', () => {
    expect(canonicalCompetitionRedirect('/fr/competition/england/premier-league')).toBe(
      '/fr/competitions/england/premier-league',
    );
  });

  it.each(ALL_ENTRIES.filter(isDomesticLeague))(
    'uses the named directory country and the same Latin league slug for $labelKey',
    (entry) => {
      const country = canonicalCompetitionPath(entry, 'en').split('/')[3];
      const code = countryDirectoryCodeFromSlug(country);
      expect(code).toBeDefined();
      expect(country).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
      for (const locale of locales) {
        const path = `/${locale}/competitions/${country}/${entry.slugs.en}`;
        expect(canonicalCompetitionPath(entry, locale)).toBe(path);
        expect(countryDirectoryPath(locale, code!)).toBe(`/${locale}/country/${country}`);
        expect(canonicalCompetitionRedirect(path)).toBeNull();
        const previousPath = `/${locale}/leagues/${country}/${entry.slugs.en}`;
        for (const suffix of ['', '/tracker', '/2025/fixtures', '/round/9']) {
          expect(canonicalCompetitionRedirect(previousPath + suffix)).toBe(path + suffix);
        }
        expect(canonicalCompetitionRedirect(`/${locale}/leagues/${entry.slugs.en}/fixtures`)).toBe(
          `${path}/fixtures`,
        );
        expect(
          canonicalCompetitionRedirect(`/${locale}/competition/${code}/${entry.slugs[locale]}`),
        ).toBe(path);
      }
    },
  );

  it.each([
    ['algeria', 'algeria-ligue-1'],
    ['tunisia', 'tunisia-ligue-1'],
  ])('uses country-scoped %s alternates for exactly the same edition and tab', (country, slug) => {
    const entry = resolveCompetitionEntry(slug)!;
    for (const locale of locales) {
      const path = `/${locale}/competitions/${country}/${slug}`;
      expect(canonicalCompetitionPath(entry, locale)).toBe(path);
      const { canonical, languages } = competitionAlternates(
        entry,
        locale,
        2025,
        2026,
        '/fixtures',
      );
      expect(new URL(canonical).pathname).toBe(`${path}/2025/fixtures`);
      for (const other of locales) {
        expect(new URL(languages[other]).pathname).toBe(
          `/${other}/competitions/${country}/${slug}/2025/fixtures`,
        );
      }
    }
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
      const hub = `/${locale}/competitions/${country}/${slug}`;
      expect(canonicalCompetitionPath(entry, locale)).toBe(hub);
      expect(new URL(languages[locale]).pathname).toBe(`${hub}/2025/round/quarter-finals`);
    }
    expect(canonical).toBe(languages.ar);
  });
});
