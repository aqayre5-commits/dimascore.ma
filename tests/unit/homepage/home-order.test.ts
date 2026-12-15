import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const PAGE = read('src/components/home/HomeRoute.tsx');

describe('home page order (DOM order = visual order)', () => {
  const VIEW = read('src/components/home/HomePage.tsx');
  const inView = (needle: string) => {
    const i = VIEW.indexOf(needle);
    expect(i, `${needle} missing from HomePage.tsx`).toBeGreaterThan(-1);
    return i;
  };

  it('renders the redesigned Home under the shared navigation shell', () => {
    expect(PAGE).toContain('<HomeView');
    expect(PAGE).not.toContain('<CompetitionRail');
    const shell = read('src/components/providers/AppShell.tsx');
    expect(shell).toMatch(/<aside[^>]*data-site-rail[\s\S]*<SiteRail[^>]*\/>[\s\S]*<main/);
  });

  it('reads: H1, featured match, coming up, matches, live standings', () => {
    const order = [
      '<h1',
      'className="feature"',
      'className="soon"',
      'className="matches"',
      'className="standings"',
    ].map(inView);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('the page is laid out by DOM order and grid areas, not by CSS order', () => {
    const css = read('src/components/home/home-page.css');
    expect(css).not.toMatch(/\border\s*:/);
    expect(VIEW).not.toMatch(/flex-col-reverse|flex-row-reverse/);
  });
});
