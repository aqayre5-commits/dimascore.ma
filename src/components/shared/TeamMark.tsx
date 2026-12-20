'use client';

import { type LogoStatus } from '@/lib/logos/status';
import { compactCompetitionLogoSrc } from '@/lib/constants/competition-logos';
import { compactTeamLogoSrc } from '@/lib/constants/team-logos';
import { crestImageVariants } from '@/lib/logos/football-image-variants';
import { BOTOLA_RAIL_BADGE } from '@/lib/logos/botola-image-variants';
import { FallbackMark, type FallbackMarkProps } from './FallbackMark';
import { useImageFallback } from './useImageFallback';
import { flagImageSrc } from '@/lib/logos/flag-src';

export type TeamMarkProps = FallbackMarkProps & {
  src?: string | null;
  status?: LogoStatus | null;
  isNational?: boolean | null;
  countryCode?: string | null;
  teamId?: number | null;
  alt?: string;
  invert?: boolean;
  /** The page's above-the-fold identity mark. */
  priority?: boolean;
  /** CSS gives this mark a slot of at most 32px when no numeric size is set. */
  compact?: boolean;
  /** Responsive CSS slot for crests with multiple image sizes. */
  imageSizes?: string;
};

/**
 * Country flag or club crest when available, with an inline fallback for
 * missing or broken images. Uses compact art at small sizes where available.
 */
export function TeamMark({
  src,
  status,
  isNational,
  countryCode,
  teamId,
  alt = '',
  invert,
  className,
  size,
  sizeVar,
  compact,
  imageSizes,
  priority,
  ...rest
}: TeamMarkProps) {
  const image = flagImageSrc({ teamId, countryCode, logoUrl: src, isNational, logoStatus: status });
  const compactSize = size ?? (compact ? 32 : undefined);
  const variants = crestImageVariants(image, compactSize);
  const primary =
    variants?.src ?? compactCompetitionLogoSrc(compactTeamLogoSrc(image, compactSize), compactSize);
  const original =
    primary === BOTOLA_RAIL_BADGE.path
      ? BOTOLA_RAIL_BADGE.source
      : primary !== image
        ? image
        : null;
  const { src: display, onError, ref } = useImageFallback(primary, original);
  const responsive = display === variants?.src ? variants : null;

  if (display) {
    const cls = [className, invert ? 'logo-invert' : null].filter(Boolean).join(' ') || undefined;
    const style = sizeVar ? ({ ['--m' as string]: sizeVar } as React.CSSProperties) : undefined;
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={display}
        ref={ref}
        className={cls}
        sizes={responsive ? (imageSizes ?? `${compactSize ?? 150}px`) : undefined}
        srcSet={responsive?.srcSet}
        src={display}
        alt={alt}
        width={size}
        height={size}
        style={style}
        loading={priority || (size && size >= 64) ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
        onError={onError}
      />
    );
  }

  const fallbackClass = [className, 'fallback'].filter(Boolean).join(' ');
  return (
    <FallbackMark
      {...rest}
      title={alt || rest.title}
      className={fallbackClass}
      size={size}
      sizeVar={sizeVar}
      variant={rest.variant ?? 'team'}
    />
  );
}
