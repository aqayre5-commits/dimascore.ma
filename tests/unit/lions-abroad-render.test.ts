import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LionsAbroadFixtures } from '@/components/lions-abroad/LionsAbroadFixtures';
import { LionsAbroadSeasonTable } from '@/components/lions-abroad/LionsAbroadSeasonTable';
import ar from '@/lib/i18n/messages/ar.json';
import en from '@/lib/i18n/messages/en.json';

it('renders Morocco-day fixtures and their links in the first HTML', () => {
  const labels = {
    ...ar.lionsAbroadPage,
    live: ar.lionsAbroadPage.liveStrip,
  };
  const html = renderToStaticMarkup(
    createElement(LionsAbroadFixtures, {
      observedAt: Date.parse('2026-12-06T23:10:00Z'),
      locale: 'ar',
      labels,
      fixtures: [
        {
          id: 12345,
          kickoffAt: '2026-12-06T23:30:00Z',
          statusCode: 'NS',
          minute: null,
          homeTeamId: 1,
          awayTeamId: 2,
          homeScore: null,
          awayScore: null,
          homeTeamName: 'النادي الأول',
          awayTeamName: 'النادي الثاني',
          homeTeamSlug: 'first-club',
          awayTeamSlug: 'second-club',
          competitionId: 10,
          competitionName: 'الدوري',
          players: [
            {
              playerId: 42,
              playerName: 'اللاعب المغربي',
              playerSlug: 'name-42',
              photoUrl: null,
              clubName: 'النادي الأول',
              clubSlug: 'first-club-1900000000',
              minutes: null,
              goals: null,
              assists: null,
              rating: null,
            },
          ],
        },
      ],
    }),
  );

  expect(html).toContain(ar.lionsAbroadPage.today);
  expect(html).toMatch(/href="\/ar\/match\/[^"]+-12345"/);
  expect(html).toContain('href="/ar/team/first-club-1900000000"');
  expect(html).toContain('href="/ar/player/name-42"');
  expect(html).toContain('اللاعب المغربي');
  expect(html).not.toContain(ar.lionsAbroadPage.rating);
});

it('renders recorded zero values and unknown season statistics distinctly', () => {
  const html = renderToStaticMarkup(
    createElement(LionsAbroadSeasonTable, {
      locale: 'en',
      labels: { ...en.lionsAbroadPage, title: en.lionsAbroadPage.seasonTitle },
      evidence: [
        {
          playerId: 42,
          clubId: 200,
          clubAppearance: {
            id: 12345,
            kickoffAt: '2026-12-07T20:00:00Z',
            homeSlug: 'club',
            awaySlug: 'other',
          },
          moroccoAppearance: {
            id: 54321,
            kickoffAt: '2026-11-17T20:00:00Z',
            homeSlug: 'niger',
            awaySlug: 'morocco',
          },
        },
      ],
      rows: [
        {
          playerId: 42,
          playerName: 'Player',
          playerSlug: 'name-42',
          clubId: 201,
          clubName: 'Club',
          clubSlug: null,
          appearances: 2,
          minutes: 95,
          goals: 0,
          assists: null,
          rating: null,
        },
      ],
    }),
  );

  expect(html).toContain('href="/en/player/name-42"');
  expect(html).toContain('>0</td>');
  expect(html).toContain('/en/match/niger-vs-morocco-54321');
  expect(html).toContain('<time dateTime="2026-11-17T20:00:00Z">Nov 17</time>');
  expect(html).not.toContain('/en/match/club-vs-other-12345');
  expect(html.match(/>—<\/td>/g)).toHaveLength(2);
});
