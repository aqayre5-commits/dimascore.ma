import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CountryDirectoryMatchCard } from '@/components/directory/CountryMatchCard';
import type { CountryDirectoryFixture } from '@/lib/directory/country';
import { countryFixturePhase, updatedCountryFixture } from '@/lib/directory/country-live';
import type { LiveFixturePatch } from '@/lib/realtime/live-types';

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));

const now = Date.parse('2026-11-25T12:00:00Z');
const team = (id: number, slug: string, label: string, countryCode: string) => ({
  id,
  slug,
  name: { en: label },
  shortName: { en: label },
  countryCode,
  code: countryCode,
  isNational: true,
  logoUrl: null,
});
const fixture: CountryDirectoryFixture = {
  id: 901,
  homeTeamId: 31,
  awayTeamId: 10,
  homeTeam: team(31, 'morocco-31', 'Morocco', 'MA'),
  awayTeam: team(10, 'england-10', 'England', 'GB'),
  seasonYear: 2026,
  round: 'Final',
  roundNumber: null,
  kickoffAt: new Date(now - 60_000),
  statusCode: '2H',
  minute: 90,
  extraMinute: 5,
  liveRevision: 8,
  scoreRevision: 7,
  eventsRevision: 8,
  awaitingUpdate: true,
  venueId: null,
  venue: null,
  homeScore: 2,
  awayScore: 1,
  homeScoreHt: 1,
  awayScoreHt: 0,
  homeScorePen: null,
  awayScorePen: null,
  competitionId: 1,
  competition: {
    id: 1,
    name: { en: 'World Cup' },
    slug: 'world-cup',
    countryCode: null,
    logoUrl: null,
    displayPriority: 1,
  },
  competitionHref: '/en/competition/fifa/world-cup-2026',
  competitionLabel: 'World Cup',
  localDay: '2026-11-29',
  localKickoff: '19:00',
  squadIds: [31],
};
const patch: LiveFixturePatch = {
  id: 901,
  homeTeamId: 31,
  awayTeamId: 10,
  statusCode: 'FT',
  minute: 90,
  extraMinute: null,
  homeScore: 0,
  awayScore: 1,
  homeScorePen: null,
  awayScorePen: null,
  liveRevision: 9,
};

describe('Morocco directory matches', () => {
  it('accepts a newer score correction and leaves identity in place', () => {
    expect(updatedCountryFixture(fixture, { ...patch, liveRevision: 7 })).toBe(fixture);
    const corrected = updatedCountryFixture(fixture, patch);
    expect(corrected.statusCode).toBe('FT');
    expect(corrected.homeScore).toBe(0);
    expect(corrected.awaitingUpdate).toBe(false);
    expect(corrected.squadIds).toBe(fixture.squadIds);
  });

  it('does not classify a past scheduled kickoff as a completed result', () => {
    expect(countryFixturePhase({ ...fixture, statusCode: 'NS' }, now)).toBeNull();
    expect(
      countryFixturePhase({ ...fixture, statusCode: 'NS', kickoffAt: new Date(now + 1) }, now),
    ).toBe('upcoming');
    expect(countryFixturePhase(fixture, now)).toBe('live');
    expect(countryFixturePhase({ ...fixture, statusCode: 'Canc' }, now)).toBe('results');
  });

  it('renders the regulation zeroes separately from a reported penalty shootout', () => {
    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(CountryDirectoryMatchCard, {
          locale: 'en',
          fixture: {
            ...fixture,
            awaitingUpdate: false,
            statusCode: 'PEN',
            homeScore: 0,
            awayScore: 0,
            homeScorePen: 5,
            awayScorePen: 4,
          },
        }),
      ),
    );
    expect(html.indexOf('country-kick')).toBeLessThan(html.indexOf('country-game-teams'));
    expect(html).toMatch(/"country-score">0<small> \(5\)<\/small>/);
    expect(html).toMatch(/"country-score">0<small> \(4\)<\/small>/);
  });

  it('isolates both featured scores and keeps shootout numbers beside their own teams in Arabic', () => {
    const render = (score: Partial<CountryDirectoryFixture>, featured: boolean) =>
      renderToStaticMarkup(
        createElement(
          QueryClientProvider,
          { client: new QueryClient() },
          createElement(CountryDirectoryMatchCard, {
            locale: 'ar',
            fixture: { ...fixture, awaitingUpdate: false, ...score },
            ...(featured && { featuredDetails: 'تقرير المباراة' }),
          }),
        ),
      );
    const result = render({ statusCode: 'FT', homeScore: 12, awayScore: 2 }, true);
    const score = '<bdi dir="ltr">12</bdi><span>–</span><bdi dir="ltr">2</bdi>';
    expect(result).toContain(score);
    expect(result.indexOf(score)).toBeGreaterThan(result.indexOf('<bdi>المغرب</bdi>'));
    expect(result.indexOf(score)).toBeLessThan(result.indexOf('<bdi>إنجلترا</bdi>'));

    const penalties = {
      statusCode: 'PEN',
      homeScore: 0,
      awayScore: 0,
      homeScorePen: 5,
      awayScorePen: 4,
    };
    expect(render(penalties, true)).toMatch(
      /hero-penalty-score"><bdi dir="ltr">5<\/bdi><span>–<\/span><bdi dir="ltr">4<\/bdi>/,
    );
    const stacked = render(penalties, false);
    const home = stacked.match(
      /country-match-team-name">المغرب<\/bdi><bdi dir="ltr" class="country-score">/,
    );
    const away = stacked.match(
      /country-match-team-name">إنجلترا<\/bdi><bdi dir="ltr" class="country-score">/,
    );
    expect(home).toBeTruthy();
    expect(away).toBeTruthy();
    expect(stacked).toMatch(
      /country-score">0<small> \(5\)<\/small><\/bdi><\/span><span class="country-game-team"/,
    );
    expect(stacked).toMatch(/country-score">0<small> \(4\)<\/small><\/bdi>/);
  });

  it('renders the loader-provided local kickoff without using the browser timezone', () => {
    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(CountryDirectoryMatchCard, {
          locale: 'en',
          fixture: { ...fixture, awaitingUpdate: false, statusCode: 'NS', localKickoff: '22:05' },
        }),
      ),
    );
    expect(html).toMatch(/<time[^>]*><bdi>22:05<\/bdi><\/time>/);
  });

  it('puts the verified broadcaster beside the match link and suppresses rescheduled listings', () => {
    const confirmed = {
      ...fixture,
      id: 1651752,
      kickoffAt: new Date('2026-12-06T20:00:00Z'),
      statusCode: 'FT',
    };
    const render = (row: CountryDirectoryFixture) =>
      renderToStaticMarkup(
        createElement(
          QueryClientProvider,
          { client: new QueryClient() },
          createElement(CountryDirectoryMatchCard, {
            locale: 'en',
            fixture: row,
            broadcastLabels: {
              market: 'Morocco',
              source: 'Official source',
              unconfirmed: 'No confirmed listing yet',
              tv: 'TV',
              stream: 'Stream',
            },
            showBroadcastAvailability: true,
          }),
        ),
      );
    const verified = render(confirmed);
    expect(verified).toContain('</a><a class="country-match-broadcast"');
    expect(verified).toContain('https://www.youtube.com/watch?v=Rx0Hw-pRpwU');
    expect(verified).toContain('data-verified-broadcast="2026-12-07"');
    expect(render({ ...confirmed, statusCode: 'PST' })).not.toContain('data-verified-broadcast');
    const moved = render({ ...confirmed, kickoffAt: new Date('2026-12-06T21:00:00Z') });
    expect(moved).not.toContain('data-verified-broadcast');
    expect(moved).toContain('No confirmed listing yet');
  });
});
