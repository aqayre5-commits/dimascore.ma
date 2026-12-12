import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { hubOgImage } from '@/lib/seo/hub-og-image';
import {
  countriesDirectoryPath,
  countryDirectoryPath,
  lionsAbroadPath,
} from '@/lib/seo/country-directory-url';
import { locales, defaultLocale, type Locale } from '@/lib/i18n/config';
import { BASE_URL } from '@/lib/constants/site';
import { COUNTRY_LABELS } from '@/lib/constants/country-slugs';
import { findEntryByCompetitionId } from '@/lib/constants/competitions-mega-menu';
import { SeoBreadcrumb } from '@/components/chrome/SeoBreadcrumb';
import { DirectoryFlag } from '@/components/directory/DirectoryFlag';
import { mcFont } from '@/components/match/centre/font';
import { JsonLd } from '@/components/seo/JsonLd';
import { CenterTabs } from '@/components/tournament/CenterTabs';
import { buildGraph, buildWebPage, buildFaqPage, buildBreadcrumbList } from '@/lib/seo/jsonld';
import {
  getLionsAbroadHubData,
  getLionsAbroadPilotEvidence,
  getLionsAbroadSeasonLeaders,
} from '@/lib/db/queries/lions-abroad';
import { LionsAbroadFixtures } from '@/components/lions-abroad/LionsAbroadFixtures';
import { LionsAbroadPerformances } from '@/components/lions-abroad/LionsAbroadPerformances';
import { LionsAbroadSeasonTable } from '@/components/lions-abroad/LionsAbroadSeasonTable';
import '@/components/lions-abroad/lions-abroad.css';

interface PageProps {
  params: Promise<{ locale: string }>;
}

const META: Record<Locale, { title: string; description: string }> = {
  fr: {
    title: "Lions à l'étranger — Marocains en club | DimaScore",
    description:
      "Matchs du jour, performances récentes et classement de la saison des joueurs marocains à l'étranger.",
  },
  en: {
    title: 'Lions Abroad — Moroccan players at foreign clubs | DimaScore',
    description:
      'Follow today’s fixtures, recent performances and season leaders for Moroccan footballers at clubs abroad.',
  },
  ar: {
    title: 'أسود الأطلس بالخارج — المحترفون المغاربة | ديماسكور',
    description:
      'تابع مباريات اليوم وأحدث أداء وترتيب المحترفين المغاربة في الأندية خارج المغرب هذا الموسم.',
  },
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const typed = locale as Locale;
  const meta = META[typed];
  const pageUrl = `${BASE_URL}${lionsAbroadPath(typed)}`;
  const languages: Record<string, string> = {};
  for (const loc of locales) languages[loc] = `${BASE_URL}${lionsAbroadPath(loc)}`;
  languages['x-default'] = `${BASE_URL}${lionsAbroadPath(defaultLocale)}`;
  const ogImage = hubOgImage('lions-abroad', locale, meta.title);
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: pageUrl, languages },
    robots: { index: true, follow: true },
    openGraph: {
      title: meta.title,
      description: meta.description,
      url: pageUrl,
      siteName: 'DimaScore',
      locale: typed === 'fr' ? 'fr_FR' : typed === 'ar' ? 'ar_MA' : 'en_US',
      type: 'website',
      images: ogImage.og,
    },
    twitter: {
      card: 'summary_large_image' as const,
      title: meta.title,
      description: meta.description,
      images: ogImage.twitter,
    },
  };
}

export default async function LionsAbroadPage({ params }: PageProps) {
  const { locale: requestedLocale } = await params;
  const locale = requestedLocale as Locale;
  setRequestLocale(locale);
  const [
    t,
    directory,
    nav,
    competitions,
    { fixtures, performances, observedAt },
    leaders,
    evidence,
  ] = await Promise.all([
    getTranslations({ locale, namespace: 'lionsAbroadPage' }),
    getTranslations({ locale, namespace: 'countryDirectory' }),
    getTranslations({ locale, namespace: 'nav' }),
    getTranslations({ locale, namespace: 'megaMenu' }),
    getLionsAbroadHubData(locale),
    getLionsAbroadSeasonLeaders(locale).catch(() => null),
    getLionsAbroadPilotEvidence().catch(() => []),
  ]);

  const morocco = COUNTRY_LABELS.maroc[locale];
  const pageUrl = `${BASE_URL}${lionsAbroadPath(locale)}`;
  const breadcrumbs = [
    { label: nav('football'), href: `/${locale}` },
    { label: directory('countries'), href: countriesDirectoryPath(locale) },
    { label: morocco, href: countryDirectoryPath(locale, 'MA') },
    { label: t('title') },
  ];
  const faqs = [
    { q: t('faq1q'), a: t('faq1a') },
    { q: t('faq2q'), a: t('faq2a') },
    { q: t('faq3q'), a: t('faq3a') },
  ];
  const performanceLabels = {
    empty: t('emptyPerformances'),
    goal: (count: number) => t('goalCount', { count }),
    assist: (count: number) => t('assistCount', { count }),
    minutes: (count: number) => t('minuteCount', { count }),
    cleanSheet: t('cleanSheet'),
  };
  const highlights = performances.filter(
    (row) => row.goals > 0 || row.assists > 0 || row.cleanSheet,
  );
  const latest = (highlights.length ? highlights : performances).slice(0, 2);

  const tabs = [
    {
      key: 'fixtures',
      hash: 'fixtures',
      label: t('fixtures'),
      content: (
        <div className="lions-overview">
          <section aria-labelledby="lions-fixtures-title">
            <div className="lions-section-head">
              <h2 id="lions-fixtures-title">{t('clubFixtures')}</h2>
              <span className="lions-muted">{t('moroccoTime')}</span>
            </div>
            <LionsAbroadFixtures
              fixtures={fixtures}
              observedAt={observedAt}
              locale={locale}
              competitionLabel={(id) => {
                const key = findEntryByCompetitionId(id)?.labelKey;
                return key && competitions.has(key) ? competitions(key) : undefined;
              }}
              labels={{
                live: t('liveStrip'),
                today: t('today'),
                emptyFixtures: t('emptyFixtures'),
                minutes: t('minutes'),
                goals: t('goals'),
                assists: t('assists'),
                rating: t('rating'),
              }}
            />
          </section>
          <aside aria-labelledby="lions-latest-title">
            <h2 id="lions-latest-title">{t('latestPerformances')}</h2>
            <LionsAbroadPerformances rows={latest} labels={performanceLabels} locale={locale} />
            {latest.length > 0 && (
              <a className="lions-action" href="#performances">
                {t('allPerformances')}
              </a>
            )}
          </aside>
        </div>
      ),
    },
    {
      key: 'performances',
      hash: 'performances',
      label: t('performances'),
      content: (
        <section className="lions-recent">
          <h2>{t('last7d')}</h2>
          <LionsAbroadPerformances rows={performances} labels={performanceLabels} locale={locale} />
        </section>
      ),
    },
    {
      key: 'season-leaders',
      hash: 'season-leaders',
      label: t('seasonTitle'),
      content: leaders?.length ? (
        <LionsAbroadSeasonTable
          rows={leaders}
          evidence={evidence}
          locale={locale}
          scope={t('seasonScope')}
          labels={{
            title: t('seasonTitle'),
            player: t('player'),
            appearances: t('appearances'),
            minutes: t('minutes'),
            goals: t('goals'),
            assists: t('assists'),
            rating: t('averageRating'),
            rankBy: t('rankBy'),
            contributions: t('contributions'),
            clubAppearance: t('clubAppearance'),
            moroccoAppearance: t('moroccoAppearance'),
          }}
        />
      ) : (
        <section>
          <h2>{t('seasonTitle')}</h2>
          <p className="lions-muted">{leaders ? t('emptySeason') : t('seasonUnavailable')}</p>
        </section>
      ),
    },
  ];

  return (
    <div className={`mc ${mcFont.variable}`}>
      <div className="mc-mainarea">
        <div className="pl pl-page lions-abroad">
          <SeoBreadcrumb segments={breadcrumbs} compact wrap emitJsonLd={false} />
          <header className="pl-identity lions-identity">
            <DirectoryFlag
              country={{ code: 'MA', name: morocco, flagUrl: null }}
              className="lions-flag"
              width={88}
              height={62}
            />
            <div>
              <h1>{t('title')}</h1>
              <p className="byline">{t('subtitle')}</p>
            </div>
          </header>

          <CenterTabs tabs={tabs} competitionStyle />

          <details className="lions-faq">
            <summary>{t('faqTitle')}</summary>
            <dl>
              {faqs.map(({ q, a }) => (
                <div key={q}>
                  <dt>{q}</dt>
                  <dd>{a}</dd>
                </div>
              ))}
            </dl>
          </details>

          <JsonLd
            graph={buildGraph(
              buildWebPage({
                url: pageUrl,
                name: t('title'),
                locale,
                baseUrl: BASE_URL,
                hasBreadcrumb: true,
              }),
              buildFaqPage(
                faqs.map(({ q, a }) => ({ question: q, answer: a })),
                pageUrl,
              ),
              buildBreadcrumbList(breadcrumbs, pageUrl, BASE_URL),
            )}
          />
        </div>
      </div>
    </div>
  );
}
