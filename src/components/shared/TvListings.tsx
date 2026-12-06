import type { TvListing } from '@/lib/constants/verified-tv-listings';
import type { Locale } from '@/lib/i18n/config';

const heading = { ar: 'القنوات الناقلة', fr: 'Diffuseurs TV', en: 'TV broadcasters' };

export function TvListings({
  locale,
  listings,
}: {
  locale: Locale;
  listings: readonly TvListing[];
}) {
  if (listings.length === 0) return null;

  return (
    <section className="mx-4 my-4 rounded-lg border border-border-subtle p-4 text-sm">
      <h2 className="mb-2 font-semibold">{heading[locale]}</h2>
      <ul className="space-y-1">
        {listings.map(({ name, market, source }) => (
          <li key={source}>
            <a href={source} className="underline">
              {name[locale]}
            </a>{' '}
            <span className="text-text-secondary">· {market[locale]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
