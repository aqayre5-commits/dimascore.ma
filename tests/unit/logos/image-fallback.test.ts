import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useImageFallback as renderImageFallback } from '@/components/shared/useImageFallback';

const state = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('react', () => ({
  useState: () => [
    state.value,
    (next: unknown) => {
      state.value = next;
    },
  ],
}));

const variant = '/logos/players/215998-150.webp';
const provider = 'https://media.api-sports.io/football/players/215998.png';

describe('image retry state', () => {
  beforeEach(() => {
    state.value = undefined;
  });

  it('requests the original once and then returns the placeholder state', () => {
    const first = renderImageFallback(variant, provider);
    expect(first.src).toBe(variant);
    first.onError();
    const retry = renderImageFallback(variant, provider);
    expect(retry.src).toBe(provider);
    retry.onError();
    expect(renderImageFallback(variant, provider).src).toBeNull();
  });

  it('handles errors that happened before hydration', () => {
    const first = renderImageFallback(variant, provider);
    first.ref({ complete: false, naturalWidth: 0 } as HTMLImageElement);
    expect(renderImageFallback(variant, provider).src).toBe(variant);

    first.ref({ complete: true, naturalWidth: 0 } as HTMLImageElement);
    expect(renderImageFallback(variant, provider).src).toBe(provider);
  });

  it('preserves the direct fallback for an original-only image and allows a different image', () => {
    const first = renderImageFallback(provider);
    first.onError();
    expect(renderImageFallback(provider).src).toBeNull();
    expect(renderImageFallback('/logos/players/152444-150.webp').src).toBe(
      '/logos/players/152444-150.webp',
    );
  });
});
