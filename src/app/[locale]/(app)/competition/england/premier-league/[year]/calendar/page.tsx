import { cacheLife } from 'next/cache';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { and, eq, gt } from 'drizzle-orm';
import { SeoBreadcrumb } from '@/components/chrome/SeoBreadcrumb';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { PREMIER_LEAGUE_ID } from '@/lib/competitions/premier-league-featured';
import { formatRoundRange } from '@/lib/competitions/round-range';
import { fixtureDayKey, isListedFixture } from '@/lib/competitions/template-model';
import { db } from '@/lib/db/client';
import { fixtures } from '@/lib/db/schema';
import { locales } from '@/lib/i18n/config';
import { competitionAlternates, competitionEditionPath } from '@/lib/seo/competition-canonical';
import { isCompetitionEditionIndexable } from '@/lib/seo/competition-season-indexability';
import { premierLeagueCalendarEntry } from '@/lib/seo/premier-league-calendar-urls';

type CalendarProps = { params: Promise<{ locale: string; year: string }> };

async function calendarParams(params: CalendarProps['params']) {
  const { locale, year } = await params;
  if (!hasLocale(locales, locale) || !/^[1-9]\d{3}$/.test(year)) notFound();
  return { locale, year: Number(year) };
}

async function getCalendarDates(year: number) {
  'use cache';
  cacheLife('minutes');
  return db
    .select({
      roundNumber: fixtures.roundNumber,
      kickoffAt: fixtures.kickoffAt,
      statusCode: fixtures.statusCode,
    })
    .from(fixtures)
    .where(
      and(
        eq(fixtures.competitionId, PREMIER_LEAGUE_ID),
        eq(fixtures.seasonYear, year),
        gt(fixtures.roundNumber, 0),
      ),
    );
}

export async function generateMetadata({ params }: CalendarProps): Promise<Metadata> {
  const { locale, year } = await calendarParams(params);
  const [t, indexable] = await Promise.all([
    getTranslations({ locale, namespace: 'premierLeagueCalendar' }),
    isCompetitionEditionIndexable(PREMIER_LEAGUE_ID, year),
  ]);
  const season = formatSeasonLabel(year);
  return {
    title: `${t('title', { season })} | DimaScore`,
    description: t('description', { season }),
    alternates: competitionAlternates(premierLeagueCalendarEntry, locale, year, null, '/calendar'),
    robots: { index: indexable, follow: true },
  };
}

export default async function PremierLeagueCalendar({ params }: CalendarProps) {
  const { locale, year } = await calendarParams(params);
  setRequestLocale(locale);
  const [t, tLeague, tMenu, season, fixturesForYear] = await Promise.all([
    getTranslations({ locale, namespace: 'premierLeagueCalendar' }),
    getTranslations({ locale, namespace: 'leaguePage' }),
    getTranslations({ locale, namespace: 'megaMenu' }),
    resolveCompetitionSeason(PREMIER_LEAGUE_ID, year),
    getCalendarDates(year),
  ]);
  if (season.seasonYear !== year || fixturesForYear.length === 0) notFound();

  const label = formatSeasonLabel(year);
  const editionHref = (suffix = '') =>
    competitionEditionPath(premierLeagueCalendarEntry, locale, year, season.currentSeasonYear, suffix);
  const datesByRound = new Map<number, string[]>();
  for (const fixture of fixturesForYear) {
    if (fixture.roundNumber == null) continue;
    const dates = datesByRound.get(fixture.roundNumber) ?? [];
    if (fixture.statusCode !== 'TBD' && isListedFixture(fixture.statusCode)) {
      dates.push(fixtureDayKey(fixture));
    }
    datesByRound.set(fixture.roundNumber, dates);
  }
  const rounds = [...datesByRound.entries()].sort(([left], [right]) => left - right);

  return (
    <div className="mx-auto w-full max-w-[800px] px-4 py-6">
      <SeoBreadcrumb
        segments={[
          { label: 'DimaScore', href: `/${locale}` },
          { label: tMenu('premierLeague'), href: editionHref() },
          { label: t('link') },
        ]}
        compact
        wrap
      />
      <h1 className="mt-2 text-2xl font-medium text-text-primary">{t('title', { season: label })}</h1>
      <p className="mt-2 text-sm leading-relaxed text-text-secondary">
        {t('description', { season: label })}
      </p>

      <section className="mt-6" aria-labelledby="premier-calendar-matchweeks">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="premier-calendar-matchweeks" className="text-lg font-medium text-text-primary">
            {t('matchweeks')}
          </h2>
          <Link href={editionHref('/fixtures')} prefetch={false} className="text-sm underline">
            {tLeague('viewFixtures')}
          </Link>
        </div>
        <ul className="divide-y divide-border-subtle border-y border-border-subtle">
          {rounds.map(([round, dates]) => (
            <li key={round}>
              <Link
                href={editionHref(`/round/${round}`)}
                prefetch={false}
                className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 px-2 py-1 text-sm font-medium hover:underline"
              >
                <span>{tLeague('roundNumber', { n: round })}</span>
                <bdi className="font-normal text-text-secondary">
                  {formatRoundRange(dates, locale) || t('datesPending')}
                </bdi>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
