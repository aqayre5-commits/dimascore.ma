import { useTranslations } from 'next-intl';
import { UserRound } from 'lucide-react';
import { Flag } from '@/components/shared/Flag';
import { IntentLink } from '@/components/shared/IntentLink';
import { PlayerPhoto } from '@/components/shared/PlayerPhoto';
import { TeamMark } from '@/components/shared/TeamMark';
import { getLocalizedCountryName } from '@/lib/constants/country-names-i18n';
import type { PlayerDetail } from '@/lib/db/queries/player';
import type { Locale } from '@/lib/i18n/config';
import { playerProfileName, teamLabel } from '@/lib/i18n/localized-names';
import { teamHref } from '@/lib/team/hub-paths';
import { isUnderage } from '@/lib/utils/age';
import type { verifiedPlayerProfile } from '@/lib/player/profile-facts';
import { PlayerFollowButton } from './PlayerFollowButton';

interface PlayerPageHeaderProps {
  player: PlayerDetail;
  locale: Locale;
  profile: ReturnType<typeof verifiedPlayerProfile>;
}

const positionKeys = {
  Goalkeeper: 'role0',
  Defender: 'role1',
  Midfielder: 'role2',
  Attacker: 'role3',
  Forward: 'role3',
} as const;

export function PlayerPageHeader({ player, locale, profile }: PlayerPageHeaderProps) {
  const t = useTranslations('matchCentre.lineups');
  const tPlayer = useTranslations('playerPage');
  const name = playerProfileName(player, locale);
  const underage = isUnderage(player.birthDate);
  const nationalityName = getLocalizedCountryName(player.nationalityCode, locale);
  const team = player.currentClub;
  const { clubShirt } = profile;
  const teamName = team ? teamLabel(team, locale, team.code ?? '—') : null;
  const positionKey = player.position
    ? positionKeys[player.position as keyof typeof positionKeys]
    : null;
  const position = profile.position
    ? tPlayer(profile.position)
    : positionKey
      ? t(positionKey)
      : player.position;

  return (
    <header className="pl-identity player-identity">
      <div className="player-portrait">
        {underage ? (
          <UserRound className="player-portrait-silhouette" aria-hidden="true" />
        ) : (
          <PlayerPhoto
            src={player.photoUrl}
            status={player.photoStatus}
            name={name}
            firstname={player.firstname}
            lastname={player.lastname}
            size={112}
            className="player-photo"
            rounded={false}
          />
        )}
      </div>
      <div className="player-identity-copy">
        <h1>
          <bdi>{name}</bdi>
        </h1>
        {(position || clubShirt != null) && (
          <div className="player-position">
            {position && <bdi>{position}</bdi>}
            {clubShirt != null && <bdi dir="ltr">#{clubShirt}</bdi>}
          </div>
        )}
        {(teamName || nationalityName) && (
          <div className="player-affiliations">
            {team && teamName && (
              <IntentLink href={teamHref(locale, team)} className="player-affiliation">
                <TeamMark
                  teamId={team.id}
                  src={team.logoUrl}
                  countryCode={team.countryCode}
                  isNational={team.isNational}
                  name={teamName}
                  size={22}
                  className="player-affiliation-mark"
                />
                <bdi>{teamName}</bdi>
              </IntentLink>
            )}
            {nationalityName && (
              <span className="player-affiliation">
                <Flag countryCode={player.nationalityCode} size={22} />
                <bdi>{nationalityName}</bdi>
              </span>
            )}
          </div>
        )}
      </div>
      <PlayerFollowButton playerId={player.id} name={name} slug={player.slug} />
    </header>
  );
}
