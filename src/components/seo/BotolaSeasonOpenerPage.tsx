import { countryDirectoryPath } from '@/lib/seo/country-directory-url';
import Link from 'next/link';
import { botolaPublicPath } from '@/lib/seo/botola-public-routes';
import { botolaRoundPath } from '@/lib/seo/botola-round-urls';
import { hasCompetitionCalendarData } from '@/lib/seo/competition-calendar-data';
import { botolaPageContent } from '@/lib/competitions/botola-page-content';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { buildMatchweekOptions } from '@/lib/competitions/template-model';
import { cacheLife } from 'next/cache';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';
import { db } from '@/lib/db/client';
import { getLeagueRounds, getLeagueFixtures } from '@/lib/db/queries/league';
import { SeoBreadcrumb } from '@/components/chrome/SeoBreadcrumb';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildBotolaCoverage,
  buildBotolaLeague,
  buildGraph,
  buildWebPage,
  buildBreadcrumbList,
} from '@/lib/seo/jsonld';
import { BASE_URL } from '@/lib/constants/site';
import {
  BOTOLA_SEASON_OPENER_YEAR,
  BOTOLA_SEASON_OPENER_COMPETITION_ID,
  botolaSeasonOpenerPath,
} from '@/lib/seo/botola-season-opener';

export async function BotolaSeasonOpenerPage({ locale }: { locale: Locale }) {
  return <BotolaProgramme locale={locale} />;
}

async function getCachedBotolaProgramme() {
  'use cache';
  cacheLife('minutes');
  return Promise.all([
    getLeagueRounds(db, BOTOLA_SEASON_OPENER_COMPETITION_ID, BOTOLA_SEASON_OPENER_YEAR),
    getLeagueFixtures(db, BOTOLA_SEASON_OPENER_COMPETITION_ID, BOTOLA_SEASON_OPENER_YEAR),
  ]);
}

async function getPublishedProgramme(locale: Locale) {
  const [tLeague, season, [rounds, fixtures]] = await Promise.all([
    getTranslations({ locale, namespace: 'leaguePage' }),
    resolveCompetitionSeason(BOTOLA_SEASON_OPENER_COMPETITION_ID, BOTOLA_SEASON_OPENER_YEAR),
    getCachedBotolaProgramme(),
  ]);
  const editionSuffix =
    season.currentSeasonYear === BOTOLA_SEASON_OPENER_YEAR ? '' : `/${BOTOLA_SEASON_OPENER_YEAR}`;
  const edition = botolaPublicPath(locale, editionSuffix);
  const dates = new Map(
    buildMatchweekOptions(
      fixtures.filter((fixture) => fixture.statusCode !== 'TBD'),
      rounds,
      locale,
      (n) => tLeague('roundNumber', { n }),
    ).map((round) => [round.roundNumber, round.rangeLabel]),
  );
  const archiveYears = season.seasons
    .filter(({ year, fixtureCount }) => year < BOTOLA_SEASON_OPENER_YEAR && fixtureCount > 0)
    .map(({ year }) => year);
  const archiveCoverage = await Promise.allSettled(
    archiveYears.map(async (year) => ({
      year,
      available: await hasCompetitionCalendarData(BOTOLA_SEASON_OPENER_COMPETITION_ID, year),
    })),
  );
  const archiveCalendars = archiveCoverage.flatMap((coverage) =>
    coverage.status === 'fulfilled' && coverage.value.available ? [coverage.value.year] : [],
  );
  return { edition, editionSuffix, dates, rounds, tLeague, archiveCalendars };
}

async function BotolaProgramme({ locale }: { locale: Locale }) {
  const [t, programme] = await Promise.all([
    getTranslations({ locale, namespace: 'botolaSeasonOpener' }),
    getPublishedProgramme(locale),
  ]);
  const labels = botolaPageContent(locale);
  const calendarUrl = new URL(botolaSeasonOpenerPath(locale), BASE_URL).href;
  const leagueEntity = buildBotolaLeague(BASE_URL, locale, t('linkBotola'));
  const coverage = buildBotolaCoverage({
    baseUrl: BASE_URL,
    locale,
    leagueName: t('linkBotola'),
    seasonYear: BOTOLA_SEASON_OPENER_YEAR,
    editionHref: programme.edition,
  });
  const fixturesHref = botolaPublicPath(locale, `${programme.editionSuffix}/fixtures`);
  const standingsHref = botolaPublicPath(locale, `${programme.editionSuffix}/standings`);
  const breadcrumbs = [
    { label: 'DimaScore', href: `/${locale}` },
    { label: t('linkMaroc'), href: countryDirectoryPath(locale, 'MA') },
    { label: t('linkBotola'), href: programme.edition },
    { label: t('breadcrumb') },
  ];

  return (
    <div className="mx-auto w-full max-w-[800px] px-4 py-6">
      <SeoBreadcrumb segments={breadcrumbs} compact emitJsonLd={false} />
      <h1 className="mt-2 text-2xl font-medium text-text-primary">{t('h1')}</h1>
      <p className="mt-2 text-sm leading-relaxed text-text-secondary">{t('lead')}</p>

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
              const label = programme.tLeague('roundNumber', { n: roundNumber });
              return (
                <li key={roundNumber}>
                  <Link
                    href={botolaRoundPath(locale, roundNumber, BOTOLA_SEASON_OPENER_YEAR)}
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

      {programme.archiveCalendars.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-medium text-text-primary">{t('archiveCalendars')}</h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {programme.archiveCalendars.map((year) => (
              <li key={year}>
                <Link
                  href={botolaPublicPath(locale, `/${year}/calendar`)}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center text-sm underline"
                >
                  <bdi>{formatSeasonLabel(year)}</bdi>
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

      <section className="mt-6">
        <h2 className="text-lg font-medium text-text-primary">{t('startDateTitle')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">{t('startDateBody')}</p>
      </section>

      <JsonLd
        graph={buildGraph(
          buildWebPage({
            url: calendarUrl,
            name: t('h1'),
            locale,
            baseUrl: BASE_URL,
            type: 'CollectionPage',
            hasBreadcrumb: true,
            collectionId: coverage.collectionId,
            about: { '@id': leagueEntity['@id'] },
          }),
          leagueEntity,
          coverage.season,
          buildBreadcrumbList(breadcrumbs, calendarUrl, BASE_URL),
        )}
      />
    </div>
  );
}
