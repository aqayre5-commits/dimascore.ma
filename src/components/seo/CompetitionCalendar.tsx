import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { SeoBreadcrumb, type BreadcrumbSegment } from '@/components/chrome/SeoBreadcrumb';
import { mcFont } from '@/components/match/centre/font';
import { JsonLd } from '@/components/seo/JsonLd';
import { CUP_TAB_HASHES } from '@/lib/competitions/cup-navigation';
import { LEAGUE_TAB_HASHES } from '@/lib/competitions/league-navigation';
import { formatRoundRange } from '@/lib/competitions/round-range';
import { fixtureDayKey } from '@/lib/competitions/template-model';
import { LEAGUE_IDS } from '@/lib/constants/canonical-ids';
import { isDomesticLeague, type MegaMenuEntry } from '@/lib/constants/competitions-mega-menu';
import { getLeagueCountryName } from '@/lib/constants/league-content';
import { BASE_URL } from '@/lib/constants/site';
import type { Locale } from '@/lib/i18n/config';
import { matchweekNumber } from '@/lib/match/match-view';
import { botolaRoundPath } from '@/lib/seo/botola-round-urls';
import { localizeRound, matchupLabel } from '@/lib/i18n/feed-labels';
import { competitionEditionPath } from '@/lib/seo/competition-canonical';
import { type CalendarFixture, getCalendarTeams } from '@/lib/seo/competition-calendar-data';
import { buildFootballCompetitionEntity } from '@/lib/seo/competition-graph';
import {
  competitionFixtureRoundSlug,
  type CompetitionRoundSnapshot,
} from '@/lib/seo/competition-rounds';
import { countryDirectoryPath } from '@/lib/seo/country-directory-url';
import {
  buildBreadcrumbList,
  buildCompetitionCoverage,
  buildGraph,
  buildWebPage,
  type JsonLdNode,
} from '@/lib/seo/jsonld';
import { matchHref } from '@/lib/seo/match-slug';
import { INTL_LOCALE } from '@/lib/utils/date';
import { getTeamDisplayName } from '@/lib/utils/team-name';
import '@/components/match/centre/match-centre.css';

interface CalendarProps {
  entry: MegaMenuEntry;
  locale: Locale;
  year: number;
  currentSeasonYear: number | null;
  name: string;
  editionName: string;
  competition: { type: string | null; countryCode: string | null };
  fixtures: CalendarFixture[];
  heading: string;
  description: string;
  pageUrl: string;
}

function groupCalendarFixtures(
  competitionId: number,
  year: number,
  type: string,
  fixtures: CalendarFixture[],
) {
  const rounds = new Map<
    string,
    { label: string | null; number: number | null; dates: Set<string> }
  >();
  const fixturesByDay = new Map<string, CalendarFixture[]>();
  const roundKey = ({ round, roundNumber }: Pick<CalendarFixture, 'round' | 'roundNumber'>) =>
    `${roundNumber ?? ''}/${round ?? ''}`;
  const uniqueRounds = new Map(
    fixtures.map(({ round, roundNumber }) => [
      roundKey({ round, roundNumber }),
      { round, roundNumber },
    ]),
  );
  const snapshot: CompetitionRoundSnapshot = {
    type,
    rounds: [...uniqueRounds.values()],
    groupLabels: [],
  };
  const knownRounds = new Map(
    [...uniqueRounds].map(([key, fixture]) => [
      key,
      type === 'League'
        ? fixture.roundNumber && fixture.roundNumber > 0
          ? String(fixture.roundNumber)
          : null
        : competitionFixtureRoundSlug(competitionId, year, snapshot, fixture),
    ]),
  );

  for (const fixture of fixtures) {
    const day = fixtureDayKey(fixture);
    const slug = knownRounds.get(roundKey(fixture));
    if (slug) {
      const section = rounds.get(slug) ?? {
        label: fixture.round,
        number: fixture.roundNumber,
        dates: new Set<string>(),
      };
      section.dates.add(day);
      rounds.set(slug, section);
    } else {
      const dayFixtures = fixturesByDay.get(day) ?? [];
      dayFixtures.push(fixture);
      fixturesByDay.set(day, dayFixtures);
    }
  }

  return { rounds, fixturesByDay };
}

export async function CompetitionCalendar({
  entry,
  locale,
  year,
  currentSeasonYear,
  name,
  editionName,
  competition,
  fixtures,
  heading,
  description,
  pageUrl,
}: CalendarProps) {
  const id = entry.competitionId;
  const type = competition.type ?? '';
  const isLeague = type === 'League';
  const { rounds, fixturesByDay } = groupCalendarFixtures(id, year, type, fixtures);
  const teamIds = new Set<number>();
  for (const matches of fixturesByDay.values()) {
    for (const match of matches) {
      if (match.homeTeamId != null) teamIds.add(match.homeTeamId);
      if (match.awayTeamId != null) teamIds.add(match.awayTeamId);
    }
  }
  const [t, tLeague, teams] = await Promise.all([
    getTranslations({ locale, namespace: 'competitionCalendar' }),
    getTranslations({ locale, namespace: 'leaguePage' }),
    getCalendarTeams([...teamIds].sort((a, b) => a - b)),
  ]);

  const edition = competitionEditionPath(entry, locale, year, currentSeasonYear);
  const fixturesHash = (isLeague ? LEAGUE_TAB_HASHES : CUP_TAB_HASHES)[locale].fixtures;
  const fixturesHref =
    isDomesticLeague(entry) || id === LEAGUE_IDS.CHAMPIONS_LEAGUE
      ? competitionEditionPath(entry, locale, year, currentSeasonYear, '/fixtures')
      : `${edition}#${fixturesHash}`;
  const country = getLeagueCountryName(competition.countryCode, locale);
  const countryHref =
    competition.countryCode && country
      ? countryDirectoryPath(locale, competition.countryCode)
      : undefined;
  const breadcrumbs: BreadcrumbSegment[] = [
    { label: 'DimaScore', href: `/${locale}` },
    ...(country && countryHref ? [{ label: country, href: countryHref }] : []),
    { label: editionName, href: edition },
    { label: t('label') },
  ];
  const entity = buildFootballCompetitionEntity({
    entry,
    locale,
    name,
    league: isLeague,
    country: country
      ? { name: country, url: countryHref ? new URL(countryHref, BASE_URL).href : undefined }
      : undefined,
  });
  const coverageArgs = {
    baseUrl: BASE_URL,
    locale,
    competitionId: id,
    seasonYear: year,
    editionName,
    editionHref: edition,
  };
  const coverage = buildCompetitionCoverage(coverageArgs);

  const roundItems = [...rounds].map(([slug, round]) => {
    const leagueRoundNumber = round.label ? matchweekNumber(round.label) : round.number;
    const roundName =
      isLeague && leagueRoundNumber != null
        ? tLeague('roundNumber', { n: leagueRoundNumber })
        : localizeRound(slug === 'earlier-rounds' ? 'Earlier rounds' : round.label, locale);
    const href =
      id === LEAGUE_IDS.BOTOLA_PRO_1
        ? botolaRoundPath(locale, slug, year)
        : competitionEditionPath(entry, locale, year, currentSeasonYear, `/round/${slug}`);
    const collection = buildCompetitionCoverage({
      ...coverageArgs,
      round: { key: slug, name: roundName, href },
    }).round;
    return {
      slug,
      name: roundName,
      href,
      dates: formatRoundRange([...round.dates], locale),
      collection,
    };
  });
  const dateFormatter = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const dateItems = [...fixturesByDay].flatMap(([day, matches]) => {
    const links = matches.flatMap((match) => {
      const home = teams.get(match.homeTeamId ?? 0);
      const away = teams.get(match.awayTeamId ?? 0);
      if (!home || !away) return [];
      return [
        {
          name: matchupLabel(
            getTeamDisplayName(home, locale),
            getTeamDisplayName(away, locale),
            locale,
          ),
          href: matchHref(locale, { id: match.id, homeSlug: home.slug, awaySlug: away.slug }),
        },
      ];
    });
    return links.length > 0
      ? [{ day, date: dateFormatter.format(new Date(`${day}T12:00:00Z`)), links }]
      : [];
  });
  const items: { name: string; href: string; collectionId?: string }[] = [
    ...roundItems.map(({ name, href, collection }) => ({
      name,
      href,
      collectionId: collection?.['@id'],
    })),
    ...dateItems.flatMap(({ links }) => links),
  ];
  const list = {
    '@type': 'ItemList',
    '@id': `${pageUrl}#schedule`,
    name: t('schedule'),
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      url: new URL(item.href, BASE_URL).href,
      ...(item.collectionId ? { item: { '@id': item.collectionId } } : {}),
    })),
  } satisfies JsonLdNode;

  return (
    <div className={`mc ${mcFont.variable}`}>
      <div className="mc-mainarea mx-auto w-full max-w-[800px]">
        <SeoBreadcrumb segments={breadcrumbs} compact wrap emitJsonLd={false} />
        <h1 className="mt-2 text-2xl font-medium text-text-primary">{heading}</h1>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">{description}</p>
        <section className="mt-6" aria-labelledby="calendar-schedule">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="calendar-schedule">{t('schedule')}</h2>
            <Link
              href={fixturesHref}
              className="text-sm text-text-primary underline"
              prefetch={false}
            >
              {t('viewFixtures')}
            </Link>
          </div>
          {roundItems.length > 0 && (
            <ul className="divide-y divide-border-subtle border-y border-border-subtle">
              {roundItems.map((round) => (
                <li key={round.slug}>
                  <Link
                    href={round.href}
                    prefetch={false}
                    className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 px-2 py-1 text-sm font-medium hover:underline"
                  >
                    <span>{round.name}</span>
                    <bdi className="font-normal text-text-secondary">{round.dates}</bdi>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {dateItems.map(({ day, date, links }) => (
            <div className="mt-4" key={day}>
              <h3 className="text-sm font-medium">
                <time dateTime={day}>{date}</time>
              </h3>
              <ul className="divide-y divide-border-subtle border-y border-border-subtle">
                {links.map(({ name, href }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      prefetch={false}
                      className="flex min-h-11 items-center px-2 py-1 text-sm font-medium hover:underline"
                    >
                      <bdi>{name}</bdi>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
        <JsonLd
          graph={buildGraph(
            buildWebPage({
              url: pageUrl,
              name: heading,
              locale,
              baseUrl: BASE_URL,
              type: 'CollectionPage',
              hasBreadcrumb: true,
              about: { '@id': entity['@id'] },
              collectionId: coverage.collectionId,
              mainEntityId: list['@id'],
              relatedLink: new URL(fixturesHref, BASE_URL).href,
            }),
            entity,
            coverage.season,
            ...roundItems.map(({ collection }) => collection),
            list,
            buildBreadcrumbList(breadcrumbs, pageUrl, BASE_URL),
          )}
        />
      </div>
    </div>
  );
}
