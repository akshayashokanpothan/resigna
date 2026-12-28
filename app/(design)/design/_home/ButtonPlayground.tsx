'use client';

import { useState } from 'react';
import { ArrowRight, Check, Copy } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { cn } from '@/shared/utils/cn';

const VARIANTS = ['primary', 'secondary', 'tertiary', 'ghost', 'danger'] as const;
const SIZES = ['sm', 'md', 'lg'] as const;
const STATES = ['default', 'disabled', 'pending'] as const;

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="border-b border-border px-4 py-3">
      <p className="type-overline text-fg-muted">{label}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={value === o}
            onClick={() => onChange(o)}
            className={cn(
              'h-7 rounded-control border px-2.5 text-xs font-medium capitalize transition-colors duration-fast focus-ring',
              value === o
                ? 'border-accent-border bg-accent-subtle text-accent-text'
                : 'border-border text-fg-secondary hover:bg-layer-hover',
            )}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ButtonPlayground() {
  const [variant, setVariant] = useState<(typeof VARIANTS)[number]>('primary');
  const [size, setSize] = useState<(typeof SIZES)[number]>('md');
  const [state, setState] = useState<(typeof STATES)[number]>('default');
  const [icon, setIcon] = useState(false);
  const [label, setLabel] = useState('Accept evidence');
  const [copied, setCopied] = useState(false);

  const code = `<Button variant="${variant}" size="${size}"${state === 'disabled' ? ' disabled' : ''}${
    state === 'pending' ? ' isLoading loadingText="Saving…"' : ''
  }${icon ? ' trailingIcon={ArrowRight}' : ''}>\n  ${label}\n</Button>`;

  return (
    <section aria-labelledby="pg" className="mb-12">
      <h2 id="pg" className="type-heading-md">
        Playground
      </h2>
      <p className="mt-1 type-body text-fg-secondary">
        Change the properties and copy the code. This is the real Button.
      </p>
      <div className="mt-5 grid gap-4 xl:grid-cols-[1fr_300px]">
        <div className="flex flex-col gap-4">
          <div
            className="grid min-h-56 place-items-center rounded-card border border-border bg-surface"
            style={{
              backgroundImage: 'radial-gradient(var(--color-border) 1px, transparent 1px)',
              backgroundSize: '16px 16px',
            }}
          >
            <Button
              variant={variant}
              size={size}
              disabled={state === 'disabled'}
              isLoading={state === 'pending'}
              loadingText="Saving…"
              trailingIcon={icon ? ArrowRight : undefined}
            >
              {label || 'Label'}
            </Button>
          </div>
          <div className="rounded-card border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border px-4 py-2">
              <span className="type-label">React</span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(code);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="inline-flex h-7 items-center gap-1.5 rounded-control px-2 type-caption text-fg-secondary hover:bg-layer-hover focus-ring"
              >
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="overflow-x-auto p-4 type-code text-fg-secondary">{code}</pre>
          </div>
        </div>
        <div className="rounded-card border border-border bg-surface">
          <p className="border-b border-border px-4 py-3 type-label">Properties</p>
          <Segmented label="Variant" options={VARIANTS} value={variant} onChange={setVariant} />
          <Segmented label="Size" options={SIZES} value={size} onChange={setSize} />
          <Segmented label="State" options={STATES} value={state} onChange={setState} />
          <div className="border-b border-border px-4 py-3">
            <label className="flex items-center justify-between type-body-sm">
              Trailing icon
              <input
                type="checkbox"
                checked={icon}
                onChange={(e) => setIcon(e.target.checked)}
                className="size-4 accent-[var(--color-accent)]"
              />
            </label>
          </div>
          <div className="px-4 py-3">
            <label className="type-overline text-fg-muted" htmlFor="pg-label">
              Label
            </label>
            <input
              id="pg-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="mt-2 h-8 w-full rounded-control border border-border-strong bg-canvas px-3 text-sm focus-ring"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
