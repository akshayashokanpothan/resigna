'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronDown, FolderKanban } from '@/shared/icons';
import { cn } from '@/shared/utils/cn';

interface AskBoxProps {
  projects: { projectId: string; projectName: string }[];
  onAsk: (question: string, scopeId: string | null) => void;
  /** lg on Home and the empty R-Agent page; md under a conversation. */
  size?: 'lg' | 'md';
  autoFocus?: boolean;
  busy?: boolean;
  placeholder?: string;
  /** Filled in from outside, e.g. when a suggestion is picked. */
  value?: string;
  onValueChange?: (value: string) => void;
}

/**
 * The R-Agent ask box: a question, an optional project to limit it to, and send.
 * Enter sends; Shift+Enter starts a new line.
 */
export function AskBox({
  projects,
  onAsk,
  size = 'lg',
  autoFocus,
  busy,
  placeholder = 'Ask R-Agent about your research…',
  value,
  onValueChange,
}: AskBoxProps) {
  const [own, setOwn] = useState('');
  const text = value ?? own;
  const setText = onValueChange ?? setOwn;
  const [scope, setScope] = useState<string>('');
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  // Grow with the question, up to a few lines.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const send = () => {
    if (!text.trim() || busy) return;
    onAsk(text.trim(), scope || null);
    setText('');
  };

  return (
    <form
      role="search"
      aria-label="Ask R-Agent"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      className={cn(
        'flex w-full flex-col rounded-card border border-border-strong bg-surface shadow-raised',
        'transition-colors focus-within:border-accent',
      )}
    >
      <textarea
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
        rows={size === 'lg' ? 2 : 1}
        aria-label="Question for R-Agent"
        placeholder={placeholder}
        className={cn(
          'w-full resize-none bg-transparent text-fg outline-none placeholder:text-fg-muted',
          size === 'lg' ? 'px-4 pt-3.5 text-[15px] leading-6' : 'px-3 pt-2.5 text-sm',
        )}
      />
      <div
        className={cn('flex items-center gap-2', size === 'lg' ? 'px-3 pb-3 pt-1' : 'px-2 pb-2')}
      >
        <label className="relative inline-flex h-7 items-center gap-1.5 rounded-control border border-border px-2 text-xs text-fg-secondary transition-colors hover:bg-layer-hover has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-focus">
          <FolderKanban size={13} aria-hidden="true" />
          <span className="sr-only">Search in</span>
          <span aria-hidden="true" className="max-w-40 truncate">
            {projects.find((p) => p.projectId === scope)?.projectName ?? 'All projects'}
          </span>
          <ChevronDown size={12} aria-hidden="true" />
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.projectId} value={p.projectId}>
                {p.projectName}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={!text.trim() || busy}
          aria-label="Ask"
          className={cn(
            'ml-auto inline-flex size-8 items-center justify-center rounded-full bg-accent text-on-accent',
            'transition-colors hover:bg-accent-hover focus-ring',
            'disabled:bg-layer-selected disabled:text-fg-muted',
          )}
        >
          <ArrowUp size={16} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
