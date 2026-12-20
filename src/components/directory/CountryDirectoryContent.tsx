import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { ChevronRight, Globe2, Trophy } from 'lucide-react';
import { JsonLd } from '@/components/seo/JsonLd';
import { editionYearLabel } from '@/lib/competitions/group-stage';
import { BASE_URL } from '@/lib/constants/site';
import {
  countryRanking,
  loadCountryDirectory,
  loadCountryDirectoryCompetitions,
  loadCountryDirectoryFixtures,
  loadCountryDirectoryTeams,
  type DirectoryCountry,
  type CountryDirectoryCompetition,
  type CountryDirectoryFixture,
  type CountryDirectoryTeam,
} from '@/lib/directory/country';
import type { Locale } from '@/lib/i18n/config';
import {
  countriesDirectoryPath,
  countryDirectoryHref,
  countryDirectoryPath,
  countryDirectorySelection,
  countryDirectoryView,
  lionsAbroadPath,
  type CountryDirectoryQuery,
  type CountryDirectorySelection,
  type CountryDirectoryView,
} from '@/lib/seo/country-directory-url';
import { countryDirectoryEntity } from '@/lib/seo/directory-jsonld';
import { buildBreadcrumbList, buildGraph, buildWebPage, webPageId } from '@/lib/seo/jsonld';
import { CountryFollow } from './CountryFollow';
import { CountryHighlights } from './CountryHighlights';
import { CountryTeamRow } from './CountryTeamRow';
import { CountryMatches } from './LazyCountryMatches';

type Labels = Awaited<ReturnType<typeof getTranslations<'countryDirectory'>>>;
const tabs = ['overview', 'matches', 'teams'] as const;
const officialRankings = {
  men: 'https://inside.fifa.com/fifa-rankings/world-ranking/men',
  women: 'https://inside.fifa.com/fifa-rankings/world-ranking/women',
} as const;

function Rows({ children }: { children: React.ReactNode }) {
  return <ul className="country-panel country-list">{children}</ul>;
}

const DOMESTIC_PREVIEW_LIMIT = 3;

function overviewNationalTeams(teams: CountryDirectoryTeam[]) {
  const senior = teams.filter((team) => team.category === 'senior');
  return senior.length ? senior : teams.slice(0, 2);
}

function CountryGraph({
  country,
  locale,
  t,
  links = [],
}: {
  country: DirectoryCountry;
  locale: Locale;
  t: Labels;
  links?: readonly { name: string; href: string | null }[];
}) {
  const countryEntity = countryDirectoryEntity(country, locale);
  const { url } = countryEntity;
  const breadcrumbs = [
    { label: t('home'), href: `/${locale}` },
    { label: t('countries'), href: countriesDirectoryPath(locale) },
    { label: country.name },
  ];
  const mentions = links.flatMap(({ name, href }) => {
    if (!href) return [];
    const url = new URL(href, BASE_URL).href;
    return [{ '@type': 'WebPage', '@id': webPageId(url), name, url }];
  });
  return (
    <JsonLd
      graph={buildGraph(
        buildWebPage({
          url,
          name: country.name,
          locale,
          baseUrl: BASE_URL,
          type: 'CollectionPage',
          hasBreadcrumb: true,
          mainEntityId: countryEntity['@id'],
          mentions,
        }),
        countryEntity,
        buildBreadcrumbList(breadcrumbs, url, BASE_URL),
      )}
    />
  );
}

function NationalTeams({
  teams,
  country,
  t,
  directoryHref,
}: {
  teams: CountryDirectoryTeam[];
  country: DirectoryCountry;
  t: Labels;
  directoryHref?: string;
}) {
  const senior = teams.filter((team) => team.category === 'senior');
  const visible = directoryHref ? overviewNationalTeams(teams) : senior;
  const groups = [
    { key: 'men', members: teams.filter((team) => !team.isWomen && team.category !== 'senior') },
    { key: 'women', members: teams.filter((team) => team.isWomen && team.category !== 'senior') },
  ] as const;
  return (
    <section className="country-block country-teams" aria-labelledby="country-teams-title">
      <div className="pl-head country-block-head">
        <h2 id="country-teams-title">{t('teams')}</h2>
      </div>
      {teams.length ? (
        <>
          {visible.length > 0 && (
            <ul className="country-primary-teams country-list">
              {visible.map((team) => (
                <CountryTeamRow
                  key={team.id}
                  team={team}
                  country={country}
                  t={t}
                  compact={Boolean(directoryHref)}
                />
              ))}
            </ul>
          )}
          {directoryHref ? (
            <Link className="country-inline-link" href={directoryHref} prefetch={false}>
              {t('allTeams')}
              <ChevronRight className="country-chevron" aria-hidden="true" />
            </Link>
          ) : (
            <div className="country-team-groups">
              {groups
                .filter(({ members }) => members.length > 0)
                .map(({ key, members }) => (
                  <section key={key} aria-labelledby={`country-squads-${key}`}>
                    <h3 id={`country-squads-${key}`}>{t(key)}</h3>
                    <Rows>
                      {members.map((team) => (
                        <CountryTeamRow key={team.id} team={team} country={country} t={t} />
                      ))}
                    </Rows>
                  </section>
                ))}
            </div>
          )}
        </>
      ) : (
        <p className="country-empty">{t('noTeams')}</p>
      )}
    </section>
  );
}

function CompetitionRow({
  href,
  id,
  name,
  logoUrl,
  description,
  unavailable,
}: {
  href: string | null;
  id?: number;
  name: string;
  logoUrl: string | null;
  description?: string;
  unavailable?: string;
}) {
  const content = (
    <>
      <span className="country-directory-crest">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- rendered at its compact intrinsic dimensions
          <img alt="" src={logoUrl} width={29} height={30} />
        ) : (
          <Trophy aria-hidden="true" />
        )}
      </span>
      <span className="country-row-copy">
        <strong>
          <bdi>{name}</bdi>
        </strong>
        {description && <small>{description}</small>}
        {unavailable && <small>{unavailable}</small>}
      </span>
    </>
  );
  return (
    <li>
      {href ? (
        <Link
          className="country-directory-row"
          href={href}
          data-country-competition={id}
          prefetch={false}
        >
          {content}
          <ChevronRight aria-hidden="true" className="country-chevron" />
        </Link>
      ) : (
        <div className="country-directory-row" data-has-page="false">
          {content}
        </div>
      )}
    </li>
  );
}

function DomesticCompetitions({
  competitions,
  t,
  directoryHref,
}: {
  competitions: CountryDirectoryCompetition[];
  t: Labels;
  directoryHref?: string;
}) {
  return (
    <section className="country-block country-domestic" aria-labelledby="country-domestic-title">
      <div className="pl-head country-block-head">
        <h2 id="country-domestic-title">{t('domestic')}</h2>
      </div>
      {competitions.length ? (
        <Rows>
          {(directoryHref ? competitions.slice(0, DOMESTIC_PREVIEW_LIMIT) : competitions).map((competition) => (
            <CompetitionRow
              key={competition.id}
              {...competition}
              unavailable={competition.href ? undefined : t('competitionUnavailable')}
              description={
                directoryHref
                  ? undefined
                  : t(
                      competition.id === 200
                        ? 'firstDivision'
                        : competition.id === 201
                          ? 'secondDivision'
                          : competition.kind,
                    )
              }
            />
          ))}
        </Rows>
      ) : (
        <p className="country-empty">{t('noCompetitions')}</p>
      )}
      {directoryHref && competitions.length > DOMESTIC_PREVIEW_LIMIT && (
        <Link className="country-inline-link" href={directoryHref} prefetch={false}>
          {t('allCompetitions')}
          <ChevronRight className="country-chevron" aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}

function InternationalCompetitions({
  fixtures,
  t,
}: {
  fixtures: CountryDirectoryFixture[];
  t: Labels;
}) {
  const editions = new Map<string, CountryDirectoryFixture>();
  for (const fixture of fixtures) {
    if (
      fixture.squadIds.length &&
      fixture.competitionHref &&
      !editions.has(fixture.competitionHref)
    ) {
      editions.set(fixture.competitionHref, fixture);
    }
  }
  return (
    <section className="country-block" aria-labelledby="country-international-title">
      <div className="pl-head country-block-head">
        <h2 id="country-international-title">{t('international')}</h2>
      </div>
      {editions.size ? (
        <Rows>
          {[...editions].map(([href, fixture]) => (
            <CompetitionRow
              key={href}
              href={href}
              id={fixture.competitionId}
              name={fixture.competitionLabel}
              logoUrl={fixture.competition.logoUrl}
              description={editionYearLabel(fixture.competitionId, fixture.seasonYear)}
            />
          ))}
        </Rows>
      ) : (
        <p className="country-empty">{t('noInternational')}</p>
      )}
    </section>
  );
}

function Rankings({
  ranking,
  locale,
  country,
  teams,
  t,
}: {
  ranking: ReturnType<typeof countryRanking>;
  locale: Locale;
  country: DirectoryCountry;
  teams: CountryDirectoryTeam[];
  t: Labels;
}) {
  const genders = (['men', 'women'] as const).filter((gender) =>
    teams.some((team) => team.category === 'senior' && team.isWomen === (gender === 'women')),
  );
  if (!genders.length) return null;

  return (
    <section className="country-block" aria-labelledby="country-rankings-title">
      <div className="pl-head country-block-head">
        <h2 id="country-rankings-title">{t('rankings')}</h2>
      </div>
      <Rows>
        {genders.map((gender) => {
          const snapshot = gender === 'men' ? ranking : null;
          return (
            <li key={gender}>
              <a
                className="country-directory-row country-rank-row"
                href={snapshot?.sourceHref ?? officialRankings[gender]}
              >
                <span className="country-rank-value">
                  {snapshot ? (
                    new Intl.NumberFormat(locale).format(snapshot.rank)
                  ) : (
                    <Trophy aria-hidden="true" />
                  )}
                </span>
                <span className="country-row-copy">
                  <strong>
                    {t(gender === 'men' ? 'menRanking' : 'womenRanking', { country: country.name })}
                  </strong>
                  <small>
                    {snapshot ? (
                      <time dateTime={snapshot.publishedAt}>
                        {new Intl.DateTimeFormat(locale, {
                          timeZone: 'UTC',
                          dateStyle: 'medium',
                        }).format(new Date(snapshot.publishedAt))}
                      </time>
                    ) : (
                      t('officialRanking')
                    )}
                  </small>
                </span>
                <ChevronRight aria-hidden="true" className="country-chevron" />
              </a>
            </li>
          );
        })}
      </Rows>
    </section>
  );
}

function FollowControl({
  teams,
  country,
  t,
}: {
  teams: CountryDirectoryTeam[];
  country: DirectoryCountry;
  t: Labels;
}) {
  return (
    <CountryFollow
      teams={teams
        .filter((team) => team.category === 'senior')
        .map((team) => ({
          ...team,
          label: t(team.isWomen ? 'womenRanking' : 'menRanking', { country: country.name }),
        }))}
      follow={t('follow')}
      following={t('following')}
      label={t('teams')}
    />
  );
}

function DirectoryTabs({
  view,
  selection,
  basePath,
  country,
  t,
}: {
  view: CountryDirectoryView;
  selection: CountryDirectorySelection;
  basePath: string;
  country: DirectoryCountry;
  t: Labels;
}) {
  return (
    <nav className="pl-tabs country-tabs" aria-label={t('sections', { country: country.name })}>
      {tabs.map((tab) => (
        <Link
          key={tab}
          className="pl-tab"
          href={countryDirectoryHref(
            basePath,
            tab,
            tab === 'matches' && view === tab ? selection : undefined,
          )}
          prefetch={false}
          scroll={false}
          aria-current={
            tab === view || (tab === 'teams' && view === 'competitions') ? 'page' : undefined
          }
          data-country-view={tab}
        >
          {tab === 'teams' ? (
            <>
              <span className="country-tab-wide">{t('teamsAndCompetitions')}</span>
              <span className="country-tab-short">{t('directoryTab')}</span>
            </>
          ) : (
            t(tab)
          )}
        </Link>
      ))}
    </nav>
  );
}

export async function CountryDirectoryContent({
  locale,
  country,
  searchParams,
}: {
  locale: Locale;
  country: DirectoryCountry;
  searchParams: Promise<CountryDirectoryQuery>;
}) {
  const query = await searchParams;
  const view = countryDirectoryView(query);
  const selection = countryDirectorySelection(query);
  const basePath = countryDirectoryPath(locale, country.code);
  const teamsHref = countryDirectoryHref(basePath, 'teams');
  const competitionsHref = countryDirectoryHref(basePath, 'competitions');
  const translations = getTranslations({ locale, namespace: 'countryDirectory' });

  if (view === 'overview') {
    const schedule = loadCountryDirectoryFixtures(country.code, locale, {
      highlightsOnly: true,
      includeDomestic: true,
    });
    const teams = loadCountryDirectoryTeams(country.code, locale);
    const domestic = loadCountryDirectoryCompetitions(country.code, locale);
    const [t, topbar] = await Promise.all([
      translations,
      country.code === 'MA' ? getTranslations({ locale, namespace: 'topbar' }) : null,
    ]);
    const highlights = schedule.then(({ fixtures, now }) => ({
      fixtures,
      now,
      labels: {
        liveMatch: t('liveMatch'),
        nextMatch: t('nextMatch'),
        latestMatch: t('latestMatch'),
        recent: t('recent'),
        allMatches: t('allMatches'),
        noFixtures: t('noFixtures'),
        localTime: t(country.code === 'MA' ? 'localTime' : 'utcTime'),
      },
      locale,
      basePath,
    }));
    return (
      <>
        <Suspense>
          {Promise.all([teams, domestic]).then(([nationalTeams, competitions]) => (
            <CountryGraph
              country={country}
              locale={locale}
              t={t}
              links={[
                ...overviewNationalTeams(nationalTeams),
                ...competitions.slice(0, DOMESTIC_PREVIEW_LIMIT),
              ]}
            />
          ))}
        </Suspense>
        <Suspense>
          {teams.then((rows) => (
            <FollowControl teams={rows} country={country} t={t} />
          ))}
        </Suspense>
        <DirectoryTabs
          view={view}
          selection={selection}
          basePath={basePath}
          country={country}
          t={t}
        />
        <div className="country-layout country-overview">
          <div className="country-column">
            <Suspense fallback={<div className="country-feature-placeholder" aria-hidden="true" />}>
              {highlights.then((props) => (
                <CountryHighlights {...props} />
              ))}
            </Suspense>
            {topbar && (
              <Link className="country-lions-link" href={lionsAbroadPath(locale)} prefetch={false}>
                <Globe2 aria-hidden="true" />
                <span>
                  <strong>{topbar('lionsAbroad')}</strong>
                  <small>{t('lionsAbroadDescription')}</small>
                </span>
                <ChevronRight className="country-chevron" aria-hidden="true" />
              </Link>
            )}
          </div>
          <div className="country-column country-overview-side">
            <Suspense>
              {teams.then((rows) => (
                <NationalTeams teams={rows} country={country} t={t} directoryHref={teamsHref} />
              ))}
            </Suspense>
            <Suspense>
              {domestic.then((rows) => (
                <DomesticCompetitions competitions={rows} t={t} directoryHref={competitionsHref} />
              ))}
            </Suspense>
          </div>
        </div>
      </>
    );
  }

  const [data, t] = await Promise.all([
    loadCountryDirectory(
      country,
      locale,
      view === 'matches' ? selection.day : undefined,
      view === 'matches',
    ),
    translations,
  ]);
  const { fixtures, teams, domesticCompetitions, ranking, now } = data;
  const localTime = t(country.code === 'MA' ? 'localTime' : 'utcTime');
  const domestic = <DomesticCompetitions competitions={domesticCompetitions} t={t} />;
  const national = <NationalTeams teams={teams} country={country} t={t} />;

  return (
    <>
      <CountryGraph country={country} locale={locale} t={t} />
      <FollowControl teams={teams} country={country} t={t} />
      <DirectoryTabs
        view={view}
        selection={selection}
        basePath={basePath}
        country={country}
        t={t}
      />
      {view === 'matches' && (
        <div className="country-layout">
          <CountryMatches
            locale={locale}
            fixtures={fixtures}
            squads={teams}
            initialSelection={selection}
            now={now}
            basePath={basePath}
            timeZoneLabel={localTime}
          />
          {domestic}
        </div>
      )}
      {view === 'teams' && (
        <div className="country-layout">
          {national}
          <div className="country-column">
            {domestic}
            <InternationalCompetitions fixtures={fixtures} t={t} />
            <Rankings country={country} teams={teams} ranking={ranking} locale={locale} t={t} />
          </div>
        </div>
      )}
      {view === 'competitions' && (
        <div className="country-layout">
          <div className="country-column">
            {domestic}
            <InternationalCompetitions fixtures={fixtures} t={t} />
          </div>
          <div className="country-column">
            {national}
            <Rankings country={country} teams={teams} ranking={ranking} locale={locale} t={t} />
          </div>
        </div>
      )}
    </>
  );
}
