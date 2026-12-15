/**
 * GSC-SEO-001 head-placement check. Fetches pages with a crawler user agent and asserts that the
 * title, rel=canonical, meta robots and hreflang alternates sit inside <head> and are not repeated
 * in <body>. Google only accepts rel=canonical in <head>
 * (https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls).
 *
 * Usage: pnpm tsx scripts/check-head-metadata.ts --base https://preview.example [--ua googlebot|browser] /en/path ...
 * Prints one JSON line per URL and exits 1 if any URL fails.
 */

export type HeadTags = {
  title: string[];
  canonical: string[];
  robots: string[];
  hreflang: string[];
};

export type HeadReport = {
  hasHeadClose: boolean;
  head: HeadTags;
  body: HeadTags;
  pass: boolean;
  problems: string[];
};

const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return m ? (m[2] ?? m[3] ?? '') : null;
};

function collect(html: string): HeadTags {
  // SVG <title> (icon labels) and script/style text are not document metadata.
  const clean = html
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');
  const out: HeadTags = { title: [], canonical: [], robots: [], hreflang: [] };
  for (const m of clean.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/gi)) out.title.push(m[1]);
  for (const m of clean.matchAll(/<link\b[^>]*>/gi)) {
    const rel = (attr(m[0], 'rel') ?? '').toLowerCase();
    if (rel === 'canonical') out.canonical.push(attr(m[0], 'href') ?? '');
    if (rel === 'alternate' && attr(m[0], 'hreflang') !== null)
      out.hreflang.push(`${attr(m[0], 'hreflang')} ${attr(m[0], 'href')}`);
  }
  for (const m of clean.matchAll(/<meta\b[^>]*>/gi)) {
    const name = (attr(m[0], 'name') ?? '').toLowerCase();
    if (name === 'robots' || name === 'googlebot')
      out.robots.push(`${name}: ${attr(m[0], 'content')}`);
  }
  return out;
}

export function analyseHead(html: string): HeadReport {
  const idx = html.search(/<\/head\s*>/i);
  const hasHeadClose = idx >= 0;
  const head = collect(hasHeadClose ? html.slice(0, idx) : '');
  const body = collect(hasHeadClose ? html.slice(idx) : html);
  const problems: string[] = [];
  if (!hasHeadClose) problems.push('no </head>');
  if (head.title.length !== 1) problems.push(`head has ${head.title.length} <title>`);
  if (head.canonical.length > 1) problems.push('head has more than one canonical');
  for (const k of ['title', 'canonical', 'robots', 'hreflang'] as const)
    if (body[k].length) problems.push(`${body[k].length} ${k} tag(s) in <body>`);
  return { hasHeadClose, head, body, pass: problems.length === 0, problems };
}

export const USER_AGENTS = {
  googlebot:
    'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  browser:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
} as const;

async function main(argv: string[]) {
  let base = '';
  let ua: keyof typeof USER_AGENTS = 'googlebot';
  const paths: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--base') base = argv[++i];
    else if (argv[i] === '--ua') ua = argv[++i] as keyof typeof USER_AGENTS;
    else paths.push(argv[i]);
  }
  let failed = 0;
  for (const p of paths) {
    const res = await fetch(new URL(p, base), {
      headers: { 'user-agent': USER_AGENTS[ua] },
      redirect: 'manual',
    });
    const report = analyseHead(await res.text());
    if (res.status !== 200 || !report.pass) failed++;
    console.log(JSON.stringify({ path: p, status: res.status, ua, ...report }));
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1]?.endsWith('check-head-metadata.ts')) void main(process.argv.slice(2));
