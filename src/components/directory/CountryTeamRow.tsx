import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { getTranslations } from 'next-intl/server';
import type { CountryDirectoryTeam, DirectoryCountry } from '@/lib/directory/country';
import { DirectoryFlag } from './DirectoryFlag';

export function CountryTeamRow({
  team,
  country,
  t,
  compact = false,
}: {
  team: CountryDirectoryTeam;
  country?: DirectoryCountry;
  t: Awaited<ReturnType<typeof getTranslations<'countryDirectory'>>>;
  compact?: boolean;
}) {
  const category = t(team.category === 'home-based' ? 'homeBased' : team.category);
  const gender = t(team.isWomen ? 'women' : 'men');
  return (
    <li>
      <Link
        className="country-directory-row"
        data-country-team={team.id}
        href={team.href}
        prefetch={false}
      >
        {country && (
          <DirectoryFlag country={country} className="country-squad-flag" width={25} height={18} />
        )}
        <span className="country-row-copy">
          <strong>
            <bdi>
              {compact && team.category === 'senior'
                ? t(team.isWomen ? 'womenSenior' : 'menSenior')
                : team.name}
            </bdi>
          </strong>
          {!compact && (
            <small>{team.category === 'senior' ? t('seniorCategory', { gender }) : category}</small>
          )}
        </span>
        <ChevronRight aria-hidden="true" className="country-chevron" />
      </Link>
    </li>
  );
}
