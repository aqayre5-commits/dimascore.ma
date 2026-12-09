/**
 * User agents that get blocking metadata (title, canonical, robots, hreflang rendered inside <head>)
 * instead of streaming metadata appended to <body>. Used by next.config.ts (htmlLimitedBots) and by
 * the Cloudflare Worker edge HTML cache (cf/worker.ts), so both agree on which requests get the
 * head-metadata variant of a page.
 *
 * Why: with cacheComponents (PPR) on, Next streams metadata into <body> for every user agent that is
 * not in htmlLimitedBots, and Next's default list deliberately leaves out plain "Googlebot". Google
 * only accepts rel=canonical in <head>
 * (https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls).
 *
 * Setting htmlLimitedBots replaces Next's default list, so NEXT_DEFAULT_SOURCE is a copy of Next
 * 16.4.6's HTML_LIMITED_BOT_UA_RE (next/dist/shared/lib/router/utils/html-bots.js). A unit test
 * (tests/unit/seo/html-limited-bots.test.ts) fails if a Next upgrade changes that default.
 * Regular browsers are not matched, so visitors keep streaming metadata and the PPR shell.
 */
export const NEXT_DEFAULT_HTML_LIMITED_BOTS_SOURCE =
  '[\\w-]+-Google|Google-[\\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight';

/** Google Search crawlers not covered by Next's default list (Googlebot, Googlebot-Image, -News, -Video). */
export const GOOGLE_SEARCH_BOTS_SOURCE = 'Googlebot';

export const HTML_LIMITED_BOTS = new RegExp(
  `${GOOGLE_SEARCH_BOTS_SOURCE}|${NEXT_DEFAULT_HTML_LIMITED_BOTS_SOURCE}`,
  'i',
);

export function isHtmlLimitedBot(userAgent: string | null | undefined): boolean {
  return !!userAgent && HTML_LIMITED_BOTS.test(userAgent);
}
