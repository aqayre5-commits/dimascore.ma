import type { Metadata, Viewport } from 'next';
import { latinFontStyle } from './latin-font';
import { setRequestLocale } from 'next-intl/server';
import { requireLocale } from '@/lib/i18n/require-locale';
import { locales, isRtl } from '@/lib/i18n/config';
import type { Locale } from '@/lib/i18n/config';
import { BASE_URL } from '@/lib/constants/site';
import { JsonLd } from '@/components/seo/JsonLd';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';
import { buildGraph, buildOrganization, buildWebSite } from '@/lib/seo/jsonld';

// iDeen's regular Arabic face. The browser synthesizes emphasis from this one file.
const arabicFont = '/fonts/noto-kufi-arabic/notokufiarabic-400.woff2';
const arabicCoreFont = '/fonts/noto-kufi-arabic/notokufiarabic-400-core.woff2';
const arabicFontStyle = `
  @font-face {
    font-family: "Noto Kufi Arabic Core";
    src: url("${arabicCoreFont}") format("woff2");
    font-style: normal;
    font-weight: 400;
    font-display: swap;
    unicode-range: U+0020, U+00A0, U+0600-06FF, U+200C-200E, U+2010-2011, U+204F, U+2E41;
  }
  @font-face {
    font-family: "Noto Kufi Arabic";
    src: url("${arabicFont}") format("woff2");
    font-style: normal;
    font-weight: 400;
    font-display: swap;
    unicode-range: U+0750-077F, U+0870-08FF, U+FB50-FDFF, U+FE70-FEFC;
  }
  html {
    --font-arabic-faces: "Noto Kufi Arabic Core", "Noto Kufi Arabic";
    --font-noto-kufi-arabic: var(--font-arabic-faces), system-ui, sans-serif;
  }
`;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

const baseUrl = BASE_URL;

// Enables env(safe-area-inset-*) on notched devices and sets the mobile
// status-bar tint. viewport-fit=cover is required for the safe-area insets
// used by the fixed bottom tab bar and full-screen modals.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  // Default (no saved theme) matches the dark `--surface`. The head theme
  // script updates the live meta to #fff when atlas-theme is light.
  themeColor: '#131817',
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const locale = requireLocale((await params).locale);

  return {
    metadataBase: new URL(baseUrl),
    title: 'DimaScore',
    description:
      locale === 'ar'
        ? 'نتائج كرة القدم مباشرة — المغرب والعالم'
        : locale === 'en'
          ? 'Live football scores — Morocco and the world'
          : 'Scores de football en direct — le Maroc et le monde',
    icons: {
      icon: [
        { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
        { url: '/icon-512.png', type: 'image/png', sizes: '512x512' },
      ],
      apple: [{ url: '/apple-touch-icon.png', type: 'image/png', sizes: '180x180' }],
    },
    manifest: '/manifest.webmanifest',
    openGraph: {
      type: 'website',
      siteName: 'DimaScore',
      url: `${baseUrl}/${locale}`,
      images: [DEFAULT_SHARE_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      title: 'DimaScore',
    },
  };
}

const themeScript = `
  (function() {
    try {
      var light = localStorage.getItem('atlas-theme') === 'light';
      var root = document.documentElement;
      if (light) root.dataset.theme = 'light';
      root.style.colorScheme = light ? 'light' : 'dark';
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', light ? '#fff' : '#131817');
    } catch (e) { /* localStorage unavailable in SSR/privacy mode */ }
  })();
`;

/* Critical pre-CSS paint: same values as html/--surface, so a full load does
   not flash the old Midnight Pitch canvas (#0d1117 / #f3f6f9). The theme
   script above runs first and sets data-theme when the saved theme is light. */
const themeBootStyle = `
  html,body{background-color:#131817;color-scheme:dark}
  html[data-theme='light'],html[data-theme='light'] body{background-color:#fff;color-scheme:light}
`;

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const locale = requireLocale((await params).locale);

  setRequestLocale(locale);

  const typedLocale: Locale = locale;
  const dir = isRtl(typedLocale) ? 'rtl' : 'ltr';
  const fontClass =
    typedLocale === 'ar'
      ? 'font-[family-name:var(--font-arabic)]'
      : 'font-[family-name:var(--font-ibm-plex-sans)]';

  return (
    <html lang={locale} dir={dir} className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <style dangerouslySetInnerHTML={{ __html: themeBootStyle }} />
        {typedLocale === 'ar' && (
          <>
            <link
              rel="preload"
              href={arabicCoreFont}
              as="font"
              type="font/woff2"
              crossOrigin="anonymous"
            />
            <style dangerouslySetInnerHTML={{ __html: arabicFontStyle }} />
          </>
        )}
        {typedLocale !== 'ar' && <style dangerouslySetInnerHTML={{ __html: latinFontStyle }} />}
        <link rel="preconnect" href="https://media.api-sports.io" />
        <link rel="dns-prefetch" href="https://media.api-sports.io" />
      </head>
      <body
        className={`${fontClass} flex min-h-full flex-col pb-[calc(3.5rem+env(safe-area-inset-bottom))] text-text-primary md:pb-0`}
      >
        <JsonLd graph={buildGraph(buildOrganization(baseUrl), buildWebSite(baseUrl))} />
        {children}
      </body>
    </html>
  );
}
