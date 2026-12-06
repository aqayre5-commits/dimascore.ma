'use client';

import { useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import Link from 'next/link';
import type { DirectoryCountry } from '@/lib/directory/country';
import { DirectoryFlag } from './DirectoryFlag';

type Entry = DirectoryCountry & { href: string };

const FEATURED_COUNTRIES = ['MA', 'DZ', 'TN', 'EG', 'SA', 'AE'];

function CountryCards({ entries }: { entries: Entry[] }) {
  return (
    <ul className="country-index country-list">
      {entries.map((country) => (
        <li className="country-panel" key={country.code}>
          <Link className="country-directory-row" href={country.href} prefetch={false}>
            <DirectoryFlag
              country={country}
              className="country-squad-flag"
              width={25}
              height={18}
            />
            <strong className="country-row-copy">
              <bdi>{country.name}</bdi>
            </strong>
            <ChevronRight aria-hidden="true" className="country-chevron" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function searchKey(text: string) {
  return text
    .normalize('NFKD')
    .replace(/[\p{M}ـ]/gu, '')
    .toLowerCase()
    .trim();
}

export function CountryIndex({
  entries,
  labels,
}: {
  entries: Entry[];
  labels: {
    label: string;
    search: string;
    clear: string;
    noResults: string;
    rankings: string;
    moreCountries: string;
  };
}) {
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const key = searchKey(query);
  const featured = FEATURED_COUNTRIES.flatMap((code) => {
    const entry = entries.find((country) => country.code === code);
    return entry ? [entry] : [];
  });
  const more = entries.filter((country) => !FEATURED_COUNTRIES.includes(country.code));
  const visible = key
    ? entries.filter(
        ({ name, code }) => searchKey(name).includes(key) || code.toLowerCase().includes(key),
      )
    : featured;

  return (
    <section aria-label={labels.label}>
      <div className="country-index-tools">
        <div className="country-ranking-filter">
          <Search aria-hidden="true" size={17} />
          <input
            ref={input}
            type="search"
            aria-label={labels.search}
            placeholder={labels.search}
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
          {query && (
            <button
              type="button"
              aria-label={labels.clear}
              onClick={() => {
                setQuery('');
                input.current?.focus();
              }}
            >
              <X aria-hidden="true" size={17} />
            </button>
          )}
        </div>
        <a className="country-inline-link" href="#fifa-rankings">
          {labels.rankings}
          <ChevronRight aria-hidden="true" className="country-chevron" />
        </a>
      </div>
      {visible.length > 0 && <CountryCards entries={visible} />}
      {key && visible.length === 0 && (
        <p className="country-empty" role="status">
          {labels.noResults}
        </p>
      )}
      {!key && more.length > 0 && (
        <details className="country-index-more">
          <summary>
            {labels.moreCountries}
            <ChevronDown aria-hidden="true" size={16} />
          </summary>
          <CountryCards entries={more} />
        </details>
      )}
    </section>
  );
}
