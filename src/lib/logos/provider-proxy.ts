export const PROVIDER_LOGO_ORIGIN = 'https://media.api-sports.io';

const FOOTBALL_PNG = /^\/football\/(teams|leagues|players|venues)\/[1-9]\d{0,9}\.png$/;
const COUNTRY_SVG = /^\/flags\/[a-z]{2}(?:-[a-z]{3})?\.svg$/;

export type ProviderLogoMime = 'image/png' | 'image/svg+xml';

export function providerLogoMime(pathname: string): ProviderLogoMime | null {
  if (FOOTBALL_PNG.test(pathname)) return 'image/png';
  if (COUNTRY_SVG.test(pathname)) return 'image/svg+xml';
  return null;
}
