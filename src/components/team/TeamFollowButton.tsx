'use client';

import { useTranslations } from 'next-intl';
import { usePathname } from 'next/navigation';
import { useFollows } from '@/hooks/useFollows';
import { FollowStar } from '@/components/shared/FollowStar';
import { parsedHubPath, parseHubPath } from '@/lib/team/hub-paths';

/** Client follow toggle for a team, for use inside the (server) team page header. */
export function TeamFollowButton({
  teamId,
  teamName,
  logoUrl,
}: {
  teamId: number;
  teamName: string;
  logoUrl?: string | null;
}) {
  const pathname = usePathname();
  const t = useTranslations('homepage');
  const { followedTeams, toggleTeam } = useFollows();
  const followed = followedTeams.has(teamId);
  const hub = parseHubPath(pathname);
  const href = hub ? parsedHubPath(hub.locale, hub, 'overview') : undefined;

  return (
    <FollowStar
      active={followed}
      onToggle={() => toggleTeam(teamId, { n: teamName, h: href, l: logoUrl ?? undefined })}
      label={followed ? t('unfollowAria', { name: teamName }) : t('followAria', { name: teamName })}
      iconClassName="size-5"
    />
  );
}
