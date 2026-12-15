import { describe, expect, it } from 'vitest';
import { parseMatchweekQueryValue } from '@/lib/competitions/matchweek-query';

describe('parseMatchweekQueryValue', () => {
  it('reads a single positive matchweek', () => {
    expect(parseMatchweekQueryValue('13')).toBe(13);
  });

  it.each(
    [undefined, '', '0', '01', ' 1', '-1', '1.5', '1e2', '١٣', '9007199254740992', ['1', '2']].map(
      (value) => ({ value }),
    ),
  )('falls back for an invalid or repeated matchweek value ($value)', ({ value }) => {
    expect(parseMatchweekQueryValue(value)).toBeUndefined();
  });
});
