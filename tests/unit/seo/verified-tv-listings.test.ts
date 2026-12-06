import { describe, expect, it } from 'vitest';
import { verifiedFixtureTv, verifiedLeagueTv } from '@/lib/constants/verified-tv-listings';

describe('verified broadcaster listings', () => {
  const kickoff = new Date('2026-09-25T19:00:00Z');

  it('shows the confirmed fixtures in their broadcast markets', () => {
    const listings = verifiedFixtureTv(1545826, kickoff, 'FT');
    expect(listings.map(({ name, market }) => [name.fr, market.en])).toEqual([
      ['Arryadia TNT', 'Morocco'],
      ['beIN SPORTS 3', 'Middle East and North Africa'],
    ]);
  });

  it('keeps listings off unknown, rescheduled and cancelled fixtures', () => {
    expect(verifiedFixtureTv(1651759, kickoff, 'NS')).toEqual([]);
    expect(verifiedFixtureTv(1545826, new Date('2026-09-26T19:00:00Z'), 'NS')).toEqual([]);
    expect(verifiedFixtureTv(1545826, kickoff, 'CANC')).toEqual([]);
  });

  it('limits league coverage to the verified competitions and season', () => {
    expect(verifiedLeagueTv(39, 2026)).toHaveLength(1);
    expect(verifiedLeagueTv(39, 2025)).toEqual([]);
    expect(verifiedLeagueTv(200, 2026)).toEqual([]);
  });
});
