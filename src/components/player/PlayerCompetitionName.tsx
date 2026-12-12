import { IntentLink } from '@/components/shared/IntentLink';

export function PlayerCompetitionName({
  name,
  edition,
  href,
}: {
  name: string;
  edition: string;
  href?: string;
}) {
  if (!href || !name) return <bdi>{name || '—'}</bdi>;

  return (
    <IntentLink className="player-competition-link" href={href} aria-label={`${name} · ${edition}`}>
      <bdi>{name}</bdi>
    </IntentLink>
  );
}
