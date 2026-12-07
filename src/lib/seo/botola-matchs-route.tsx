import type { Metadata } from 'next';
import { hubOgImage } from '@/lib/seo/hub-og-image';
import { permanentRedirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { type Locale } from '@/lib/i18n/config';
import { BASE_URL } from '@/lib/constants/site';
import { renderBotolaLeagueSection } from '@/lib/competitions/render-botola-league-section';
import {
  MATCHWEEK_QUERY_PARAM,
  type MatchweekQuery,
  parseMatchweekQueryValue,
} from '@/lib/competitions/matchweek-query';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import {
  BOTOLA_MATCHS_SLUGS,
  botolaMatchsPath,
  botolaMatchsHreflang,
  botolaMatchsEmbedHash,
  botolaMatchsEmbedHashAliases,
} from '@/lib/seo/botola-matchs';

const OG_LOCALE: Record<Locale, string> = { fr: 'fr_FR', en: 'en_US', ar: 'ar_MA' };

export async function generateBotolaMatchsMetadata(locale: string): Promise<Metadata> {
  const typed = locale as Locale;
  const t = await getTranslations({ locale, namespace: 'botolaMatchs' });
  const pageUrl = `${BASE_URL}${botolaMatchsPath(typed)}`;
  const languages = botolaMatchsHreflang(BASE_URL);

  const ogImage = hubOgImage('botola-matchs', locale, t('metaTitle'));

  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    alternates: { canonical: pageUrl, languages },
    robots: { index: true, follow: true },
    openGraph: {
      title: t('metaTitle'),
      description: t('metaDescription'),
      url: pageUrl,
      siteName: 'DimaScore',
      locale: OG_LOCALE[typed],
      type: 'website',
      images: ogImage.og,
    },
    twitter: {
      card: 'summary_large_image' as const,
      title: t('metaTitle'),
      description: t('metaDescription'),
      images: ogImage.twitter,
    },
  };
}

export async function renderBotolaMatchsRoute(
  locale: string,
  routeSlug: string,
  searchParams: Promise<MatchweekQuery>,
) {
  const typed = locale as Locale;
  const canonicalSlug = BOTOLA_MATCHS_SLUGS[typed];
  if (canonicalSlug && canonicalSlug !== routeSlug) {
    permanentRedirect(botolaMatchsPath(typed));
  }
  setRequestLocale(locale);
  const selectedMatchweek = parseMatchweekQueryValue((await searchParams)[MATCHWEEK_QUERY_PARAM]);
  return renderBotolaLeagueSection(
    LEAGUE_IDS.BOTOLA_PRO_1,
    typed,
    'fixtures',
    [botolaMatchsEmbedHash(typed), ...botolaMatchsEmbedHashAliases(typed)],
    selectedMatchweek,
  );
}
