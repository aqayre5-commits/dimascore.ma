import type { ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { RatingSparkline } from '@/components/shared/FormSparkline';
import { IntentLink } from '@/components/shared/IntentLink';
import type { PlayerDetail } from '@/lib/db/queries/player';
import type { getPlayerNationalTeams } from '@/lib/db/queries/player-national-teams';
import type { Locale } from '@/lib/i18n/config';
import { teamLabel } from '@/lib/i18n/localized-names';
import { localizedTeamName, type TeamNameKey } from '@/lib/constants/team-names-i18n';
import { getLocalizedCompetitionName } from '@/lib/constants/competition-names-i18n';
import { hubPath } from '@/lib/team/hub-paths';
import { getLocalizedCountryName } from '@/lib/constants/country-names-i18n';
import { computeAge, isUnderage } from '@/lib/utils/age';
import { INTL_LOCALE } from '@/lib/utils/date';
import type { verifiedPlayerProfile } from '@/lib/player/profile-facts';

interface PlayerInfoCardProps {
  player: PlayerDetail;
  locale: Locale;
  profile: ReturnType<typeof verifiedPlayerProfile>;
  nationalTeams: Awaited<ReturnType<typeof getPlayerNationalTeams>>;
}

function nationalTeamLabel(team: TeamNameKey, locale: Locale) {
  const national = { ...team, isNational: true };
  return team.name[locale] || localizedTeamName(national, locale) || teamLabel(national, locale);
}

export function PlayerInfoCard({ player, locale, profile, nationalTeams }: PlayerInfoCardProps) {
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

  if (nationalTeams.squad.length > 0) {
    rows.push({
      label: t('nationalSquad'),
      value: nationalTeams.squad.map((team) => (
        <span className="player-national-team" key={team.id}>
          <IntentLink href={hubPath(locale, 'national', team.slug, 'squad', team.countryCode)}>
            {nationalTeamLabel(team, locale)}
          </IntentLink>
          {team.tournament && (
            <span className="player-muted player-national-team-note">
              {getLocalizedCompetitionName(
                {
                  id: team.tournament.competitionId,
                  name: team.tournament.competitionName,
                  slug: '',
                },
                locale,
              )}{' '}
              <bdi>{team.tournament.seasonYear}</bdi>
            </span>
          )}
        </span>
      )),
    });
  }
  if (nationalTeams.appearances.length > 0) {
    rows.push({
      label: t('nationalAppearances'),
      value: nationalTeams.appearances.map((team) => (
        <span className="player-national-team" key={team.id}>
          <IntentLink href={hubPath(locale, 'national', team.slug, 'overview', team.countryCode)}>
            {nationalTeamLabel(team, locale)}
          </IntentLink>
          {team.latestKickoff && (
            <time
              className="player-muted player-national-team-note"
              dateTime={team.latestKickoff.toISOString().slice(0, 10)}
            >
              {format.dateTime(team.latestKickoff, { dateStyle: 'medium', timeZone: 'UTC' })}
            </time>
          )}
        </span>
      )),
    });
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
