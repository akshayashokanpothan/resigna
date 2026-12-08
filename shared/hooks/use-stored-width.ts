'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * A panel width the person can change, remembered in this browser. `null` means "not set":
 * the layout then uses its own default width.
 */
export function useStoredWidth(key: string, min: number, max: number) {
  const [width, setWidthState] = useState<number | null>(null);

  useEffect(() => {
    const raw = Number(window.localStorage.getItem(key));
    // Reading the saved width once on mount; localStorage does not exist on the server.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (Number.isFinite(raw) && raw >= min) setWidthState(Math.min(raw, max));
  }, [key, min, max]);

  const setWidth = useCallback(
    (next: number | null, save = true) => {
      const value = next === null ? null : Math.round(Math.min(max, Math.max(min, next)));
      setWidthState(value);
      if (!save) return;
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, String(value));
    },
    [key, min, max],
  );

  return [width, setWidth] as const;
}
