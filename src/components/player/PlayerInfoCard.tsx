import type { ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { RatingSparkline } from '@/components/shared/FormSparkline';
import type { PlayerDetail } from '@/lib/db/queries/player';
import type { Locale } from '@/lib/i18n/config';
import { getLocalizedCountryName } from '@/lib/constants/country-names-i18n';
import { computeAge, isUnderage } from '@/lib/utils/age';
import { INTL_LOCALE } from '@/lib/utils/date';
import type { verifiedPlayerProfile } from '@/lib/player/profile-facts';

interface PlayerInfoCardProps {
  player: PlayerDetail;
  locale: Locale;
  profile: ReturnType<typeof verifiedPlayerProfile>;
}

export function PlayerInfoCard({ player, locale, profile }: PlayerInfoCardProps) {
  const t = useTranslations('playerPage');
  const format = useFormatter();
  const age = computeAge(player.birthDate);
  const underage = isUnderage(player.birthDate);
  const birthCountry = getLocalizedCountryName(player.birthCountryCode, locale);
  const birthPlace = [player.birthPlace, birthCountry].filter(Boolean).join(', ');
  const rows: { label: string; value: ReactNode }[] = [];

  let birth: ReactNode = null;
  if (player.birthDate && !underage) {
    const date = new Date(player.birthDate);
    if (Number.isFinite(date.getTime())) {
      birth = (
        <>
          <time dateTime={player.birthDate}>
            {new Intl.DateTimeFormat(INTL_LOCALE[locale], {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              timeZone: 'UTC',
            }).format(date)}
          </time>
          {age != null && <> ({format.number(age)})</>}
        </>
      );
    }
  }
  if (birth) rows.push({ label: t('dateOfBirth'), value: birth });
  else if (age != null) rows.push({ label: t('age'), value: format.number(age) });
  if (birthPlace) rows.push({ label: t('birthPlace'), value: birthPlace });
  if (player.height && !underage) {
    rows.push({
      label: t('height'),
      value: player.height.includes('cm') ? player.height : `${player.height} cm`,
    });
  }
  if (player.weight && !underage) {
    rows.push({
      label: t('weight'),
      value: player.weight.includes('kg') ? player.weight : `${player.weight} kg`,
    });
  }

  if (profile.clubShirt != null) {
    rows.push({ label: t('clubNumber'), value: format.number(profile.clubShirt) });
  }
  if (profile.preferredFoot) {
    rows.push({ label: t('preferredFoot'), value: t(profile.preferredFoot) });
  }

  if (!rows.length) return null;
  return (
    <section className="player-section">
      <h2>{t('playerInfo')}</h2>
      <dl className="player-info-list player-profile-facts">
        {rows.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function PlayerRecentForm({ lastRatings }: { lastRatings: number[] }) {
  const t = useTranslations('playerPage');
  const tMatch = useTranslations('matchDetail');
  const format = useFormatter();
  const ratings = lastRatings.filter((rating) => Number.isFinite(rating) && rating > 0);
  if (!ratings.length) return null;
  const average = ratings.reduce((total, rating) => total + rating, 0) / ratings.length;

  return (
    <section className="player-section">
      <h2>{tMatch('recentForm')}</h2>
      <div className="player-data-card player-form">
        <div>
          <strong>
            <bdi>
              {format.number(average, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
            </bdi>
          </strong>
          <span>{t('rating')}</span>
        </div>
        {ratings.length > 1 && (
          <span aria-hidden="true">
            <RatingSparkline ratings={ratings} width={112} height={34} />
          </span>
        )}
      </div>
    </section>
  );
}
