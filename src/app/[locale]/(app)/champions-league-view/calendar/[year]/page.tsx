import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SeoBreadcrumb } from '@/components/chrome/SeoBreadcrumb';
import { formatSeasonLabel } from '@/lib/competitions/league-season';
import { resolveCompetitionSeason } from '@/lib/competitions/league-season-query';
import { formatRoundRange } from '@/lib/competitions/round-range';
import { fixtureDayKey } from '@/lib/competitions/template-model';
import { locales } from '@/lib/i18n/config';
import { localizeRound } from '@/lib/i18n/feed-labels';
import { getChampionsLeagueCalendarDates } from '@/lib/seo/champions-league-calendar-data';
import { CHAMPIONS_LEAGUE_ID, championsLeagueEntry } from '@/lib/seo/champions-league-link-urls';
import { competitionAlternates, competitionEditionPath } from '@/lib/seo/competition-canonical';
import {
  competitionFixtureRoundSlug,
  type CompetitionRoundSnapshot,
} from '@/lib/seo/competition-rounds';
import { isCompetitionEditionIndexable } from '@/lib/seo/competition-season-indexability';

type Props = { params: Promise<{ locale: string; year: string }> };

async function calendarParams(params: Props['params']) {
  const { locale, year } = await params;
  if (!hasLocale(locales, locale) || !/^[1-9]\d{3}$/.test(year)) notFound();
  return { locale, year: Number(year) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, year } = await calendarParams(params);
  const [t, indexable] = await Promise.all([
    getTranslations({ locale, namespace: 'championsLeagueCalendar' }),
    isCompetitionEditionIndexable(CHAMPIONS_LEAGUE_ID, year),
  ]);
  const season = formatSeasonLabel(year);
  return {
    title: `${t('title', { season })} | DimaScore`,
    description: t('description', { season }),
    alternates: competitionAlternates(championsLeagueEntry, locale, year, null, '/calendar'),
    robots: { index: indexable, follow: true },
  };
}

export default async function ChampionsLeagueCalendar({ params }: Props) {
  const { locale, year } = await calendarParams(params);
  setRequestLocale(locale);
  const [t, tCup, tMenu, season, dates] = await Promise.all([
    getTranslations({ locale, namespace: 'championsLeagueCalendar' }),
    getTranslations({ locale, namespace: 'tournament' }),
    getTranslations({ locale, namespace: 'megaMenu' }),
    resolveCompetitionSeason(CHAMPIONS_LEAGUE_ID, year),
    getChampionsLeagueCalendarDates(year),
  ]);
  if (season.seasonYear !== year || dates.length === 0) notFound();

  const label = formatSeasonLabel(year);
  const editionHref = (suffix = '') =>
    competitionEditionPath(championsLeagueEntry, locale, year, season.currentSeasonYear, suffix);
  const roundKey = ({ round, roundNumber }: CompetitionRoundSnapshot['rounds'][number]) =>
    `${roundNumber ?? ''}/${round ?? ''}`;
  const known = new Map(
    dates.map(({ round, roundNumber }) => [roundKey({ round, roundNumber }), { round, roundNumber }]),
  );
  const snapshot: CompetitionRoundSnapshot = {
    type: 'Cup',
    rounds: [...known.values()],
    groupLabels: [],
  };
  const slugs = new Map(
    [...known].map(([key, fixture]) => [
      key,
      competitionFixtureRoundSlug(CHAMPIONS_LEAGUE_ID, year, snapshot, fixture),
    ]),
  );
  const rounds = new Map<string, { label: string; days: string[] }>();
  for (const fixture of dates) {
    const slug = slugs.get(roundKey(fixture));
    if (!slug) continue;
    const entry = rounds.get(slug) ?? { label: localizeRound(fixture.round, locale), days: [] };
    entry.days.push(fixtureDayKey(fixture));
    rounds.set(slug, entry);
  }
  if (rounds.size === 0) notFound();

  return (
    <div className="mx-auto w-full max-w-[800px] px-4 py-6">
      <SeoBreadcrumb
        segments={[
          { label: 'DimaScore', href: `/${locale}` },
          { label: tMenu('championsLeague'), href: editionHref() },
          { label: t('link') },
        ]}
        compact
        wrap
      />
      <h1 className="mt-2 text-2xl font-medium text-text-primary">{t('title', { season: label })}</h1>
      <p className="mt-2 text-sm leading-relaxed text-text-secondary">
        {t('description', { season: label })}
      </p>
      <section className="mt-6" aria-labelledby="champions-calendar-rounds">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="champions-calendar-rounds" className="text-lg font-medium text-text-primary">
            {t('roundDates')}
          </h2>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <Link href={editionHref('/fixtures')} prefetch={false} className="underline">
              {tCup('fixtures')}
            </Link>
            <Link href={editionHref('/bracket')} prefetch={false} className="underline">
              {tCup('viewFullBracket')}
            </Link>
          </div>
        </div>
        <ul className="divide-y divide-border-subtle border-y border-border-subtle">
          {[...rounds].map(([slug, { label: roundLabel, days }]) => (
            <li key={slug}>
              <Link
                href={editionHref(`/round/${slug}`)}
                prefetch={false}
                className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 px-2 py-1 text-sm font-medium hover:underline"
              >
                <span>{roundLabel}</span>
                <bdi className="font-normal text-text-secondary">{formatRoundRange(days, locale)}</bdi>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
