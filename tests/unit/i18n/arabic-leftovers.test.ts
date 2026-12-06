import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import ar from '@/lib/i18n/messages/ar.json';
import {
  localizeInjuryType,
  localizeMatchStatus,
  localizeRound,
  penaltySuffix,
  resultLetter,
} from '@/lib/i18n/feed-labels';
import { teamLabel } from '@/lib/i18n/localized-names';
import { CompetitionMatchRow } from '@/components/league/template/CompetitionBits';
import { CupOverviewTab } from '@/components/tournament/CupOverviewTab';
import { CupFixturesTab } from '@/components/tournament/CupFixturesTab';
import type { FixtureWithTeams } from '@/lib/db/queries';
import type { StandingRow } from '@/lib/db/queries';
import type { TopPlayerRow } from '@/lib/db/queries/league';

vi.mock('@/hooks/useLiveFixtures', () => ({
  useLiveFixtures: () => new Map(),
  useLiveFeedReady: () => false,
}));

const LATIN = /[A-Za-z]{2,}/;

function withIntl(child: ReturnType<typeof createElement>) {
  const props = {
    locale: 'ar',
    messages: ar,
    timeZone: 'Africa/Casablanca',
  } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return createElement(NextIntlClientProvider, props, child);
}

describe('round labels the #53 pack did not list (Champions League, qualifiers, play-offs)', () => {
  it.each([
    ['League Stage - 1', 'مرحلة الدوري - الجولة 1', 'Phase de ligue - journée 1'],
    ['1st Qualifying Round', 'الدور التأهيلي الأول', '1er tour de qualification'],
    ['4th Qualifying Round', 'الدور التأهيلي الرابع', '4e tour de qualification'],
    ['2nd Round', 'الدور الثاني', '2e tour'],
    ['Play-offs', 'الملحق', 'Barrages'],
    ['Knockout Round Play-offs', 'ملحق الأدوار الإقصائية', 'Barrages à élimination directe'],
    ['Play-offs - Semi-finals', 'الملحق - نصف النهائي', 'Barrages - Demi-finales'],
    ['Round 5', 'الجولة 5', 'Tour 5'],
    ['Round of 64', 'دور الـ64', '32es de finale'],
    ['Group Stage', 'دور المجموعات', 'Phase de groupes'],
  ])('%s', (en, ar, fr) => {
    expect(localizeRound(en, 'ar')).toBe(ar);
    expect(localizeRound(en, 'en')).toBe(en);
    expect(localizeRound(en, 'fr')).toBe(fr);
  });

  it('leaves a genuinely unknown label untouched rather than half-translating it', () => {
    expect(localizeRound('Apertura - Something New', 'ar')).toBe('Apertura - Something New');
  });
});

describe('suffixes and badges', () => {
  it('penalty shoot-out suffix is localised', () => {
    expect(penaltySuffix(2, 3, 'ar')).toBe('(ركلات الترجيح 2-3)');
    expect(penaltySuffix(2, 3, 'en')).toBe('(2-3 pen)');
    expect(penaltySuffix(2, 3, 'fr')).toBe('(2-3 t.a.b.)');
  });
  it('result letters and status badges', () => {
    expect(resultLetter('W', 'ar')).toBe('ف');
    expect(resultLetter('W', 'en')).toBe('W');
    expect(localizeMatchStatus('LIVE', 'ar')).toBe('مباشر');
    expect(localizeMatchStatus('AET', 'ar')).not.toMatch(LATIN);
    expect(localizeInjuryType('Missing Fixture', 'ar')).toBe('غائب');
    expect(localizeInjuryType('Missing Fixture', 'en')).toBe('Missing Fixture');
  });
});

describe('teamLabel (query rows and stats-feed team names)', () => {
  it('prefers the curated Arabic name over the English feed string', () => {
    expect(teamLabel({ id: 42, name: { en: 'Arsenal' } }, 'ar', 'Arsenal')).toBe('أرسنال');
    expect(teamLabel({ id: 42, name: { en: 'Arsenal' } }, 'en', 'x')).toBe('Arsenal');
    expect(teamLabel({ id: 42, name: { en: 'Arsenal', fr: 'Arsenal FC' } }, 'fr')).toBe(
      'Arsenal FC',
    );
    expect(teamLabel(null, 'ar', 'Arsenal')).toBe('Arsenal');
  });
  it('ignores a Latin copy stored in name.ar', () => {
    expect(teamLabel({ id: 999901, name: { en: 'Foo FC', ar: 'Foo FC' } }, 'ar')).toBe('Foo FC');
    expect(teamLabel({ id: 999901, name: { en: 'Foo FC', ar: 'فو' } }, 'ar')).toBe('فو');
  });
});

describe('rendered on /ar', () => {
  it('national-team fixtures show localised shootout scores and flags', () => {
    const fixture: FixtureWithTeams = {
      id: 1,
      kickoffAt: new Date('2022-12-06T15:00:00Z'),
      round: 'Round of 16',
      roundNumber: null,
      statusCode: 'PEN',
      homeTeamId: 31,
      awayTeamId: 9,
      homeScore: 0,
      awayScore: 0,
      homeScoreHt: 0,
      awayScoreHt: 0,
      homeScorePen: 3,
      awayScorePen: 0,
      homeTeam: {
        id: 31,
        name: { en: 'Morocco', ar: 'المغرب' },
        shortName: {},
        countryCode: 'MA',
        slug: 'morocco',
        isNational: true,
        code: 'MAR',
        logoUrl: null,
      },
      awayTeam: {
        id: 9,
        name: { en: 'Spain', ar: 'إسبانيا' },
        shortName: {},
        countryCode: 'ES',
        slug: 'spain',
        isNational: true,
        code: 'ESP',
        logoUrl: null,
      },
      venue: null,
      venueId: null,
    };
    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        withIntl(createElement(CompetitionMatchRow, { locale: 'ar', fixture })),
      ),
    );
    expect(html).toContain('>ركلات</div>');
    expect(html).toMatch(/>المغرب<.*>\(3\)<.*>إسبانيا<.*>\(0\)</);
    expect(html).toContain('href="/ar/match/morocco-vs-spain-1"');
    expect(html).toContain('src="/flags/ma.svg"');
    expect(html).toContain('src="/flags/es.svg"');
    expect(html).toContain('aria-label="المغرب ضد إسبانيا"');
  });

  it('cup overview: Arabic team names, column heads and top-scorer team', () => {
    const team = {
      id: 42,
      slug: 'arsenal',
      name: { en: 'Arsenal' },
      shortName: { en: 'Arsenal' },
      code: 'ARS',
      countryCode: 'GB',
      logoUrl: null,
      isNational: false,
    };
    const standings = [
      {
        groupLabel: 'League Stage',
        teamId: 42,
        rank: 1,
        points: 15,
        played: 5,
        won: 5,
        drawn: 0,
        lost: 0,
        goalsFor: 14,
        goalsAgainst: 1,
        goalDiff: 13,
        form: 'WWWWW',
        description: null,
        team,
      },
    ] as unknown as StandingRow[];
    const scorers: TopPlayerRow[] = [
      {
        playerId: 1,
        playerSlug: 'p-1',
        playerName: 'B. Saka',
        playerPhoto: null,
        teamName: teamLabel({ id: 42, name: { en: 'Arsenal' } }, 'ar', 'Arsenal'),
        teamLogo: null,
        goals: 5,
        assists: 2,
      },
    ];
    const html = renderToStaticMarkup(
      withIntl(
        createElement(CupOverviewTab, {
          fixtures: [],
          standings,
          topScorers: scorers,
          topAssists: [],
          coverage: null,
          locale: 'ar',
        }),
      ),
    );
    expect(html).toContain('أرسنال');
    expect(html).not.toContain('>Arsenal<');
    expect(html).not.toMatch(/>(P|W|D|L)<\/th>/);
  });

  it('cup fixtures: round dropdown uses the Arabic round labels', () => {
    const t = (id: number, en: string) => ({
      id,
      slug: `t${id}`,
      name: { en },
      shortName: { en },
      code: en.slice(0, 3).toUpperCase(),
      countryCode: 'GB',
      logoUrl: null,
      isNational: false,
    });
    const fx = (id: number, round: string, roundNumber: number, statusCode = 'FT') =>
      ({
        id,
        kickoffAt: new Date(Date.UTC(2026, 8, roundNumber, 19)),
        statusCode,
        minute: null,
        round,
        roundNumber,
        groupLabel: null,
        homeTeamId: 42,
        awayTeamId: 50,
        homeScore: 1,
        awayScore: 1,
        homeScorePen: null,
        awayScorePen: null,
        homeTeam: t(42, 'Arsenal'),
        awayTeam: t(50, 'Manchester City'),
        competition: {
          id: 2,
          name: { en: 'UEFA Champions League' },
          slug: 'ucl',
          countryCode: null,
          logoUrl: null,
        },
      }) as unknown as FixtureWithTeams;
    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        withIntl(
          createElement(CupFixturesTab, {
            fixtures: [
              fx(1, '1st Qualifying Round', 1),
              fx(2, 'League Stage - 1', 2),
              fx(3, 'Play-offs', 3),
            ],
            locale: 'ar',
          }),
        ),
      ),
    );
    expect(html).toContain('الدور التأهيلي الأول');
    expect(html).toContain('مرحلة الدوري - الجولة 1');
    expect(html).toContain('الملحق');
    expect(html).not.toContain('League Stage');
    expect(html).not.toContain('Qualifying Round');
    expect(html).toContain('أرسنال');
  });
});
