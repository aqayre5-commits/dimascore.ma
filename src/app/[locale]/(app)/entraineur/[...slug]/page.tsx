import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound, permanentRedirect } from 'next/navigation';
import { parseTrailingId } from '@/lib/seo/entity-slug';
import { coachSlug, personHref } from '@/lib/seo/person-paths';
import { locales, defaultLocale, type Locale } from '@/lib/i18n/config';
import { BASE_URL } from '@/lib/constants/site';
import { DEFAULT_SHARE_IMAGE } from '@/lib/seo/default-share-image';
import { SeoBreadcrumb, type BreadcrumbSegment } from '@/components/chrome/SeoBreadcrumb';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildGraph, buildWebPage, buildPerson, buildBreadcrumbList } from '@/lib/seo/jsonld';
import { getLocalizedCountryName } from '@/lib/constants/country-names-i18n';
import { CoachPageHeader } from '@/components/coach/CoachPageHeader';
import { CoachCareerTable } from '@/components/coach/CoachCareerTable';
import { db } from '@/lib/db/client';
import { getCoachById } from '@/lib/db/queries/coach';
import { teamLabel } from '@/lib/i18n/localized-names';

interface PageProps {
  params: Promise<{ locale: string; slug: string[] }>;
}

// ── Metadata ──

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, slug: rawSlug } = await params;
  const lastSegment = rawSlug.map(decodeURIComponent).pop() ?? '';
  const coachId = parseTrailingId(lastSegment);

  // Unknown coach → noindex (thin/fake entity URLs stay out of the index; body still notFound()s
  // for the branded 404 UI — a true 404 status isn't reachable under cacheComponents here).
  if (!coachId) return { title: 'Coach | DimaScore', robots: { index: false, follow: false } };

  const coach = await getCoachById(db, coachId);
  if (!coach) return { title: 'Coach | DimaScore', robots: { index: false, follow: false } };

  const displayName =
    coach.firstname && coach.lastname ? `${coach.firstname} ${coach.lastname}` : coach.name;
  const t = await getTranslations({ locale, namespace: 'coachPage' });

  const title = `${displayName} — ${t('manager')} | DimaScore`;
  const description = `${displayName} — ${t('careerHistory')}.`;
  // Canonical uses the computed canonical slug (slugify(name)-id), not the requested one, so a
  // soft-rendered variant still declares the true URL (matches the self-heal redirect target).
  const slugPath = coachSlug(coach.name, coachId);
  const canonical = `${BASE_URL}${personHref(locale, 'coach', slugPath)}`;

  return {
    title,
    description,
    alternates: {
      canonical,
      languages: {
        ...Object.fromEntries(
          locales.map((l) => [l, `${BASE_URL}${personHref(l, 'coach', slugPath)}`]),
        ),
        'x-default': `${BASE_URL}${personHref(defaultLocale, 'coach', slugPath)}`,
      },
    },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: 'DimaScore',
      locale: locale === 'ar' ? 'ar_MA' : locale === 'fr' ? 'fr_MA' : 'en_US',
      type: 'profile',
      images: [DEFAULT_SHARE_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

// ── Page ──

export default async function CoachPage({ params }: PageProps) {
  const { locale, slug: rawSlug } = await params;
  const typedLocale = locale as Locale;
  const lastSegment = rawSlug.map(decodeURIComponent).pop() ?? '';
  const coachId = parseTrailingId(lastSegment);

  if (!coachId) notFound();

  const coach = await getCoachById(db, coachId);
  if (!coach) notFound();
  // Coaches have no stored slug; the canonical name-part is slugify(name). 301 any variant so the
  // ID-resolved page doesn't serve duplicate URLs (matches the link format in TeamPageHeader).
  const canonicalSlug = coachSlug(coach.name, coachId);
  if (canonicalSlug !== lastSegment) {
    permanentRedirect(personHref(locale, 'coach', canonicalSlug));
  }

  const pageUrl = `${BASE_URL}${personHref(typedLocale, 'coach', canonicalSlug)}`;
  const tBc = await getTranslations({ locale, namespace: 'breadcrumb' });
  const displayName =
    coach.firstname && coach.lastname ? `${coach.firstname} ${coach.lastname}` : coach.name;

  const nationality = getLocalizedCountryName(coach.nationalityCode, locale);
  const breadcrumbs: BreadcrumbSegment[] = [
    { label: tBc('football'), href: `/${locale}` },
    ...(nationality ? [{ label: nationality }] : []),
    { label: displayName },
  ];

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-4 px-4 py-4">
      <SeoBreadcrumb segments={breadcrumbs} compact emitJsonLd={false} />
      <JsonLd
        graph={buildGraph(
          buildWebPage({
            url: pageUrl,
            name: displayName,
            locale: typedLocale,
            baseUrl: BASE_URL,
            hasBreadcrumb: true,
            primaryImage: coach.photoUrl,
          }),
          buildPerson({
            url: pageUrl,
            name: displayName,
            nationality,
            image: coach.photoUrl,
            affiliation: coach.currentTeam ? teamLabel(coach.currentTeam, typedLocale) : null,
          }),
          buildBreadcrumbList(breadcrumbs, pageUrl, BASE_URL),
        )}
      />
      <CoachPageHeader coach={coach} locale={typedLocale} />
      <CoachCareerTable career={coach.career} />
    </div>
  );
}
