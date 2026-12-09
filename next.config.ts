import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { HTML_LIMITED_BOTS } from './src/lib/seo/html-limited-bots';

const withNextIntl = createNextIntlPlugin('./src/lib/i18n/request.ts');

// Self-hosted Soketi (Railway) speaks the Pusher protocol over its own host. Allow that host in the
// CSP connect-src, driven by the same env var the client uses; degrades safely when unset.
const realtimeHost = process.env.NEXT_PUBLIC_PUSHER_HOST;
const realtimeSrc = realtimeHost ? ` https://${realtimeHost} wss://${realtimeHost}` : '';

const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' https://media.api-sports.io https://media-4.api-sports.io https://i.ytimg.com https://img.youtube.com https://res.cloudinary.com data:",
      // The only embed is react-lite-youtube-embed in VideoPlayerModal with cookie={false}, which
      // frames youtube-nocookie.com. Nothing frames www.youtube.com (tests/unit/security).
      'frame-src https://www.youtube-nocookie.com',
      `connect-src 'self'${realtimeSrc}`,
      "font-src 'self' https://fonts.gstatic.com",
    ].join('; '),
  },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  // Build id baked into the bundle (server + client) for the update-banner version check.
  env: {
    NEXT_PUBLIC_BUILD_ID:
      process.env.VERCEL_GIT_COMMIT_SHA || process.env.NEXT_PUBLIC_BUILD_ID_SHA || 'dev',
  },
  cacheComponents: true,
  // GSC-SEO-001: with cacheComponents (PPR) Next streams title/canonical/robots/hreflang into <body>
  // for user agents outside htmlLimitedBots, and Next's default list leaves out Googlebot. Google only
  // accepts rel=canonical in <head>. Crawlers listed here get blocking metadata in <head>; browsers
  // keep streaming metadata and the PPR shell. Values of the tags are unchanged.
  htmlLimitedBots: HTML_LIMITED_BOTS,
  // Preserve the existing link prefetch behavior during the Next.js upgrade.
  partialPrefetching: false,
  cacheLife: {
    match: { revalidate: 30, expire: 3600 },
    // Shared league-season lookup — short so AR/EN/FR static routes cannot pin a finished year.
    season: { stale: 0, revalidate: 60, expire: 300 },
  },
  // Cloudflare build only: workerd's node:zlib caps inflate maxOutputLength at 128 MiB, but Next allows
  // 5x maxPostponedStateSize (default 100mb -> 500 MB), so every PPR resume throws a RangeError and the
  // dynamic HTML (metadata, match data) is dropped. 25mb -> 125 MiB fits. Vercel config is unchanged.
  ...(process.env.DIMASCORE_TARGET === 'cloudflare'
    ? { experimental: { maxPostponedStateSize: '25mb' as const } }
    : {}),
  images: {
    // Cloudflare build only (DIMASCORE_TARGET=cloudflare): no Vercel image optimizer, browsers load
    // the remote originals directly. Vercel builds keep next/image optimisation unchanged.
    unoptimized: process.env.DIMASCORE_TARGET === 'cloudflare',
    remotePatterns: [
      { hostname: 'media.api-sports.io' },
      { hostname: 'media-*.api-sports.io' },
      { hostname: 'img.youtube.com' },
      { hostname: 'i.ytimg.com' },
      { hostname: 'res.cloudinary.com' },
    ],
  },
  async redirects() {
    return [
      {
        source: '/:locale(en|fr|ar)/countries/national-teams',
        destination: '/:locale/countries',
        permanent: true,
      },
      {
        source: '/:locale(en|fr|ar)/countries/rankings',
        destination: '/:locale/countries#fifa-rankings',
        permanent: true,
      },
      // FR SEO alias → canonical Lions Abroad hub
      {
        source: '/fr/joueurs-marocains-a-letranger',
        destination: '/fr/lions-abroad',
        permanent: true,
      },
      // IMP-006: Botola 2026/27 season-opener — FR alias + wrong-locale slugs
      {
        source: '/fr/reprise-botola-pro-2026-2027',
        destination: '/fr/calendrier-botola-pro-2026-2027',
        permanent: true,
      },
      {
        source: '/en/calendrier-botola-pro-2026-2027',
        destination: '/en/botola-pro-2026-27-calendar',
        permanent: true,
      },
      {
        source: '/fr/botola-pro-2026-27-calendar',
        destination: '/fr/calendrier-botola-pro-2026-2027',
        permanent: true,
      },
      {
        source: '/ar/botola-pro-2026-27-calendar',
        destination: '/ar/calendrier-botola-pro-2026-2027',
        permanent: true,
      },
      // IMP-008: Botola classement-primary — wrong-locale slugs
      {
        source: '/en/classement-botola-pro',
        destination: '/en/botola-pro-standings',
        permanent: true,
      },
      {
        source: '/fr/botola-pro-standings',
        destination: '/fr/classement-botola-pro',
        permanent: true,
      },
      {
        source: '/ar/botola-pro-standings',
        destination: '/ar/classement-botola-pro',
        permanent: true,
      },
      // Botola 2 classement-primary — wrong-locale slugs
      {
        source: '/en/classement-botola-2',
        destination: '/en/botola-2-standings',
        permanent: true,
      },
      {
        source: '/fr/botola-2-standings',
        destination: '/fr/classement-botola-2',
        permanent: true,
      },
      {
        source: '/ar/botola-2-standings',
        destination: '/ar/classement-botola-2',
        permanent: true,
      },
      // IMP-010: Botola Pro matchs / live-scores — query alias + wrong-locale slugs
      {
        source: '/fr/matchs-de-botola',
        destination: '/fr/matchs-botola-pro',
        permanent: true,
      },
      {
        source: '/ar/matchs-de-botola',
        destination: '/ar/matchs-botola-pro',
        permanent: true,
      },
      {
        source: '/en/matchs-de-botola',
        destination: '/en/botola-pro-matches',
        permanent: true,
      },
      {
        source: '/en/matchs-botola-pro',
        destination: '/en/botola-pro-matches',
        permanent: true,
      },
      {
        source: '/fr/botola-pro-matches',
        destination: '/fr/matchs-botola-pro',
        permanent: true,
      },
      {
        source: '/ar/botola-pro-matches',
        destination: '/ar/matchs-botola-pro',
        permanent: true,
      },
      {
        source: '/en/botola-pro-fixtures',
        destination: '/en/botola-pro-matches',
        permanent: true,
      },
      {
        source: '/fr/botola-pro-fixtures',
        destination: '/fr/matchs-botola-pro',
        permanent: true,
      },
      {
        source: '/ar/botola-pro-fixtures',
        destination: '/ar/matchs-botola-pro',
        permanent: true,
      },
      // dimascore.ma is the primary domain — served directly (no redirect).
      // www.dimascore.ma → apex (canonical, no www)
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.dimascore.ma' }],
        destination: 'https://dimascore.ma/:path*',
        permanent: true,
      },
      // dimascore.com is the doorway → redirect to the primary .ma, path preserved
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'dimascore.com' }],
        destination: 'https://dimascore.ma/:path*',
        permanent: true,
      },
      // www.dimascore.com → dimascore.ma
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.dimascore.com' }],
        destination: 'https://dimascore.ma/:path*',
        permanent: true,
      },
    ];
  },
  async headers() {
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://dimascore.ma';
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
      {
        source: '/api/(.*)',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: baseUrl },
          { key: 'Access-Control-Allow-Methods', value: 'GET, POST, DELETE, OPTIONS' },
          { key: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization' },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
