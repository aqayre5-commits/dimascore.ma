import { useState } from 'react';

/** Use the original artwork once if a local replacement fails. */
export function useImageFallback(primary: string | null, original: string | null = null) {
  const [failure, setFailure] = useState<{ primary: string; failed: string }>();
  const failed = failure?.primary === primary ? failure?.failed : undefined;
  const src = failed ? (failed === primary && original !== primary ? original : null) : primary;

  function onError() {
    if (primary && src) setFailure({ primary, failed: src });
  }

  function ref(image: HTMLImageElement | null) {
    // The browser may have completed the request before this component hydrates.
    if (image?.complete && image.naturalWidth === 0) onError();
  }

  return { src, onError, ref };
}
