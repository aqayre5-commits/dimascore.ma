import 'server-only';
import { TERMINAL_NON_PLAYED_CODES_ARRAY } from '@/lib/match-status';

export interface VerifiedBroadcast {
  fixtureId: number;
  sourceProvider: string;
  countryCode: string;
  channelId?: string;
  channelName: string;
  channelUrl?: string;
  commentaryLanguage: string | null;
  platform: 'tv' | 'streaming';
  kickoffUtc: string;
  checkedAt: string;
  validUntil: string;
  attribution?: 'SoccersAPI';
}

export interface BroadcastRecord extends Omit<VerifiedBroadcast, 'attribution'> {
  competitionId: number;
  seasonYear: number;
  homeTeamId: number;
  awayTeamId: number;
  programmeType: 'live' | 'replay' | 'highlights' | 'unknown';
  verification: 'verified' | 'unverified' | 'stale' | 'conflicted';
  sourceReference: string;
  redistributionApproved: boolean;
  rightsReference: string;
}

export interface BroadcastFixture {
  id: number;
  competitionId: number;
  seasonYear: number;
  homeTeamId: number | null;
  awayTeamId: number | null;
  kickoffAt: Date;
  statusCode: string;
}

// Entries require both fixture evidence and permission to display the listing in this territory.
const approvedListings: readonly BroadcastRecord[] = [];
const unavailableStatuses = new Set<string>([...TERMINAL_NON_PLAYED_CODES_ARRAY, 'TBD', 'SUSP']);

export function isBroadcastEligible(fixture: BroadcastFixture): boolean {
  return !unavailableStatuses.has(fixture.statusCode.toUpperCase());
}

function normalizedCommentaryLanguage(language: string | null): string | null {
  if (!language) return null;
  try {
    return Intl.getCanonicalLocales(language.trim())[0] ?? null;
  } catch {
    return null;
  }
}

function officialChannelUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.hostname && !url.username && !url.password)
      return url.href;
  } catch {
    return undefined;
  }
}

export function getVerifiedBroadcasts(
  fixtures: readonly BroadcastFixture[],
  listings: readonly BroadcastRecord[] = approvedListings,
  now = new Date(),
): VerifiedBroadcast[] {
  if (listings.length === 0) return [];

  const fixturesById = new Map(fixtures.map((fixture) => [fixture.id, fixture]));
  const nowMs = now.getTime();

  return listings.flatMap((listing) => {
    const fixture = fixturesById.get(listing.fixtureId);
    if (
      !fixture ||
      fixture.competitionId !== listing.competitionId ||
      fixture.seasonYear !== listing.seasonYear ||
      fixture.homeTeamId !== listing.homeTeamId ||
      fixture.awayTeamId !== listing.awayTeamId ||
      fixture.kickoffAt.getTime() !== Date.parse(listing.kickoffUtc) ||
      !isBroadcastEligible(fixture) ||
      listing.verification !== 'verified' ||
      listing.programmeType !== 'live' ||
      !listing.redistributionApproved ||
      !listing.sourceProvider.trim() ||
      !listing.sourceReference.trim() ||
      !listing.rightsReference.trim() ||
      !listing.channelName.trim() ||
      !/^[A-Z]{2}$/.test(listing.countryCode) ||
      !(Date.parse(listing.checkedAt) <= nowMs && nowMs < Date.parse(listing.validUntil))
    ) {
      return [];
    }

    return [
      {
        fixtureId: listing.fixtureId,
        sourceProvider: listing.sourceProvider,
        countryCode: listing.countryCode,
        channelId: listing.channelId,
        channelName: listing.channelName,
        channelUrl: officialChannelUrl(listing.channelUrl),
        commentaryLanguage: normalizedCommentaryLanguage(listing.commentaryLanguage),
        platform: listing.platform,
        kickoffUtc: listing.kickoffUtc,
        checkedAt: listing.checkedAt,
        validUntil: listing.validUntil,
        ...(listing.sourceProvider === 'SoccersAPI' ? { attribution: 'SoccersAPI' as const } : {}),
      },
    ];
  });
}
