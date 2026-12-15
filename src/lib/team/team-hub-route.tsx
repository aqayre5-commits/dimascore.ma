import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense, type ReactElement } from 'react';
import { locales } from '@/lib/i18n/config';
import { kindOfSegment, tabOfSegment } from '@/lib/team/hub-paths';
import type { TeamMatchSearchParams } from '@/lib/team/match-filters';
import { TeamHubPage, teamHubMetadata, type TeamHubRoute } from '@/lib/team/team-hub-page';

export interface HubRouteParams {
  params: Promise<{ locale: string; slug: string; tab?: string[] }>;
  searchParams?: Promise<TeamMatchSearchParams>;
}

/**
 * One renderer behind the team folders. Middleware resolves legacy paths and tab names
 * to this renderer's shared tab segments.
 */
async function resolve(segment: string, { params }: HubRouteParams) {
  const { locale, slug, tab } = await params;
  if (!(locales as readonly string[]).includes(locale)) notFound();
  const kind = kindOfSegment(segment);
  if (!kind || (tab && tab.length > 1)) notFound();
  // Optional catch-all params can arrive percent-encoded on a streamed request.
  let teamSlug: string;
  let tabSegment: string | undefined;
  try {
    teamSlug = decodeURIComponent(slug);
    tabSegment = tab?.[0] == null ? undefined : decodeURIComponent(tab[0]);
  } catch {
    notFound();
  }
  const tabKey = tabOfSegment('en', tabSegment);
  if (!tabKey) notFound();
  const route: TeamHubRoute = { kind, tab: tabKey };
  return { locale, teamSlug, route };
}

export async function hubRouteMetadata(segment: string, p: HubRouteParams): Promise<Metadata> {
  const { locale, teamSlug, route } = await resolve(segment, p);
  return teamHubMetadata(locale, teamSlug, route);
}

export async function HubRoutePage(segment: string, p: HubRouteParams): Promise<ReactElement> {
  const { locale, teamSlug, route } = await resolve(segment, p);
  if (route.kind === 'club' && route.tab === 'matches' && p.searchParams) {
    return (
      <Suspense fallback={null}>
        <TeamHubPage
          locale={locale}
          teamSlug={teamSlug}
          route={route}
          searchParams={p.searchParams}
        />
      </Suspense>
    );
  }
  return TeamHubPage({ locale, teamSlug, route });
}
