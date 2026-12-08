import { describe, expect, it } from 'vitest';
import { tvScheduleHref } from '@/lib/tv-schedule/paths';
import { parseTvScheduleQuery } from '@/lib/tv-schedule/query';
import { SITE_TZ } from '@/lib/utils/date';

const now = new Date('2026-12-08T23:30:00Z');

describe('TV Schedule destinations', () => {
  it('uses the calendar date of the display timezone when no date is linked', () => {
    expect(parseTvScheduleQuery({ tz: 'Asia/Riyadh' }, now).date).toBe('2026-12-09');
    expect(parseTvScheduleQuery({ tz: 'Europe/London' }, now).date).toBe('2026-12-08');
  });

  it('preserves an explicit homepage date even when the viewer timezone is a day ahead', () => {
    expect(parseTvScheduleQuery({ date: '2026-12-08', tz: 'Asia/Riyadh' }, now)).toMatchObject({
      date: '2026-12-08',
      requestedDay: '2026-12-08',
    });
  });

  it('carries competition, season and matchweek through the contextual URL', () => {
    const link = tvScheduleHref('ar', {
      competition: 39,
      season: 2026,
      matchweek: 15,
      onTv: true,
    });
    const url = new URL(link, 'https://dimascore.ma');
    expect(url.pathname).toBe('/ar/tv-schedule');
    expect(parseTvScheduleQuery(Object.fromEntries(url.searchParams), now)).toMatchObject({
      week: { competition: 39, season: 2026, matchweek: 15 },
      onTv: true,
    });
  });

  it('ignores an invalid date, incomplete matchweek, and duplicate parameter', () => {
    expect(
      parseTvScheduleQuery(
        {
          date: '2026-02-30',
          tz: 'unknown',
          season: '2026',
          matchweek: '15',
          competition: ['39', '140'],
        },
        new Date('2026-12-08T12:00:00Z'),
      ),
    ).toMatchObject({
      date: '2026-12-08',
      requestedDay: undefined,
      timeZone: SITE_TZ,
      week: null,
      onTv: false,
    });
  });
});
