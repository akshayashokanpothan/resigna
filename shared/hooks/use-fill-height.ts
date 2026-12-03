'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * A max-height that lets a scrolling panel reach the bottom of the window, on
 * any screen size, instead of a fixed share of it (70vh left a gap on tall
 * monitors; E2E issue #2). The panel's top is measured from the top of the
 * page's scroll area, so scrolling doesn't change the result.
 *
 * Returns a callback ref and the style to put on the same element.
 */
export function useFillHeight({ bottomGap = 16, min = 320 } = {}) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [maxHeight, setMaxHeight] = useState<number | null>(null);
  const ref = useCallback((node: HTMLElement | null) => setEl(node), []);

  useEffect(() => {
    if (!el) return;
    const scroller = el.closest('main') ?? document.scrollingElement;
    const measure = () => {
      const top = el.getBoundingClientRect().top + (scroller?.scrollTop ?? 0);
      setMaxHeight(Math.max(min, Math.floor(window.innerHeight - top - bottomGap)));
    };
    measure();
    window.addEventListener('resize', measure);
    // Banners above the panel (AI bar, notices) can appear after the first paint.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    const content = scroller?.firstElementChild;
    if (observer && content) observer.observe(content);
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [el, bottomGap, min]);

  return { ref, style: maxHeight ? { maxHeight } : undefined };
}
