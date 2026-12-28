'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Megaphone, X } from '@/shared/icons';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { cn } from '@/shared/utils/cn';

interface Announcement {
  id: string;
  kind: 'info' | 'maintenance' | 'release';
  title: string;
  body: string;
}
const KEY = 'resigna-ann-dismissed';

function readDismissed(): string[] {
  try {
    return JSON.parse(window.sessionStorage.getItem(KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

/**
 * A banner for announcements the Resigna team published in the admin panel. Maintenance notices
 * cannot be closed; notices and releases can, until the browser tab is closed. Row security only
 * returns announcements that are live right now.
 */
export function AnnouncementBanner() {
  // Only bumps a render after a close; the list itself is read from sessionStorage once the
  // announcements have loaded, which only happens in the browser.
  const [, bump] = useState(0);
  const { data } = useQuery({
    queryKey: ['platform-announcements'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data: rows } = await createBrowserSupabaseClient()
        .from('platform_announcements')
        .select('id, kind, title, body')
        .order('starts_at', { ascending: false })
        .limit(3);
      return (rows ?? []) as Announcement[];
    },
  });
  const dismissed = data ? readDismissed() : [];
  const shown = (data ?? []).filter((a) => a.kind === 'maintenance' || !dismissed.includes(a.id));
  if (shown.length === 0) return null;

  const close = (id: string) => {
    try {
      window.sessionStorage.setItem(KEY, JSON.stringify([...dismissed, id]));
    } catch {
      // Private mode: the banner just comes back on reload.
    }
    bump((n) => n + 1);
  };

  return (
    <div className="flex shrink-0 flex-col print:hidden">
      {shown.map((a) => {
        const Icon = a.kind === 'maintenance' ? AlertTriangle : Megaphone;
        return (
          <div
            key={a.id}
            role={a.kind === 'maintenance' ? 'alert' : 'note'}
            className={cn(
              'flex items-center gap-2 border-b border-border px-3 py-1.5 type-caption',
              a.kind === 'maintenance'
                ? 'bg-warning-subtle text-warning-text'
                : 'bg-accent-subtle text-fg',
            )}
          >
            <Icon size={14} aria-hidden="true" className="shrink-0" />
            <p className="min-w-0 flex-1 text-center">
              <span className="font-medium">{a.title}</span>
              {a.body ? <span className="text-fg-secondary"> · {a.body}</span> : null}
            </p>
            {a.kind !== 'maintenance' && (
              <button
                type="button"
                onClick={() => close(a.id)}
                aria-label={`Close: ${a.title}`}
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-control hover:bg-layer-hover focus-ring"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
