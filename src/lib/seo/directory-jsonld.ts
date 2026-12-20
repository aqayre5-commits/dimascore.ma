import { BASE_URL } from '@/lib/constants/site';
import type { DirectoryCountry } from '@/lib/directory/country';
import type { Locale } from '@/lib/i18n/config';
import { countryDirectoryPath } from './country-directory-url';
import {
  buildBreadcrumbList,
  buildGraph,
  buildWebPage,
  webPageId,
  type BreadcrumbNodeSegment,
  type JsonLdNode,
} from './jsonld';

/** Match the country entity declared on the localized destination page. */
export function countryDirectoryEntity(
  country: Pick<DirectoryCountry, 'code' | 'name'>,
  locale: Locale,
) {
  return {
    '@type': 'Country',
    '@id': `${BASE_URL}/#country-${country.code.toLowerCase()}`,
    identifier: country.code,
    name: country.name,
    url: new URL(countryDirectoryPath(locale, country.code), BASE_URL).href,
  };
}

/**
 * Directory lists describe the unfiltered, server-rendered links. Empty data does
 * not produce an ItemList, and crawlers can follow every entry's canonical URL.
 */
export function buildDirectoryPageGraph({
  locale,
  path,
  name,
  breadcrumbs,
  destinations,
}: {
  locale: Locale;
  path: string;
  name: string;
  breadcrumbs: readonly BreadcrumbNodeSegment[];
  destinations: readonly JsonLdNode[];
}) {
  const url = new URL(path, BASE_URL).href;
  const id = `${url}#destinations`;
  const list = destinations.length
    ? {
        '@type': 'ItemList',
        '@id': id,
        name,
        numberOfItems: destinations.length,
        mainEntityOfPage: { '@id': webPageId(url) },
        itemListElement: destinations.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          item,
        })),
      }
    : null;

  return buildGraph(
    buildWebPage({
      url,
      name,
      locale,
      baseUrl: BASE_URL,
      type: 'CollectionPage',
      hasBreadcrumb: true,
      mainEntityId: list ? id : undefined,
    }),
    list,
    buildBreadcrumbList(breadcrumbs, url, BASE_URL),
  );
}
