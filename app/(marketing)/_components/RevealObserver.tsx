'use client';

import { useEffect } from 'react';

/**
 * Fades marketing sections in as they scroll into view. Elements already on screen at load are
 * left alone, so nothing flashes, and nothing is hidden when the visitor prefers reduced motion.
 */
export function RevealObserver() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!('IntersectionObserver' in window)) return;

    const targets = Array.from(
      document.querySelectorAll<HTMLElement>('main > section > *, [data-stagger] > *'),
    );
    const vh = window.innerHeight;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          el.classList.remove('mk-hide');
          observer.unobserve(el);
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );

    for (const el of targets) {
      if (el.getBoundingClientRect().top < vh) continue;
      const parent = el.parentElement;
      if (parent?.hasAttribute('data-stagger')) {
        const i = Array.prototype.indexOf.call(parent.children, el);
        el.style.setProperty('--mk-delay', `${Math.min(i, 5) * 70}ms`);
      }
      el.classList.add('mk-reveal', 'mk-hide');
      observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  return null;
}
