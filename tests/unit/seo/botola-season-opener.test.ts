import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FixtureRow } from '@/components/shared/FixtureRow';
import {
  botolaCalendarPath,
  resolveBotolaCalendarPath,
  rewriteBotolaSeasonOpenerPath,
} from '@/lib/seo/botola-calendar-urls';
import { botolaRoundPath, parseBotolaRoundPath } from '@/lib/seo/botola-round-urls';
import { localeSwitchPath } from '@/lib/i18n/locale-switch-path';
import { describe, expect, it } from 'vitest';
import ar from '@/lib/i18n/messages/ar.json';
import en from '@/lib/i18n/messages/en.json';
import fr from '@/lib/i18n/messages/fr.json';
import {
  BOTOLA_COMPETITION_HUB,
  BOTOLA_SEASON_OPENER_HIGHLIGHTS,
  BOTOLA_SEASON_OPENER_START_ISO,
  BOTOLA_SEASON_OPENER_YEAR,
  botolaCompetitionFixturesHref,
  botolaCompetitionStandingsHref,
  botolaSeasonOpenerHreflang,
  botolaSeasonOpenerPath,
} from '@/lib/seo/botola-season-opener';

const CLOCK_RE = /\b\d{1,2}:\d{2}\b|\b\d{1,2}h\d{2}\b/i;
const ODDS_UI_RE = /\b(odds|cotes?)\b.*\b(bookmaker|pari|betting)\b/i;

describe('botola season opener routes', () => {
  it('uses the canonical FR/EN/AR slugs from IMP-006', () => {
    expect(botolaSeasonOpenerPath('fr')).toBe('/fr/football/maroc/botola-pro/2026/calendrier');
    expect(botolaSeasonOpenerPath('en')).toBe('/en/football/morocco/botola-pro/2026/calendar');
    expect(botolaSeasonOpenerPath('ar')).toBe(
      '/ar/كرة-القدم/المغرب/البطولة-الاحترافية/2026/البرنامج',
    );
  });

  it.each([2024, 2025])('resolves and switches the %s archive Calendar in every language', (year) => {
    const canonical = {
      ar: `/ar/كرة-القدم/المغرب/البطولة-الاحترافية/${year}/البرنامج`,
      fr: `/fr/football/maroc/botola-pro/${year}/calendrier`,
      en: `/en/football/morocco/botola-pro/${year}/calendar`,
    };
    const languages = botolaSeasonOpenerHreflang('https://dimascore.ma', year);
    for (const locale of ['ar', 'fr', 'en'] as const) {
      const renderer = `/${locale}/botola-archive-calendar/${year}`;
      expect(botolaCalendarPath(locale, year)).toBe(canonical[locale]);
      expect(resolveBotolaCalendarPath(encodeURI(canonical[locale]))).toEqual({
        locale,
        canonical: canonical[locale],
        renderer,
        year,
      });
      expect(languages[locale]).toBe(encodeURI(`https://dimascore.ma${canonical[locale]}`));
      expect(rewriteBotolaSeasonOpenerPath(canonical[locale], 'ar')).toBe(canonical.ar);
      expect(localeSwitchPath({ pathname: renderer, search: '', hash: '' }, 'fr')).toBe(canonical.fr);
      expect(resolveBotolaCalendarPath(renderer)).toBeNull();
    }
    expect(languages['x-default']).toBe(languages.ar);
  });

  it('leaves other competitions and unsupported archive editions alone', () => {
    expect(resolveBotolaCalendarPath('/en/football/england/premier-league/2025/calendar')).toBeNull();
    expect(resolveBotolaCalendarPath('/en/football/morocco/botola-pro/2023/calendar')).toBeNull();
  });

  it('maps hreflang with x-default to Arabic', () => {
    const languages = botolaSeasonOpenerHreflang('https://dimascore.ma');
    expect(languages.fr).toBe(
      encodeURI('https://dimascore.ma/fr/football/maroc/botola-pro/2026/calendrier'),
    );
    expect(languages.en).toBe('https://dimascore.ma/en/football/morocco/botola-pro/2026/calendar');
    expect(languages.ar).toBe(
      encodeURI('https://dimascore.ma/ar/كرة-القدم/المغرب/البطولة-الاحترافية/2026/البرنامج'),
    );
    expect(languages['x-default']).toBe(languages.ar);
  });

  it('redirects each legacy calendar slug directly to the same-language final URL', () => {
    for (const locale of ['ar', 'fr', 'en'] as const) {
      expect(
        resolveBotolaCalendarPath(`/${locale}/leagues/botola-pro/2026/calendar`)?.canonical,
      ).toBe(botolaSeasonOpenerPath(locale));
      expect(
        resolveBotolaCalendarPath(`/${locale}/leagues/morocco/botola-pro/2026/calendar`)?.canonical,
      ).toBe(botolaSeasonOpenerPath(locale));
      for (const slug of [
        'botola-pro-2026-27-calendar',
        'calendrier-botola-pro-2026-2027',
        'reprise-botola-pro-2026-2027',
      ]) {
        const path = `/${locale}/${slug}`;
        const target = resolveBotolaCalendarPath(path);
        expect(target?.canonical).toBe(botolaSeasonOpenerPath(locale));
        expect(target?.renderer).not.toBe(path);
      }
    }
    expect(
      resolveBotolaCalendarPath('/ar/بطولة/المغرب/البطولة-الاحترافية/2026/البرنامج')?.canonical,
    ).toBe('/ar/كرة-القدم/المغرب/البطولة-الاحترافية/2026/البرنامج');
  });

  it('rewrites language-switcher paths to the locale canonical', () => {
    expect(rewriteBotolaSeasonOpenerPath('/fr/calendrier-botola-pro-2026-2027', 'en')).toBe(
      '/en/football/morocco/botola-pro/2026/calendar',
    );
    expect(
      rewriteBotolaSeasonOpenerPath('/en/football/morocco/botola-pro/2026/calendar', 'ar'),
    ).toBe('/ar/كرة-القدم/المغرب/البطولة-الاحترافية/2026/البرنامج');
    expect(rewriteBotolaSeasonOpenerPath('/fr/reprise-botola-pro-2026-2027', 'fr')).toBe(
      '/fr/football/maroc/botola-pro/2026/calendrier',
    );
    expect(rewriteBotolaSeasonOpenerPath('/fr/lions-abroad', 'en')).toBeNull();
  });
});

describe('Botola season round routes', () => {
  it.each([
    [
      'ar',
      '/ar/بطولة/المغرب/البطولة-الاحترافية/2026/الجولة/10',
      '/ar/كرة-القدم/المغرب/البطولة-الاحترافية/2026/الجولة/10',
    ],
    [
      'fr',
      '/fr/competition/maroc/botola-pro/2026/journee/10',
      '/fr/football/maroc/botola-pro/2026/journee/10',
    ],
    [
      'en',
      '/en/competition/morocco/botola-pro/2026/round/10',
      '/en/football/morocco/botola-pro/2026/round/10',
    ],
  ] as const)(
    'resolves current and historical round URLs in %s',
    (locale, localizedPath, canonical) => {
      expect(botolaRoundPath(locale, 10)).toBe(canonical);
      for (const path of [
        canonical,
        localizedPath,
        `/${locale}/leagues/morocco/botola-pro/2026/round/10`,
        `/${locale}/leagues/botola-pro/2026/round/10`,
      ]) {
        expect(parseBotolaRoundPath(path)).toEqual({ locale, round: '10' });
      }
    },
  );
});

describe('botola season opener hubs', () => {
  it('CTAs point at the brief competition hubs + Matchs/Classement hashes', () => {
    expect(BOTOLA_COMPETITION_HUB.fr).toBe('/fr/football/maroc/botola-pro');
    expect(BOTOLA_COMPETITION_HUB.en).toBe('/en/football/morocco/botola-pro');
    expect(BOTOLA_COMPETITION_HUB.ar).toBe('/ar/كرة-القدم/المغرب/البطولة-الاحترافية');
    expect(botolaCompetitionFixturesHref('fr')).toBe('/fr/football/maroc/botola-pro#matchs');
    expect(botolaCompetitionStandingsHref('en')).toBe('/en/football/morocco/botola-pro#standings');
    expect(botolaCompetitionFixturesHref('ar')).toBe(
      '/ar/كرة-القدم/المغرب/البطولة-الاحترافية#المباريات',
    );
  });
});

describe('botola season opener copy (LANG-018)', () => {
  const packs = {
    fr: fr.botolaSeasonOpener,
    en: en.botolaSeasonOpener,
    ar: ar.botolaSeasonOpener,
  };

  it('shares the same keys across FR/EN/AR', () => {
    const frKeys = Object.keys(packs.fr).sort();
    expect(Object.keys(packs.en).sort()).toEqual(frKeys);
    expect(Object.keys(packs.ar).sort()).toEqual(frKeys);
  });

  it('uses the localized calendar meta titles and H1s', () => {
    expect(packs.fr.metaTitle).toBe('Calendrier Botola Pro 2026/27 | Matchs et résultats');
    expect(packs.en.metaTitle).toBe('Botola Pro 2026/27 Calendar | Fixtures and Results');
    expect(packs.ar.metaTitle).toBe('برنامج البطولة الاحترافية 2026/2027 | المباريات والنتائج');
    expect(packs.fr.h1).toBe('Calendrier de la Botola Pro 2026/2027');
    expect(packs.en.h1).toBe('Botola Pro 2026/27 season calendar');
    expect(packs.ar.h1).toBe('برنامج البطولة الاحترافية إنوي 2026/2027 – القسم الأول');
  });

  it('keeps the verified season start without inventing kickoffs', () => {
    expect(BOTOLA_SEASON_OPENER_YEAR).toBe(2026);
    expect(BOTOLA_SEASON_OPENER_START_ISO).toBe('2026-09-24');
    expect(packs.fr.lead).toMatch(/LNFP/);
    expect(packs.fr.lead).toMatch(/24 septembre 2026/);
    expect(packs.en.startDateBody).toMatch(/24 September 2026/);
    expect(packs.ar.lead).toContain('اختر جولة');
    expect(packs.ar.lead).not.toContain('24 شتنبر 2026');
    expect(packs.ar.startDateBody).toBe('انطلق الموسم يوم الخميس 24 شتنبر 2026.');
    for (const pack of Object.values(packs)) {
      const blob = Object.entries(pack)
        .filter(([key]) => key !== 'widgetNote')
        .map(([, value]) => value)
        .join('\n');
      expect(blob).not.toMatch(CLOCK_RE);
      expect(blob.toLowerCase()).not.toContain('africa/casablanca');
    }
    expect(packs.fr.widgetNote).toContain('00:00');
  });

  it('keeps highlights round-level and kickoff-to-confirm', () => {
    expect(BOTOLA_SEASON_OPENER_HIGHLIGHTS.map((h) => h.id)).toEqual([
      'j1-far-raja',
      'j5-mas-berkane',
      'j8-wydad-far',
      'derby-casa',
    ]);
    expect(packs.fr.hl1pairing).toMatch(/FAR/);
    expect(packs.fr.hl4pairing).toMatch(/Casablanca/);
    expect(packs.fr.kickoffTbc).toMatch(/confirmer/i);
    expect(packs.en.kickoffTbc).toMatch(/confirm/i);
  });

  it('does not ship odds UI copy', () => {
    for (const pack of Object.values(packs)) {
      expect(Object.values(pack).join('\n')).not.toMatch(ODDS_UI_RE);
    }
  });
});

describe('Arabic calendar kickoff labels', () => {
  function renderFixture(statusCode: string, kickoffAt: string) {
    const row = createElement(FixtureRow, {
      fixtureId: 1,
      kickoffAt: new Date(kickoffAt),
      statusCode,
      homeTeam: null,
      awayTeam: null,
      homeScore: null,
      awayScore: null,
      locale: 'ar',
      unconfirmedKickoffLabel: ar.botolaSeasonOpener.kickoffTbc,
    });
    const children = createElement(QueryClientProvider, { client: new QueryClient() }, row);

    const intlProps = {
      locale: 'ar',
      messages: ar,
      timeZone: 'Africa/Casablanca',
    } as unknown as ComponentProps<typeof NextIntlClientProvider>;

    return renderToStaticMarkup(createElement(NextIntlClientProvider, intlProps, children));
  }

  it.each(['2000-06-01T00:00:00Z', '2100-06-01T16:00:00Z'])(
    'uses the feed status for an unconfirmed kickoff at %s',
    (kickoffAt) => {
      const html = renderFixture('TBD', kickoffAt);
      expect(html).toContain('التوقيت غير مؤكد');
      expect(html).not.toContain('<time');
      expect(html).not.toContain(ar.matchDetail.fullTime);
    },
  );

  it('keeps the clock for an ordinary scheduled fixture', () => {
    const html = renderFixture('NS', '2100-06-01T00:00:00Z');
    expect(html).toContain('<time');
    expect(html).not.toContain('التوقيت غير مؤكد');
  });

  it('keeps the postponed label when the provider postpones a fixture', () => {
    const html = renderFixture('PST', '2100-06-01T00:00:00Z');
    expect(html).toContain(ar.matchDetail.postponed);
    expect(html).not.toContain('التوقيت غير مؤكد');
  });
});
