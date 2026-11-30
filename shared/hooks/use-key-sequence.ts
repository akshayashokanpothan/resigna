'use client';

import { useEffect, useRef } from 'react';

/** True when the key press is going into a text field, where shortcuts must not fire. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  );
}

/**
 * Runs `callback` when the keys are pressed one after another (e.g. G then S), each within
 * a second of the last, with no modifier keys and not while typing in a field.
 */
export function useKeySequence(keys: string[], callback: () => void, timeoutMs = 1000): void {
  const callbackRef = useRef(callback);
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  const sequence = keys.join(' ').toLowerCase();

  useEffect(() => {
    const wanted = sequence.split(' ');
    let index = 0;
    let last = 0;
    const handler = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      const now = Date.now();
      if (now - last > timeoutMs) index = 0;
      last = now;
      if (event.key.toLowerCase() === wanted[index]) {
        index += 1;
        if (index === wanted.length) {
          index = 0;
          event.preventDefault();
          callbackRef.current();
        }
      } else {
        index = event.key.toLowerCase() === wanted[0] ? 1 : 0;
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [sequence, timeoutMs]);
}
