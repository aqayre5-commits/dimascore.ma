import { TeamMark } from '@/components/shared/TeamMark';
import { flagImageSrc } from '@/lib/logos/flag-src';

export function DirectoryFlag({
  country,
  className,
  alt = '',
  width,
  height,
}: {
  country: { code: string; name: string; flagUrl: string | null };
  className: string;
  alt?: string;
  width: number;
  height: number;
}) {
  if (country.code === 'MA') {
    // eslint-disable-next-line @next/next/no-img-element -- small same-origin SVG
    return <img alt={alt} className={className} src="/flags/ma.svg" width={width} height={height} />;
  }

  const flag = flagImageSrc({ countryCode: country.code, isNational: true });
  const src = flag?.startsWith('/') ? flag : country.flagUrl || flag;
  return <TeamMark alt={alt} className={className} src={src} size={width} name={country.name} />;
}
