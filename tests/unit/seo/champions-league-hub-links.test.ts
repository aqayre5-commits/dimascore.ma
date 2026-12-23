import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  DomesticCupPage,
  type DomesticCupPageProps,
} from '@/components/league/template/DomesticCupPage';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock('@/components/match/centre/font', () => ({ mcFont: { variable: '' } }));
vi.mock('@/components/league/template/CompetitionBits', () => ({
  CompetitionIdentity: ({ heading, name }: { heading?: string; name: string }) =>
    createElement('h1', null, heading ?? name),
  CompetitionFixtureFilters: () => null,
  StatsBoard: () => null,
  UpcomingRail: () => null,
  mapScorers: () => [],
  mapAssists: () => [],
  usePatchedFixtures: () => [],
  useCompetitionOverview: () => ({ rail: [], now: Date.UTC(2026, 11, 22, 12) }),
}));
vi.mock('@/components/league/template/CupDraw', () => ({ DrawWindow: () => null }));

const root = '/fr/competition/europe/uefa-champions-league';
const edition = `${root}/2025`;
const fixtures = `${edition}/fixtures`;
const stats = `${edition}/stats`;
const calendar = `${edition}/calendar`;
const props: DomesticCupPageProps = {
  locale: 'fr',
  competitionId: 2,
  competitionName: 'Ligue des champions',
  logoSrc: null,
  invertLogo: false,
  countryName: null,
  countryFlag: null,
  seasonYear: 2025,
  seasonLabel: '2025/26',
  availableSeasons: [],
  basePath: root,
  editionPath: edition,
  seasonLinks: {},
  sectionHrefs: { fixtures, stats },
  calendarLink: { href: calendar, label: 'Calendrier du tournoi' },
  bracketHref: `${edition}/bracket`,
  hashes: {
    overview: 'apercu',
    fixtures: 'matchs',
    stages: 'phases',
    stats: 'statistiques',
    teams: 'equipes',
  },
  fixtures: [],
  rounds: [{ roundNumber: 1, round: 'League Stage - 1' }],
  topScorers: [],
  topAssists: [],
  clubs: [],
  todayKey: '2026-12-22',
  homeCards: {
    matchCentre: 'Centre de match',
    today: 'Aujourd’hui',
    tomorrow: 'Demain',
    liveTag: 'En direct',
    halfTime: 'MT',
    fullTime: 'Terminé',
    comingUp: 'À venir',
    snapshotTime: Date.UTC(2026, 11, 22, 12),
    featuredId: null,
    railIds: [],
    railKind: 'upcoming',
  },
  renderCollapsedScorerRows: false,
};

describe('Champions League hub links in server-rendered HTML', () => {
  it('links Calendar, Fixtures and Stats while keeping the bracket and round destinations', () => {
    const html = renderToStaticMarkup(createElement(DomesticCupPage, props));
    const destinations = [
      fixtures,
      stats,
      calendar,
      `${edition}/bracket`,
      `${edition}/round/league-stage-1`,
    ];
    for (const destination of destinations) {
      expect(html).toContain(`href="${destination}"`);
    }
    expect(html).toContain('href="#phases"');
  });

  it('keeps unavailable sections as existing tab anchors', () => {
    const html = renderToStaticMarkup(
      createElement(DomesticCupPage, { ...props, sectionHrefs: { fixtures }, calendarLink: undefined }),
    );
    expect(html).toContain(`href="${fixtures}"`);
    expect(html).toContain('href="#statistiques"');
    expect(html).not.toContain(`href="${stats}"`);
    expect(html).not.toContain(`href="${calendar}"`);
  });

  it.each(['fixtures', 'stats'] as const)('server-renders the standalone %s panel', (section) => {
    const html = renderToStaticMarkup(
      createElement(DomesticCupPage, {
        ...props,
        section,
        heading: 'Champions League 2025/26',
        sectionHeading: 'Season coverage',
      }),
    );
    expect(html).toContain('<h1>Champions League 2025/26</h1>');
    expect(html).toContain('<h2>Season coverage</h2>');
    expect(html).toContain(`data-pl-panel="${section}"`);
    expect(html.match(/data-pl-panel=/g)).toHaveLength(1);
    expect(html).toContain(`href="${edition}"`);
    expect(html).toContain(`href="${edition}#phases"`);
    expect(html).toContain(`href="${calendar}"`);
  });
});
