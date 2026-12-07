import type { getTranslations } from 'next-intl/server';
import { countryBroadcastFor } from '@/lib/directory/country-broadcasts';
import { countryFixturePhase } from '@/lib/directory/country-live';
import type { CountryDirectoryFixture } from '@/lib/directory/country';
import type { Locale } from '@/lib/i18n/config';
import {
  CountryCompetitionLine,
  CountryDirectoryMatchCard,
  countryMatchLocale,
  type CountryBroadcastLabels,
} from './CountryMatchCard';

const WEEK = 7 * 86_400_000;

export function CountryTvGuide({
  fixtures,
  locale,
  now,
  t,
  broadcastLabels,
}: {
  fixtures: CountryDirectoryFixture[];
  locale: Locale;
  now: number;
  t: Awaited<ReturnType<typeof getTranslations<'countryDirectory'>>>;
  broadcastLabels: CountryBroadcastLabels;
}) {
  const chronological = [...fixtures].sort(
    (left, right) => left.kickoffAt.getTime() - right.kickoffAt.getTime() || left.id - right.id,
  );
  const next = chronological.filter((fixture) => {
    const phase = countryFixturePhase(fixture, now);
    return (phase === 'upcoming' || phase === 'live') && fixture.kickoffAt.getTime() < now + WEEK;
  });
  const upcoming = [
    ...new Map(
      [...next.slice(0, 4), ...next.filter(countryBroadcastFor)].map((fixture) => [
        fixture.id,
        fixture,
      ]),
    ).values(),
  ].sort((left, right) => left.kickoffAt.getTime() - right.kickoffAt.getTime());
  const recent = chronological
    .filter(
      (fixture) =>
        fixture.kickoffAt.getTime() >= now - WEEK &&
        countryFixturePhase(fixture, now) === 'results' &&
        countryBroadcastFor(fixture),
    )
    .reverse();
  const dateFormat = new Intl.DateTimeFormat(countryMatchLocale[locale], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const rows = (matches: CountryDirectoryFixture[]) =>
    matches.map((fixture) => (
      <div className="country-match-group" key={fixture.id}>
        <div className="country-result-summary">
          <time dateTime={fixture.localDay}>{dateFormat.format(new Date(fixture.localDay))}</time>
          <span aria-hidden="true">·</span>
          <CountryCompetitionLine fixture={fixture} locale={locale} compact />
        </div>
        <CountryDirectoryMatchCard
          fixture={fixture}
          locale={locale}
          broadcastLabels={broadcastLabels}
          showBroadcastAvailability
        />
      </div>
    ));

  return (
    <div className="country-tv-guide country-column">
      <section className="country-block" aria-labelledby="country-tv-title">
        <div className="pl-head country-block-head">
          <h2 id="country-tv-title">{t('tvGuide')}</h2>
          <p className="country-result-date">{t('broadcastMarket')}</p>
        </div>
        {upcoming.length ? rows(upcoming) : <p className="country-empty">{t('noFixtures')}</p>}
      </section>
      {recent.length > 0 && (
        <section className="country-block" aria-labelledby="country-recent-tv-title">
          <div className="pl-head country-block-head">
            <h2 id="country-recent-tv-title">{t('recentTv')}</h2>
          </div>
          {rows(recent)}
        </section>
      )}
    </div>
  );
}
