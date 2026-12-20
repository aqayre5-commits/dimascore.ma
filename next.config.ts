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
      // Monthly shards own match URLs. Older active shard bookmarks open the shard index.
      {
        source: '/sitemaps/sitemap/:shard(matches-active(?:-[1-9]\\d{0,3})?).xml',
        destination: '/sitemap-index.xml',
        permanent: true,
      },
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
      {
        source: '/:locale(en|fr|ar)/lions-abroad',
        destination: '/:locale/country/morocco/lions-abroad',
        permanent: true,
      },
      // Older French SEO alias → the same country-scoped hub.
      {
        source: '/fr/joueurs-marocains-a-letranger',
        destination: '/fr/country/morocco/lions-abroad',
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
        source: '/logos/flags/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          },
        ],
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
