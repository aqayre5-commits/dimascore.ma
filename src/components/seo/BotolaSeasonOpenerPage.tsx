import { countryDirectoryPath } from '@/lib/seo/country-directory-url';
import Link from 'next/link';
import { botolaPublicPath } from '@/lib/seo/botola-public-routes';
import { botolaCalendarPath, isBotolaArchiveCalendarYear } from '@/lib/seo/botola-calendar-urls';
import { botolaRoundPath } from '@/lib/seo/botola-round-urls';
import { botolaPageContent, botolaRoundStageLabel } from '@/lib/competitions/botola-page-content';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { notFound } from 'next/navigation';
import { buildMatchweekOptions } from '@/lib/competitions/template-model';
import { cacheLife } from 'next/cache';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';
import { db } from '@/lib/db/client';
import { getLeagueRounds, getLeagueFixtures } from '@/lib/db/queries/league';
import { SeoBreadcrumb } from '@/components/chrome/SeoBreadcrumb';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildBotolaLeague, buildGraph, buildWebPage, buildBreadcrumbList } from '@/lib/seo/jsonld';
import { BASE_URL } from '@/lib/constants/site';
import {
  BOTOLA_SEASON_OPENER_YEAR,
  BOTOLA_SEASON_OPENER_COMPETITION_ID,
} from '@/lib/seo/botola-season-opener';

async function getCachedBotolaProgramme(year: number) {
  'use cache';
  cacheLife('minutes');
  return Promise.all([
    getLeagueRounds(db, BOTOLA_SEASON_OPENER_COMPETITION_ID, year),
    getLeagueFixtures(db, BOTOLA_SEASON_OPENER_COMPETITION_ID, year),
  ]);
}

async function getPublishedProgramme(locale: Locale, year: number) {
  const [tLeague, season, [storedRounds, fixtures]] = await Promise.all([
    getTranslations({ locale, namespace: 'leaguePage' }),
    resolveCompetitionSeason(BOTOLA_SEASON_OPENER_COMPETITION_ID, year),
    getCachedBotolaProgramme(year),
  ]);
  const rounds = storedRounds.filter(({ roundNumber }) => roundNumber > 0);
  const editionSuffix = season.currentSeasonYear === year ? '' : `/${year}`;
  const edition = botolaPublicPath(locale, editionSuffix);
  const dates = new Map(
    buildMatchweekOptions(
      fixtures.filter((fixture) => fixture.statusCode !== 'TBD'),
      rounds,
      locale,
      (n) => tLeague('roundNumber', { n }),
    ).map((round) => [round.roundNumber, round.rangeLabel]),
  );
  const archiveCalendars = season.seasons.filter(
    ({ year: archiveYear, fixtureCount }) => isBotolaArchiveCalendarYear(archiveYear) && fixtureCount > 0,
  );
  return { edition, editionSuffix, dates, rounds, tLeague, archiveCalendars };
}

export async function BotolaSeasonOpenerPage({
  locale,
  year = BOTOLA_SEASON_OPENER_YEAR,
}: {
  locale: Locale;
  year?: number;
}) {
  const isOpener = year === BOTOLA_SEASON_OPENER_YEAR;
  const season = formatSeasonLabel(year);
  const [t, programme] = await Promise.all([
    getTranslations({ locale, namespace: 'botolaSeasonOpener' }),
    getPublishedProgramme(locale, year),
  ]);
  if (!isOpener && programme.rounds.length === 0) notFound();

  const labels = botolaPageContent(locale);
  const heading = isOpener ? t('h1') : t('archiveTitle', { season });
  const calendarUrl = new URL(botolaCalendarPath(locale, year), BASE_URL).href;
  const leagueEntity = buildBotolaLeague(BASE_URL, locale, t('linkBotola'));
  const fixturesHref = botolaPublicPath(locale, `${programme.editionSuffix}/fixtures`);
  const standingsHref = botolaPublicPath(locale, `${programme.editionSuffix}/standings`);
  const breadcrumbs = [
    { label: 'DimaScore', href: `/${locale}` },
    { label: t('linkMaroc'), href: countryDirectoryPath(locale, 'MA') },
    { label: t('linkBotola'), href: programme.edition },
    { label: isOpener ? t('breadcrumb') : t('archiveBreadcrumb', { season }) },
  ];

  return (
    <div className="mx-auto w-full max-w-[800px] px-4 py-6">
      <SeoBreadcrumb segments={breadcrumbs} compact emitJsonLd={false} />
      <h1 className="mt-2 text-2xl font-medium text-text-primary">{heading}</h1>
      <p className="mt-2 text-sm leading-relaxed text-text-secondary">
        {isOpener ? t('lead') : t('archiveDescription', { season })}
      </p>

      <section className="mt-6">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-medium text-text-primary">{t('fixturesTitle')}</h2>
          <Link
            href={fixturesHref}
            className="text-sm text-text-primary underline"
            prefetch={false}
          >
            {t('ctaFixtures')}
          </Link>
        </div>
        {programme.rounds.length > 0 ? (
          <ul className="divide-y divide-border-subtle border-y border-border-subtle">
            {programme.rounds.map(({ roundNumber }) => {
              const label =
                botolaRoundStageLabel(BOTOLA_SEASON_OPENER_COMPETITION_ID, year, roundNumber, locale) ??
                programme.tLeague('roundNumber', { n: roundNumber });
              return (
                <li key={roundNumber}>
                  <Link
                    href={botolaRoundPath(locale, roundNumber, year)}
                    prefetch={false}
                    className="flex min-h-11 flex-wrap items-center gap-x-3 px-2 py-1 text-sm font-medium hover:underline"
                  >
                    <span>{label}</span>
                    <bdi className="font-normal text-text-secondary">
                      {programme.dates.get(roundNumber) || labels.roundDatesPending}
                    </bdi>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-3 text-sm text-text-secondary">{t('fixturesEmpty')}</p>
        )}
      </section>

      {isOpener && programme.archiveCalendars.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-medium text-text-primary">{t('archiveCalendars')}</h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {programme.archiveCalendars.map(({ year: archiveYear }) => (
              <li key={archiveYear}>
                <Link
                  href={botolaCalendarPath(locale, archiveYear)}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center text-sm underline"
                >
                  <bdi>{formatSeasonLabel(archiveYear)}</bdi>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <h2 className="text-lg font-medium text-text-primary">{t('standingsTitle')}</h2>
        <Link
          href={standingsHref}
          prefetch={false}
          className="inline-flex min-h-11 items-center text-sm underline"
        >
          {t('ctaStandings')}
        </Link>
      </section>

      {isOpener && (
        <section className="mt-6">
          <h2 className="text-lg font-medium text-text-primary">{t('startDateTitle')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary">{t('startDateBody')}</p>
        </section>
      )}

      <JsonLd
        graph={buildGraph(
          buildWebPage({
            url: calendarUrl,
            name: heading,
            locale,
            baseUrl: BASE_URL,
            hasBreadcrumb: true,
            about: { '@id': leagueEntity['@id'] },
          }),
          leagueEntity,
          buildBreadcrumbList(breadcrumbs, calendarUrl, BASE_URL),
        )}
      />
    </div>
  );
}
