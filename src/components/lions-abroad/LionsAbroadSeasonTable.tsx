import Link from 'next/link';
import type { LionsAbroadSeasonLeader } from '@/lib/db/queries/lions-abroad';
import type { Locale } from '@/lib/i18n/config';
import { playerHref } from '@/lib/seo/person-paths';
import { teamHref } from '@/lib/team/hub-paths';

const COLUMNS = ['appearances', 'minutes', 'goals', 'assists', 'rating'] as const;
type Labels = Record<(typeof COLUMNS)[number] | 'player' | 'club' | 'title', string>;

interface Props {
  rows: LionsAbroadSeasonLeader[];
  locale: Locale;
  labels: Labels;
}

export function LionsAbroadSeasonTable({ rows, locale, labels }: Props) {
  const count = new Intl.NumberFormat(locale);
  const rating = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <div className="overflow-x-auto rounded-xl border border-border-subtle bg-bg-surface">
      <table className="w-full whitespace-nowrap text-start text-sm">
        <caption className="sr-only">{labels.title}</caption>
        <thead className="text-text-tertiary">
          <tr className="border-b border-border-subtle">
            <th scope="col" className="px-3 py-2 text-start font-medium">
              {labels.player}
            </th>
            <th scope="col" className="px-3 py-2 text-start font-medium">
              {labels.club}
            </th>
            {COLUMNS.map((metric) => (
              <th key={metric} scope="col" className="px-3 py-2 text-end font-medium">
                {labels[metric]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {rows.map((row) => (
            <tr key={row.playerId}>
              <th scope="row" className="px-3 py-2 text-start font-semibold text-text-primary">
                <Link href={playerHref(locale, row.playerSlug)} className="hover:underline">
                  {row.playerName}
                </Link>
              </th>
              <td className="px-3 py-2 text-text-secondary">
                {row.clubSlug ? (
                  <Link
                    href={teamHref(locale, {
                      slug: row.clubSlug,
                      isNational: false,
                      countryCode: row.clubCountryCode,
                    })}
                    className="hover:underline"
                  >
                    {row.clubName}
                  </Link>
                ) : (
                  row.clubName
                )}
              </td>
              {COLUMNS.map((metric) => {
                const value = row[metric];
                return (
                  <td key={metric} className="px-3 py-2 text-end tabular-nums text-text-secondary">
                    {value == null ? '—' : (metric === 'rating' ? rating : count).format(value)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
