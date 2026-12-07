'use client';

import { CalendarDays, ChevronRight, MapPin } from 'lucide-react';
import Link from 'next/link';
import type { CountryDirectoryFixture } from '@/lib/directory/country';
import type { Locale } from '@/lib/i18n/config';
import { countryHighlights } from '@/lib/directory/country-highlights';
import { updatedCountryFixture } from '@/lib/directory/country-live';
import { useLiveFixtures } from '@/hooks/useLiveFixtures';
import { useMounted } from '@/hooks/useMounted';
import { useRenderNow } from '@/hooks/useRenderNow';
import { countryDirectoryHref } from '@/lib/seo/country-directory-url';
import {
  CountryCompetitionLine,
  CountryDirectoryMatchCard,
  countryMatchLocale,
  type CountryBroadcastLabels,
} from './CountryMatchCard';

interface HighlightsLabels {
  liveMatch: string;
  nextMatch: string;
  latestMatch: string;
  recent: string;
  allMatches: string;
  noFixtures: string;
  localTime: string;
}

function LocalMatchDate({
  day,
  locale,
  full = false,
}: {
  day: string;
  locale: Locale;
  full?: boolean;
}) {
  return (
    <time dateTime={day}>
      {new Intl.DateTimeFormat(countryMatchLocale[locale], {
        timeZone: 'UTC',
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        ...(full ? { year: 'numeric' } : {}),
      }).format(new Date(`${day}T00:00:00Z`))}
    </time>
  );
}

export function CountryHighlights({
  fixtures,
  locale,
  now,
  labels,
  broadcastLabels,
  basePath,
}: {
  fixtures: CountryDirectoryFixture[];
  locale: Locale;
  now: number;
  labels: HighlightsLabels;
  broadcastLabels: CountryBroadcastLabels;
  basePath: string;
}) {
  const patches = useLiveFixtures(fixtures.length > 0);
  const mounted = useMounted();
  const nowMs = useRenderNow(now);
  const { featured, kind, recent } = countryHighlights(
    // The ticker can fill the shared cache before this streamed section hydrates.
    mounted
      ? fixtures.map((fixture) => updatedCountryFixture(fixture, patches.get(fixture.id)))
      : fixtures,
    nowMs,
  );

  if (recent.length) {
    const groups = new Map<string, CountryDirectoryFixture[]>();
    for (const fixture of recent) {
      const group = `${fixture.localDay}:${fixture.competitionId}`;
      const fixtures = groups.get(group);
      if (fixtures) fixtures.push(fixture);
      else groups.set(group, [fixture]);
    }
    return (
      <section className="country-block" aria-labelledby="country-recent-title">
        <div className="pl-head country-block-head">
          <h2 id="country-recent-title">{labels.recent}</h2>
          <Link
            className="country-inline-link"
            href={countryDirectoryHref(basePath, 'matches', { status: 'results' })}
            prefetch={false}
          >
            {labels.allMatches}
            <ChevronRight aria-hidden="true" className="country-chevron" />
          </Link>
        </div>
        {[...groups].map(([group, [first, ...rest]]) => (
          <div className="country-match-group" key={group}>
            <div className="country-result-summary">
              <LocalMatchDate day={first.localDay} locale={locale} />
              <span aria-hidden="true">·</span>
              <CountryCompetitionLine locale={locale} fixture={first} compact />
            </div>
            {[first, ...rest].map((fixture) => (
              <CountryDirectoryMatchCard
                key={fixture.id}
                locale={locale}
                fixture={fixture}
                broadcastLabels={broadcastLabels}
              />
            ))}
          </div>
        ))}
      </section>
    );
  }

  return (
    <section className="country-block" aria-labelledby="country-feature-title">
      <div className="pl-head country-block-head">
        <h2 id="country-feature-title">{labels[featured ? kind : 'nextMatch']}</h2>
        <Link
          className="country-inline-link"
          href={countryDirectoryHref(basePath, 'matches')}
          prefetch={false}
        >
          {labels.allMatches}
          <ChevronRight aria-hidden="true" className="country-chevron" />
        </Link>
      </div>
      {featured ? (
        <CountryDirectoryMatchCard
          locale={locale}
          fixture={featured}
          featuredDetails={
            <div className="country-match-note">
              <span>
                <CalendarDays aria-hidden="true" />
                <LocalMatchDate day={featured.localDay} locale={locale} full />
              </span>
              {featured.venue?.name && (
                <span className="country-venue">
                  <MapPin aria-hidden="true" />
                  <bdi>{featured.venue.name}</bdi>
                </span>
              )}
              <span>{labels.localTime}</span>
            </div>
          }
        />
      ) : (
        <p className="country-empty">{labels.noFixtures}</p>
      )}
    </section>
  );
}
