import type { Metadata } from 'next';
import { botolaSectionContent } from '@/lib/competitions/botola-page-content';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { hubOgImage } from '@/lib/seo/hub-og-image';
import { permanentRedirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { type Locale } from '@/lib/i18n/config';
import { BASE_URL } from '@/lib/constants/site';
import { renderBotolaLeagueSection } from '@/lib/competitions/render-botola-league-section';
import {
  BOTOLA_CLASSEMENT_SLUGS,
  botolaClassementPath,
  botolaClassementHreflang,
  BOTOLA_PRO_COMPETITION_ID,
  botolaClassementTableHash,
  botolaClassementTableHashAliases,
} from '@/lib/seo/botola-classement';

const OG_LOCALE: Record<Locale, string> = { fr: 'fr_FR', en: 'en_US', ar: 'ar_MA' };

export async function generateBotolaClassementMetadata(locale: string): Promise<Metadata> {
  const typed = locale as Locale;
  const t = await getTranslations({ locale, namespace: 'botolaClassement' });
  const pageUrl = `${BASE_URL}${botolaClassementPath(typed)}`;
  const languages = botolaClassementHreflang(BASE_URL);

  const season =
    typed === 'ar' ? await resolveCompetitionSeason(BOTOLA_PRO_COMPETITION_ID, null) : null;
  const description =
    season?.seasonYear == null
      ? t('metaDescription')
      : (botolaSectionContent(typed, 'standings', formatSeasonLabel(season.seasonYear))
          ?.description ?? t('metaDescription'));
  const ogImage = hubOgImage('botola-classement', locale, t('metaTitle'));

  return {
    title: t('metaTitle'),
    description,
    alternates: { canonical: pageUrl, languages },
    robots: { index: true, follow: true },
    openGraph: {
      title: t('metaTitle'),
      description,
      url: pageUrl,
      siteName: 'DimaScore',
      locale: OG_LOCALE[typed],
      type: 'website',
      images: ogImage.og,
    },
    twitter: {
      card: 'summary_large_image' as const,
      title: t('metaTitle'),
      description,
      images: ogImage.twitter,
    },
  };
}

export async function renderBotolaClassementRoute(locale: string, routeSlug: string) {
  const typed = locale as Locale;
  const canonicalSlug = BOTOLA_CLASSEMENT_SLUGS[typed];
  if (canonicalSlug && canonicalSlug !== routeSlug) {
    permanentRedirect(botolaClassementPath(typed));
  }
  setRequestLocale(locale);
  return renderBotolaLeagueSection(BOTOLA_PRO_COMPETITION_ID, typed, 'standings', [
    botolaClassementTableHash(typed),
    ...botolaClassementTableHashAliases(typed),
  ]);
}
