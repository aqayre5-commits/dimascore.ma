import Link from 'next/link';
import { cn } from '@/lib/utils';
import { BASE_URL } from '@/lib/constants/site';
import { useTranslations } from 'next-intl';

export interface BreadcrumbSegment {
  label: string;
  href?: string;
}

interface SeoBreadcrumbProps {
  segments: BreadcrumbSegment[];
  /**
   * Render a minimal, faint, single-line row at all breakpoints to reclaim
   * space. Kept visible for orientation/back-nav; the JSON-LD below is what
   * search engines consume and is unaffected by this flag.
   */
  compact?: boolean;
  /** Keep the entire trail visible by allowing it to wrap on narrow screens. */
  wrap?: boolean;
  /**
   * Emit the BreadcrumbList JSON-LD from this component. Default true. Set false on pages that
   * fold the breadcrumb into a single page-level `@graph` (via `buildBreadcrumbList`) so the trail
   * is not double-emitted — the visible row still renders.
   */
  emitJsonLd?: boolean;
}

/**
 * SEO breadcrumb with schema.org BreadcrumbList JSON-LD.
 * Last segment is non-clickable (current page). Server component.
 */
export function SeoBreadcrumb({
  segments,
  compact = false,
  wrap = false,
  emitJsonLd = true,
}: SeoBreadcrumbProps) {
  const tShared = useTranslations('shared');
  // BreadcrumbList rules: every ListItem except the last requires an absolute `item` URL. The
  // visible trail can include an unlinkable node (e.g. a country with no landing page) — drop
  // such non-last hrefless nodes from the JSON-LD and renumber so it stays valid, and emit
  // `item` as an absolute URL (relative hrefs are flagged "Invalid URL in field 'id'").
  const schemaSegments = segments.filter((seg, i) => seg.href || i === segments.length - 1);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: schemaSegments.map((seg, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: seg.label,
      ...(seg.href
        ? { item: seg.href.startsWith('http') ? seg.href : `${BASE_URL}${seg.href}` }
        : {}),
    })),
  };

  return (
    <nav aria-label={tShared('breadcrumb')} className={cn('px-4', compact ? 'py-px' : 'py-1')}>
      <ol
        className={cn(
          'flex items-center',
          wrap && 'flex-wrap',
          compact
            ? 'gap-0.5 text-[10px] leading-none text-text-tertiary'
            : 'gap-1.5 text-[13px] text-text-secondary',
        )}
      >
        {segments.map((seg, i) => (
          <li
            key={i}
            className={cn(
              'flex items-center gap-1',
              !compact && !wrap && i > 0 && i < segments.length - 1 && 'hidden md:flex',
            )}
          >
            {i > 0 && (
              <span aria-hidden="true" className="text-text-tertiary">
                ›
              </span>
            )}
            {seg.href ? (
              <Link
                href={seg.href}
                className="transition-colors hover:text-text-primary hover:underline"
              >
                {seg.label}
              </Link>
            ) : (
              <span aria-current={i === segments.length - 1 ? 'page' : undefined}>{seg.label}</span>
            )}
          </li>
        ))}
      </ol>
      {emitJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />
      )}
    </nav>
  );
}
