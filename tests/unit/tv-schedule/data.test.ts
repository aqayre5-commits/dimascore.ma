import { describe, expect, it, vi } from 'vitest';
import { getVerifiedBroadcasts } from '@/lib/tv-schedule/broadcasts';
import { getScheduleDayBounds } from '@/lib/tv-schedule/data';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db/client', () => ({ db: {} }));

describe('TV schedule calendar boundaries', () => {
  it.each([
    ['2026-03-08', '2026-03-08T05:00:00.000Z', '2026-03-09T04:00:00.000Z'],
    ['2026-11-01', '2026-11-01T04:00:00.000Z', '2026-11-02T05:00:00.000Z'],
  ])('loads the complete local day across the New York clock change on %s', (date, start, end) => {
    const { from, to } = getScheduleDayBounds(date, 'America/New_York');
    expect([from.toISOString(), to.toISOString()]).toEqual([start, end]);
  });
});

describe('public broadcast listings', () => {
  const now = new Date('2026-12-08T12:00:00Z');
  const fixture = {
    id: 1,
    competitionId: 2,
    seasonYear: 2026,
    homeTeamId: 3,
    awayTeamId: 4,
    kickoffAt: new Date('2026-12-08T20:00:00Z'),
    statusCode: 'NS',
  };
  const listing = {
    fixtureId: fixture.id,
    competitionId: fixture.competitionId,
    seasonYear: fixture.seasonYear,
    homeTeamId: fixture.homeTeamId,
    awayTeamId: fixture.awayTeamId,
    kickoffUtc: fixture.kickoffAt.toISOString(),
    countryCode: 'MA',
    channelName: 'Test channel',
    commentaryLanguage: null,
    platform: 'tv' as const,
    checkedAt: '2026-12-08T10:00:00Z',
    validUntil: '2026-12-09T00:00:00Z',
    programmeType: 'live' as const,
    verification: 'verified' as const,
    sourceProvider: 'Test source',
    sourceReference: 'Test programme',
    redistributionApproved: true,
    rightsReference: 'Test approval',
  };

  it('publishes eligible channels without leaking verification evidence', () => {
    const broadcasts = getVerifiedBroadcasts(
      [fixture],
      [listing, { ...listing, channelName: 'Another channel' }],
      now,
    );
    expect(broadcasts).toHaveLength(2);
    expect(broadcasts[0]).toMatchObject({
      fixtureId: 1,
      countryCode: 'MA',
      commentaryLanguage: null,
    });
    expect(broadcasts[0]).not.toHaveProperty('sourceReference');
    expect(broadcasts[0]).not.toHaveProperty('rightsReference');
  });

  it.each([
    { redistributionApproved: false },
    { rightsReference: '' },
    { verification: 'conflicted' as const },
    { programmeType: 'replay' as const },
    { validUntil: now.toISOString() },
    { homeTeamId: fixture.awayTeamId, awayTeamId: fixture.homeTeamId },
  ])('omits ineligible listings when %j', (overrides) => {
    expect(getVerifiedBroadcasts([fixture], [{ ...listing, ...overrides }], now)).toEqual([]);
  });

  it('omits listings after a postponement or kickoff change', () => {
    const postponed = { ...fixture, statusCode: 'PST' };
    const rescheduled = { ...fixture, kickoffAt: new Date('2026-12-08T22:00:00Z') };
    expect(getVerifiedBroadcasts([postponed], [listing], now)).toEqual([]);
    expect(getVerifiedBroadcasts([rescheduled], [listing], now)).toEqual([]);
  });

  it('starts with no provisioned broadcast records', () => {
    expect(getVerifiedBroadcasts([fixture])).toEqual([]);
  });

  it.each([
    ['fr-ca', 'fr-CA'],
    ['fr_CA', null],
    ['', null],
  ])('normalizes confirmed language %j to %j', (commentaryLanguage, expected) => {
    const [broadcast] = getVerifiedBroadcasts([fixture], [{ ...listing, commentaryLanguage }], now);
    expect(broadcast.commentaryLanguage).toBe(expected);
  });

  it.each([
    ['https://example.com/schedule', 'https://example.com/schedule'],
    ['http://example.com', undefined],
    ['https://', undefined],
    ['https://user@example.com', undefined],
    ['https://:password@example.com', undefined],
  ])('only emits safe HTTPS channel links', (channelUrl, expected) => {
    const [broadcast] = getVerifiedBroadcasts([fixture], [{ ...listing, channelUrl }], now);
    expect(broadcast.channelUrl).toBe(expected);
  });
});
