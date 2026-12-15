'use client';

import { useTranslations } from 'next-intl';
import { Star } from 'lucide-react';
import { useFollows } from '@/hooks/useFollows';

export function PlayerFollowButton({
  playerId,
  name,
  slug,
}: {
  playerId: number;
  name: string;
  slug: string;
}) {
  const t = useTranslations('homepage');
  const tPlayer = useTranslations('playerPage');
  const { followedPlayers, togglePlayer } = useFollows();
  const active = followedPlayers.has(playerId);

  return (
    <button
      type="button"
      className="player-follow"
      aria-pressed={active}
      aria-label={t(active ? 'unfollowAria' : 'followAria', { name })}
      onClick={() => togglePlayer(playerId, { n: name, slug })}
    >
      <Star className="player-follow-icon" aria-hidden="true" />
      <span>{tPlayer(active ? 'following' : 'follow')}</span>
    </button>
  );
}
