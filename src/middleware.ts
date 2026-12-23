import { canShowHomeDate, homeDateHref, isHomeDateKey } from '@/lib/home/date-routes';
import { toSiteDateKey } from '@/lib/utils/date';
import { botolaRoundRenderer, parseBotolaRoundPath } from '@/lib/seo/botola-round-urls';
import { resolveBotolaTrackerPath } from '@/lib/seo/botola-tracker-paths';
import { resolveBotolaCalendarPath } from '@/lib/seo/botola-calendar-urls';
import {
  botolaSectionPath,
  botolaSectionRenderer,
  parseBotolaSectionPath,
} from '@/lib/seo/botola-section-urls';
import {
  competitionEditionPath,
  competitionRendererPath,
  isCompetitionCountryAlias,
  parseCompetitionPath,
} from '@/lib/seo/competition-canonical';
import { isDomesticLeague } from '@/lib/constants/competitions-mega-menu';
import { parseLeagueSection } from '@/lib/seo/competition-tab-redirects';
import { type NextRequest, NextResponse } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from '@/lib/i18n/routing';
import { locales, type Locale } from '@/lib/i18n/config';
import { getAdminSession } from '@/lib/auth/admin';
import { resolvePersonDocument } from '@/lib/seo/slug-redirect-lookup';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { resolveCompetitionRequest } from '@/lib/seo/competition-http';
import { botolaFixtureRenderPath } from '@/lib/seo/botola-fixture-pilot';
import { switchBotolaFixtureLocale } from '@/lib/seo/match-slug';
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
  countryDirectoryRenderPath,
  parseCountryDirectoryPath,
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

function rewriteLocalizedPage(request: NextRequest, pathname: string, locale: Locale) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  const headers = new Headers(request.headers);
  headers.set('X-NEXT-INTL-LOCALE', locale);
  if (url.pathname === request.nextUrl.pathname) return NextResponse.next({ request: { headers } });
  return NextResponse.rewrite(url, { request: { headers } });
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const trackerRenderer = /^\/(ar|en|fr)\/botola-tracker-preview$/.exec(pathname);
  if (trackerRenderer) return routeError(trackerRenderer[1] as Locale, 'missing');
  const tracker = resolveBotolaTrackerPath(pathname);
  if (tracker) {
    if (pathname !== encodeURI(tracker.canonical)) {
      const url = request.nextUrl.clone();
      url.pathname = tracker.canonical;
      return NextResponse.redirect(url, 301);
    }
    return rewriteLocalizedPage(request, tracker.renderer, tracker.locale);
  }

  // Explicit locale URLs never depend on preferences. The bare homepage can honor
  // a saved choice, while a first visit or crawler gets the stable default.
  if (pathname === '/') {
    const url = request.nextUrl.clone();
    const saved = request.cookies.get('NEXT_LOCALE')?.value;
    const preferred = locales.find((locale) => locale === saved);
    url.pathname = `/${preferred ?? routing.defaultLocale}`;
    const response = NextResponse.redirect(url, preferred ? 307 : 308);
    response.headers.set('Vary', 'Cookie');
    if (preferred) response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }

  const home = /^\/(ar|en|fr)$/.exec(pathname);
  const dateRoute = /^\/(ar|en|fr)\/matches(?:\/(.*))?$/.exec(pathname);
  if (home || dateRoute) {
    const locale = (home?.[1] ?? dateRoute?.[1]) as Locale;
    const today = toSiteDateKey(new Date());
    const day = dateRoute ? (dateRoute[2] ?? '') : request.nextUrl.searchParams.get('day');
    if (dateRoute && (!day || !canShowHomeDate(day, today))) return routeError(locale, 'missing');
    if (day && isHomeDateKey(day) && canShowHomeDate(day, today)) {
      const destination = day === today ? `/${locale}` : homeDateHref(locale, day);
      if (pathname !== destination || request.nextUrl.searchParams.has('day')) {
        const url = request.nextUrl.clone();
        url.pathname = destination;
        url.searchParams.delete('day');
        return NextResponse.redirect(url, day === today ? 307 : 308);
      }
    }
  }

  const countryRoute = parseCountryDirectoryPath(pathname);
  if (countryRoute) {
    const { locale, code } = countryRoute;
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
    const renderer = countryDirectoryRenderPath(locale, code);
    if (renderer !== pathname) return rewriteLocalizedPage(request, renderer, locale);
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
    if (result.renderer) return rewriteLocalizedPage(request, result.renderer, team.locale);
  }

  const matchRenderer = botolaFixtureRenderPath(pathname);
  const localizedMatch = matchRenderer !== pathname;
  if (localizedMatch && !switchBotolaFixtureLocale(pathname, 'ar')) {
    return routeError('ar', 'missing');
  }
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
    } else if (entity.kind === 'player' || entity.kind === 'coach') {
      const result = await resolvePersonDocument(entity);
      if ('error' in result) return routeError(entity.locale, result.error);
      if (pathname !== result.canonical) {
        const url = request.nextUrl.clone();
        url.pathname = result.canonical;
        return NextResponse.redirect(url, 308);
      }
      return rewriteLocalizedPage(request, result.renderer, entity.locale);
    } else {
      const existence = await resolveExistence(entityCacheKey(entity), () => lookupEntity(entity));
      if (existence !== 'found') return routeError(entity.locale, existence);
    }
  }

  if (pathname.startsWith('/ar/botola-2026-render/')) return routeError('ar', 'missing');
  const privateLeague = /^\/(ar|en|fr)\/(?:league-view|botola-archive-calendar|champions-league-view)(?:\/|$)/.exec(pathname);
  if (privateLeague) return routeError(privateLeague[1] as Locale, 'missing');

  const calendar = resolveBotolaCalendarPath(pathname);
  if (calendar) {
    if (encodeURI(calendar.canonical) !== pathname) {
      const url = request.nextUrl.clone();
      url.pathname = calendar.canonical;
      return NextResponse.redirect(url, 301);
    }
    return rewriteLocalizedPage(request, calendar.renderer, calendar.locale);
  }

  const competitionRoute = parseCompetitionPath(pathname);
  const validCompetition =
    competitionRoute?.entry &&
    isCompetitionCountryAlias(competitionRoute.entry, competitionRoute.country)
      ? competitionRoute.entry
      : undefined;
  const localePart = /^\/(ar|en|fr)(?=\/|$)/.exec(pathname)?.[1] as Locale | undefined;
  const sectionPath =
    validCompetition && competitionRoute
      ? competitionEditionPath(
          validCompetition,
          competitionRoute.locale,
          null,
          null,
          competitionRoute.suffix,
        )
      : pathname;
  const section =
    localePart && parseBotolaSectionPath(sectionPath.slice(localePart.length + 1), localePart);
  if (localePart && section && !request.nextUrl.searchParams.has('season')) {
    const canonical = botolaSectionPath(localePart, section);
    if (encodeURI(canonical) !== pathname) {
      const url = request.nextUrl.clone();
      url.pathname = canonical;
      return NextResponse.redirect(url, section === 'second-division-standings' ? 308 : 301);
    }
    return rewriteLocalizedPage(request, botolaSectionRenderer(localePart, section), localePart);
  }

  const competition = await resolveCompetitionRequest(
    localePart && section && !competitionRoute ? botolaSectionPath(localePart, section) : pathname,
    request.nextUrl.searchParams,
  );
  if (competition?.kind === 'missing' || competition?.kind === 'unavailable') {
    return routeError(pathname.split('/')[1] as Locale, competition.kind);
  }
  if (competition?.kind === 'redirect') {
    const url = request.nextUrl.clone();
    url.pathname = competition.pathname;
    if (competition.dropSeasonQuery) url.searchParams.delete('season');
    return NextResponse.redirect(url, competition.status);
  }

  if (competition?.kind === 'view') {
    return rewriteLocalizedPage(request, competition.pathname, competition.locale);
  }

  const pilotRound = parseBotolaRoundPath(pathname);
  if (pilotRound) {
    return rewriteLocalizedPage(
      request,
      botolaRoundRenderer(pilotRound.locale, pilotRound.round),
      pilotRound.locale,
    );
  }

  if (competitionRoute?.entry) {
    const { locale, entry, suffix } = competitionRoute;
    const leagueView = isDomesticLeague(entry) && parseLeagueSection(suffix);
    if (leagueView) {
      const year = leagueView.year ? `/${leagueView.year}` : '';
      return rewriteLocalizedPage(
        request,
        `/${locale}/league-view/${entry.slugs.en}/${leagueView.tab}${year}`,
        locale,
      );
    }

    return rewriteLocalizedPage(
      request,
      `${competitionRendererPath(entry, locale)}${suffix}`,
      locale,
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
