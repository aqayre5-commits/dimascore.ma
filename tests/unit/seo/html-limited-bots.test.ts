import { describe, expect, it } from 'vitest';
import { HTML_LIMITED_BOT_UA_RE } from 'next/dist/shared/lib/router/utils/html-bots';
import nextConfig from '../../../next.config';
import {
  HTML_LIMITED_BOTS,
  NEXT_DEFAULT_HTML_LIMITED_BOTS_SOURCE,
  isHtmlLimitedBot,
} from '../../../src/lib/seo/html-limited-bots';
import { USER_AGENTS, analyseHead } from '../../../scripts/check-head-metadata';

// GSC-SEO-001: Google only accepts rel=canonical in <head>
// (https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls).

const GOOGLE_SEARCH_UAS = [
  USER_AGENTS.googlebot,
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'Googlebot-Image/1.0',
  'Googlebot-News',
  'Googlebot-Video/1.0',
  'Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)',
  'Mozilla/5.0 (X11; Linux x86_64; Storebot-Google/1.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.88 Safari/537.36',
  'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
];
const BROWSER_UAS = [
  USER_AGENTS.browser,
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.7; rv:133.0) Gecko/20100101 Firefox/133.0',
  'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
];

describe('htmlLimitedBots (head metadata for crawlers)', () => {
  it('is set in next.config.ts', () => {
    expect(nextConfig.htmlLimitedBots).toBe(HTML_LIMITED_BOTS);
  });

  it("keeps Next's default list (overriding htmlLimitedBots replaces it)", () => {
    expect(NEXT_DEFAULT_HTML_LIMITED_BOTS_SOURCE).toBe(HTML_LIMITED_BOT_UA_RE.source);
  });

  it('matches Google Search crawlers, including plain Googlebot', () => {
    for (const ua of GOOGLE_SEARCH_UAS) expect(isHtmlLimitedBot(ua), ua).toBe(true);
  });

  it('does not match regular browsers, so visitors keep streaming metadata and the PPR shell', () => {
    for (const ua of BROWSER_UAS) expect(isHtmlLimitedBot(ua), ua).toBe(false);
    expect(isHtmlLimitedBot('')).toBe(false);
    expect(isHtmlLimitedBot(null)).toBe(false);
  });
});

describe('analyseHead', () => {
  const head =
    '<title>Raja vs Wydad</title><link rel="canonical" href="https://dimascore.ma/en/match/x-1"/>' +
    '<meta name="robots" content="index, follow"/><link rel="alternate" hreflang="fr" href="https://dimascore.ma/fr/match/x-1"/>';

  it('passes when metadata is in <head> and ignores SVG titles and scripts in <body>', () => {
    const r = analyseHead(
      `<html><head>${head}</head><body><svg><title>Logo</title></svg><script>"<title>x</title>"</script></body></html>`,
    );
    expect(r.pass).toBe(true);
    expect(r.head.canonical).toEqual(['https://dimascore.ma/en/match/x-1']);
    expect(r.head.hreflang).toEqual(['fr https://dimascore.ma/fr/match/x-1']);
  });

  it('fails when metadata is streamed into <body> (the GSC-SEO-001 defect)', () => {
    const r = analyseHead(
      `<html><head><meta charset="utf-8"/></head><body><div>x</div>${head}</body></html>`,
    );
    expect(r.pass).toBe(false);
    expect(r.body.canonical).toHaveLength(1);
    expect(r.problems).toContain('1 canonical tag(s) in <body>');
  });
});
