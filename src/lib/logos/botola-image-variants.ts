import { providerTeamId } from '@/lib/constants/team-logos';
import assets from './botola-image-assets.json';

// The Botola Pro fixture inventory's raster crests without a verified local vector.
const CRESTS = new Set(assets.teams.ids);
// Provider portraits verified on the published 2026/27 Botola scorer profile pages.
const PORTRAITS = new Set(assets.players.ids);
const PROVIDER_PORTRAIT = /^https:\/\/media\.api-sports\.io\/football\/players\/(\d+)\.png$/;
export const BOTOLA_RAIL_BADGE = assets.railBadge;

function imageVariants(kind: 'teams' | 'players', id: number, defaultWidth: number) {
  const base = `/logos/${kind}/${id}`;
  return {
    src: `${base}-${defaultWidth}.webp`,
    srcSet: assets[kind].widths.map((width) => `${base}-${width}.webp ${width}w`).join(', '),
  };
}

export function botolaCrestVariants(src: string | null, slot?: number) {
  const id = providerTeamId(src);
  if (id == null || !CRESTS.has(id)) return null;

  const defaultWidth = slot == null || slot > 32 ? 150 : slot <= 16 ? 32 : 64;
  return imageVariants('teams', id, defaultWidth);
}

export function botolaPortraitVariants(src: string) {
  const id = Number(src.match(PROVIDER_PORTRAIT)?.[1]);
  if (!PORTRAITS.has(id)) return null;

  return imageVariants('players', id, 150);
}
