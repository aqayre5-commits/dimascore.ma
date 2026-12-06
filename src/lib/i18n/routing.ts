import { defineRouting } from 'next-intl/routing';
import { locales, defaultLocale } from './config';

export const routing = defineRouting({
  locales,
  defaultLocale,
  // Never 307 `/` (or any other path) from Accept-Language. Crawlers must get one
  // stable response. Middleware reads only an explicitly saved preference on bare `/`.
  localeDetection: false,
  localeCookie: false,
  // The pages publish reciprocal alternates using the canonical localized slugs.
  alternateLinks: false,
});
