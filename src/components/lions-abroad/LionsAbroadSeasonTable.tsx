'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { LionsAbroadSeasonLeader } from '@/lib/db/queries/lions-abroad';
import type { Locale } from '@/lib/i18n/config';
import { playerHref } from '@/lib/seo/person-paths';
import { teamHref } from '@/lib/team/hub-paths';

const COLUMNS = ['appearances', 'goals', 'assists', 'minutes', 'rating'] as const;
type Labels = Record<
  (typeof COLUMNS)[number] | 'player' | 'title' | 'rankBy' | 'contributions',
  string
>;
type RankMetric = 'contributions' | 'appearances' | 'goals' | 'assists';
const RANKS = ['contributions', 'goals', 'assists', 'appearances'] as const;

interface Props {
  rows: LionsAbroadSeasonLeader[];
  locale: Locale;
  scope?: string;
  labels: Labels;
}

export function LionsAbroadSeasonTable({ rows, locale, scope, labels }: Props) {
  const [rankBy, setRankBy] = useState<RankMetric>('contributions');
  const count = new Intl.NumberFormat(locale);
  const rating = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const ranked =
    rankBy === 'contributions'
      ? rows
      : [...rows].sort((a, b) => (b[rankBy] ?? -1) - (a[rankBy] ?? -1));

  return (
    <section className="lions-leaders">
      <div className="lions-section-head">
        <div>
          <h2>{labels.title}</h2>
          {scope && <p className="lions-muted">{scope}</p>}
        </div>
        <label className="lions-rank">
          {labels.rankBy}
          <select value={rankBy} onChange={(event) => setRankBy(event.target.value as RankMetric)}>
            {RANKS.map((metric) => (
              <option key={metric} value={metric}>
                {labels[metric]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <table className="lions-rankings">
        <caption className="sr-only">{labels.title}</caption>
        <thead>
          <tr>
            <th scope="col">{labels.player}</th>
            {COLUMNS.map((metric) => (
              <th
                key={metric}
                scope="col"
                aria-sort={metric === rankBy ? 'descending' : undefined}
                className={
                  metric === 'minutes' || metric === 'rating' ? 'lions-extra-metric' : undefined
                }
              >
                {labels[metric]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ranked.map((row) => (
            <tr key={row.playerId}>
              <th scope="row">
                <Link
                  href={playerHref(locale, row.playerSlug)}
                  className="lions-person"
                  prefetch={false}
                >
                  {row.playerName}
                </Link>
                {row.clubSlug ? (
                  <Link
                    href={teamHref(locale, {
                      slug: row.clubSlug,
                      isNational: false,
                      countryCode: row.clubCountryCode,
                    })}
                    className="lions-ranking-club"
                    prefetch={false}
                  >
                    {row.clubName}
                  </Link>
                ) : (
                  <span className="lions-ranking-club">{row.clubName}</span>
                )}
              </th>
              {COLUMNS.map((metric) => {
                const value = row[metric];
                return (
                  <td
                    key={metric}
                    className={
                      metric === 'minutes' || metric === 'rating' ? 'lions-extra-metric' : undefined
                    }
                  >
                    {value == null ? '—' : (metric === 'rating' ? rating : count).format(value)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
