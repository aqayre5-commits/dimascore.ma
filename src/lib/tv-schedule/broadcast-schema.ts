import type { HomeFixture } from '@/lib/home/model';
import type { Locale } from '@/lib/i18n/config';
import { matchupLabel } from '@/lib/i18n/feed-labels';
import { buildGraph, type JsonLdNode } from '@/lib/seo/jsonld';
import { matchHref } from '@/lib/seo/match-slug';
import { getTeamDisplayName } from '@/lib/utils/team-name';
import type { VerifiedBroadcast } from './broadcasts';

export function buildScheduleBroadcastGraph(
  baseUrl: string,
  locale: Locale,
  fixtures: readonly HomeFixture[],
  listingsForFixture: (id: number) => readonly VerifiedBroadcast[] | undefined,
  territory: { code: string; name: string },
) {
  const services = new Map<string, JsonLdNode>();
  const broadcasts = new Map<string, JsonLdNode>();

  for (const fixture of fixtures) {
    const listings = listingsForFixture(fixture.id);
    if (!listings?.length || !fixture.homeTeam?.slug || !fixture.awayTeam?.slug) continue;
    const matchUrl = `${baseUrl}${matchHref(locale, {
      id: fixture.id,
      homeSlug: fixture.homeTeam.slug,
      awaySlug: fixture.awayTeam.slug,
    })}`;
    const matchName = matchupLabel(
      getTeamDisplayName(fixture.homeTeam, locale),
      getTeamDisplayName(fixture.awayTeam, locale),
      locale,
    );

    for (const listing of listings) {
      if (listing.sourceProvider !== 'Bzzoiro' || listing.countryCode !== territory.code) continue;
      const channelKey = encodeURIComponent(
        listing.channelName.normalize('NFC').trim().toLowerCase().replace(/\s+/g, '-'),
      );
      const serviceKey = `${territory.code.toLowerCase()}-${listing.platform}-${channelKey}`;
      const serviceId = `${baseUrl}/#broadcast-service-${serviceKey}`;
      const broadcastId = `${baseUrl}/#broadcast-${fixture.id}-${serviceKey}`;
      if (!services.has(serviceId)) {
        services.set(serviceId, {
          '@type': 'BroadcastService',
          '@id': serviceId,
          name: listing.channelName,
          serviceType: listing.platform === 'tv' ? 'Television' : 'Streaming',
          areaServed: {
            '@type': 'Country',
            name: territory.name,
            identifier: territory.code,
          },
        });
      }
      // The schedule displays match kickoff. Airtime and live/replay status are separate facts.
      broadcasts.set(broadcastId, {
        '@type': 'BroadcastEvent',
        '@id': broadcastId,
        name: `${matchName} · ${listing.channelName}`,
        broadcastOfEvent: { '@id': `${matchUrl}#event` },
        publishedOn: { '@id': serviceId },
      });
    }
  }
  return buildGraph(...broadcasts.values(), ...services.values());
}
