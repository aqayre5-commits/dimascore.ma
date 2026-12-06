import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { routing } from '@/lib/i18n/routing';
import { isRtl } from '@/lib/i18n/config';

describe('locale routing', () => {
  it('does not negotiate the locale from Accept-Language, and Arabic is the default', () => {
    expect(routing.localeDetection).toBe(false);
    expect(routing.defaultLocale).toBe('ar');
    expect(routing.locales).toEqual(['fr', 'en', 'ar']);
  });

  it('uses page metadata as the sole source of language alternates', () => {
    expect(routing.alternateLinks).toBe(false);
    const layout = readFileSync('src/app/[locale]/layout.tsx', 'utf8');
    expect(layout).not.toContain('alternates:');
  });
});

describe('arabic document direction', () => {
  it('sets lang and dir on the locale document, rtl only for Arabic', () => {
    expect(isRtl('ar')).toBe(true);
    expect(isRtl('fr')).toBe(false);
    expect(isRtl('en')).toBe(false);
    const layout = readFileSync('src/app/[locale]/layout.tsx', 'utf8');
    expect(layout).toContain('lang={locale}');
    expect(layout).toContain('dir={dir}');
    expect(layout).toContain("isRtl(typedLocale) ? 'rtl' : 'ltr'");
  });
});

describe('root redirect wiring', () => {
  it('sends fresh visits to the default with a 308 and honors a saved locale', () => {
    const middleware = readFileSync('src/middleware.ts', 'utf8');
    expect(middleware).toContain("pathname === '/'");
    expect(middleware).toContain('NextResponse.redirect(url, preferred ? 307 : 308)');
    expect(middleware).toContain('routing.defaultLocale');
  });
});
