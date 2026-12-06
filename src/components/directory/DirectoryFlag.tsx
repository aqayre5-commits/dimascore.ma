import { TeamMark } from '@/components/shared/TeamMark';
import { flagImageSrc } from '@/lib/logos/flag-src';
import { proxiedProviderLogoUrl } from '@/lib/logos/provider-proxy';

export function DirectoryFlag({
  country,
  className,
  width,
  height,
}: {
  country: { code: string; name: string; flagUrl: string | null };
  className: string;
  width: number;
  height: number;
}) {
  if (country.code === 'MA') {
    // eslint-disable-next-line @next/next/no-img-element -- small same-origin SVG
    return <img alt="" className={className} src="/flags/ma.svg" width={width} height={height} />;
  }

  const src = country.flagUrl || flagImageSrc({ countryCode: country.code, isNational: true });
  return (
    <TeamMark
      alt=""
      className={className}
      src={src && proxiedProviderLogoUrl(src)}
      size={width}
      name={country.name}
    />
  );
}
