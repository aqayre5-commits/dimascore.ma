import assets from './football-image-assets.json';
import { botolaCrestVariants, botolaPortraitVariants } from './botola-image-variants';

const crestIds = new Set(assets.crests.ids);
const portraitIds = new Set(assets.players.ids);
const localCrest = /^\/logos\/teams\/(\d+)\.svg$/;
const providerPortrait = /^https:\/\/media\.api-sports\.io\/football\/players\/(\d+)\.png$/;

function responsiveVariants(directory: 'teams' | 'players', id: number, widths: number[]) {
  const path = `/logos/${directory}/${id}`;
  return {
    src: `${path}-${widths.at(-1)}.webp`,
    srcSet: widths.map((width) => `${path}-${width}.webp ${width}w`).join(', '),
  };
}

export function crestImageVariants(src: string | null, slot?: number) {
  const botola = botolaCrestVariants(src, slot);
  if (botola) return botola;
  if (!src || slot == null || slot > 32) return null;
  const id = Number(localCrest.exec(src)?.[1]);
  return crestIds.has(id) ? responsiveVariants('teams', id, assets.crests.widths) : null;
}

export function portraitImageVariants(src: string) {
  const botola = botolaPortraitVariants(src);
  if (botola) return botola;
  const id = Number(providerPortrait.exec(src)?.[1]);
  return portraitIds.has(id) ? responsiveVariants('players', id, assets.players.widths) : null;
}
