import { parseBotolaRoundPath } from '@/lib/seo/botola-round-urls';
import {
  BOTOLA_AR_HUB_PATH,
  BOTOLA_AR_RENDER_HUB,
  BOTOLA_CALENDAR_PATHS,
  isBotolaCalendarPath,
} from '@/lib/seo/botola-calendar-urls';
import { type NextRequest, NextResponse } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from '@/lib/i18n/routing';
import type { Locale } from '@/lib/i18n/config';
import { getAdminSession } from '@/lib/auth/admin';
import { lookupCanonicalSlug } from '@/lib/seo/slug-redirect-lookup';
import { parseSlugRedirect, slugRedirectPath } from '@/lib/seo/slug-redirect';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { resolveCompetitionRequest } from '@/lib/seo/competition-http';
import { BOTOLA_AR_MATCH_PREFIX, switchBotolaFixtureLocale } from '@/lib/seo/botola-fixture-pilot';
import { resolveMatchDocument } from '@/lib/seo/match-redirect';
import { lookupMatchSlug } from '@/lib/seo/match-slug-lookup';
import {
  createExistenceCache,
  entityCacheKey,
  entityHttpResponse,
  malformedEntityLocale,
  parseEntityPath,
  type Existence,
} from '@/lib/seo/entity-http';
import { lookupEntity } from '@/lib/seo/entity-lookup';
import { parseTeamRequest } from '@/lib/team/hub-paths';
import { resolveTeamRequest } from '@/lib/team/team-request';
import { directoryCountryExists } from '@/lib/directory/country';
import {
  countryDirectoryPath,
  isArabicMoroccoCountryPath,
  MOROCCO_AR_RENDER_PATH,
  normalizeCountryDirectoryCode,
} from '@/lib/seo/country-directory-url';

export const runtime = 'nodejs';

const intlMiddleware = createMiddleware(routing);
const resolveExistence = createExistenceCache();

// Enumeration-prone JSON endpoints worth rate-limiting. `/api/v1/live` is intentionally excluded:
// it's polled every 30s by our own clients (limiting it would hit real users) and holds little
// scrape value. Crawlers fetch HTML, never this API, so a JSON-scoped limit can't affect them.
const RATE_LIMITED_API = /^\/api\/v1\/(match|search|media)(\/|$)/;

function routeError(locale: Locale, existence: Exclude<Existence, 'found'>) {
  const http = entityHttpResponse({ locale }, existence)!;
  return new NextResponse(http.body, { status: http.status, headers: http.headers });
}

function rewriteArabicPage(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  const headers = new Headers(request.headers);
  headers.set('X-NEXT-INTL-LOCALE', 'ar');
  return NextResponse.rewrite(url, { request: { headers } });
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // `/` must not 307 based on Accept-Language. One permanent redirect, always English.
  if (pathname === '/') {
    const url = request.nextUrl.clone();
    url.pathname = `/${routing.defaultLocale}`;
    return NextResponse.redirect(url, 308);
  }

  const arabicMorocco = isArabicMoroccoCountryPath(pathname);
  const countryRoute = /^\/(en|fr|ar)\/(?:country\/([^/]+)|edition\/maroc)$/.exec(
    arabicMorocco ? MOROCCO_AR_RENDER_PATH : pathname,
  );
  if (countryRoute) {
    const locale = countryRoute[1] as Locale;
    const code = normalizeCountryDirectoryCode(countryRoute[2] ?? 'MA');
    if (!code) return routeError(locale, 'missing');
    const canonical = countryDirectoryPath(locale, code);
    if (canonical !== pathname) {
      const url = request.nextUrl.clone();
      url.pathname = canonical;
      return NextResponse.redirect(url, 308);
    }
    const existence = await resolveExistence(`directory-country:${code}`, async () =>
      (await directoryCountryExists(code)) ? 'found' : 'missing',
    );
    if (existence !== 'found') return routeError(locale, existence);
    if (arabicMorocco) return rewriteArabicPage(request, MOROCCO_AR_RENDER_PATH);
  }

  const team = parseTeamRequest(pathname);
  if (team) {
    const result = await resolveTeamRequest(team);
    if (result.status !== 'found') return routeError(team.locale, result.status);
    if (result.destination) {
      const url = request.nextUrl.clone();
      url.pathname = result.destination;
      return NextResponse.redirect(url, 308);
    }
  }

  const localizedMatch = pathname.startsWith(BOTOLA_AR_MATCH_PREFIX);
  if (localizedMatch && !switchBotolaFixtureLocale(pathname, 'ar')) {
    return routeError('ar', 'missing');
  }
  const matchRenderer = localizedMatch
    ? '/ar/match/' + pathname.slice(BOTOLA_AR_MATCH_PREFIX.length)
    : pathname;
  const malformedLocale = malformedEntityLocale(matchRenderer);
  if (malformedLocale) return routeError(malformedLocale, 'missing');

  const entity = team ? null : parseEntityPath(matchRenderer);
  if (entity) {
    if (entity.kind === 'match') {
      const result = await resolveMatchDocument(entity, lookupMatchSlug);
      if ('error' in result) return routeError(entity.locale, result.error);
      if (pathname !== result.canonical) {
        const url = request.nextUrl.clone();
        url.pathname = result.canonical;
        return NextResponse.redirect(url, 308);
      }
      if (localizedMatch) return rewriteArabicPage(request, matchRenderer);
    } else {
      const existence = await resolveExistence(entityCacheKey(entity), () => lookupEntity(entity));
      if (existence !== 'found') return routeError(entity.locale, existence);
    }
  }

  // Renamed player and coach URLs redirect before rendering.
  const slugRef = team ? null : parseSlugRedirect(pathname);
  if (slugRef) {
    try {
      const canonical = await lookupCanonicalSlug(slugRef);
      const target = slugRedirectPath(slugRef, canonical);
      if (target) {
        const url = request.nextUrl.clone();
        url.pathname = target;
        return NextResponse.redirect(url, 301);
      }
    } catch {
      // fail open
    }
  }

  if (pathname.startsWith('/ar/botola-2026-render/')) return routeError('ar', 'missing');
  const arabicCalendar = pathname === encodeURI(BOTOLA_CALENDAR_PATHS.ar);
  if (isBotolaCalendarPath(pathname) && !arabicCalendar) return intlMiddleware(request);

  const competition = await resolveCompetitionRequest(pathname, request.nextUrl.searchParams);
  if (competition?.kind === 'missing' || competition?.kind === 'unavailable') {
    return routeError(pathname.split('/')[1] as Locale, competition.kind);
  }
  if (competition?.kind === 'redirect') {
    const url = request.nextUrl.clone();
    url.pathname = competition.pathname;
    if (competition.dropSeasonQuery) url.searchParams.delete('season');
    return NextResponse.redirect(url, competition.status);
  }

  const pilotRound = parseBotolaRoundPath(pathname);
  if (pathname === BOTOLA_AR_HUB_PATH) return rewriteArabicPage(request, BOTOLA_AR_RENDER_HUB);
  if (arabicCalendar || pilotRound?.locale === 'ar') {
    // Next's build cannot prerender a route with a literal Arabic folder. Keep the
    // renderer private and expose the Arabic URL through the request router.
    return rewriteArabicPage(
      request,
      arabicCalendar
        ? '/ar/botola-2026-render/calendar'
        : `/ar/botola-2026-render/round/${pilotRound?.round}`,
    );
  }

  // Public JSON API: per-IP rate limit on enumeration-prone routes (429 + Retry-After, fail-open).
  if (pathname.startsWith('/api/v1/')) {
    if (RATE_LIMITED_API.test(pathname)) {
      const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
      const { ok, retryAfter } = checkRateLimit(ip);
      if (!ok) {
        return NextResponse.json(
          { error: 'Too Many Requests' },
          { status: 429, headers: { 'Retry-After': String(retryAfter) } },
        );
      }
    }
    return NextResponse.next();
  }

  // Admin routes: gate behind session cookie (except /admin/login)
  if (pathname.startsWith('/admin')) {
    if (pathname === '/admin/login') {
      return NextResponse.next();
    }

    const session = getAdminSession(request.cookies);
    if (!session) {
      const loginUrl = new URL('/admin/login', request.url);
      return NextResponse.redirect(loginUrl);
    }

    return NextResponse.next();
  }

  return intlMiddleware(request);
}

export const config = {
  matcher: ['/', '/(fr|en|ar)/:path*', '/match/:path*', '/admin/:path*', '/api/v1/:path*'],
};
