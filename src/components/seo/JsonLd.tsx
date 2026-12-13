import type { JsonLdGraph } from '@/lib/seo/jsonld';

/** Renders a JSON-LD graph and escapes characters that could close the script tag. */
export function JsonLd({ graph }: { graph: JsonLdGraph }) {
  const json = JSON.stringify(graph).replace(/</g, '\\u003c');
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
