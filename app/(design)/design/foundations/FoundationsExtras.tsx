'use client';

import { useEffect, useRef, useState } from 'react';
import * as Icons from '@/shared/icons';
import { Bell, Check, Plus, Search, Settings, Sparkles, X } from '@/shared/icons';
import * as FilledIcons from '@/shared/icons/filled';
import { Button } from '@/shared/components/Button';
import { cn } from '@/shared/utils/cn';
import { Block, Frame } from '../shared-bits';

/* Every brand primitive, in both themes. Values are read from the live CSS, so this table cannot drift. */
const PRIMITIVES: { group: string; names: string[] }[] = [
  {
    group: 'Brand',
    names: [
      'bg',
      'surface',
      'surface-elevated',
      'border',
      'text-primary',
      'text-secondary',
      'text-muted',
      'accent',
      'accent-hover',
      'success',
      'warning',
      'danger',
      'info',
    ],
  },
  {
    group: 'Derived steps (WCAG AA)',
    names: [
      'gray-hover',
      'gray-selected',
      'gray-strong',
      'accent-pressed',
      'accent-light',
      'danger-strong',
      'danger-stronger',
      'danger-light',
      'info-light',
      'white',
    ],
  },
  {
    group: 'Theme-dependent (tints, scrims, shadows)',
    names: [
      'overlay',
      'accent-subtle',
      'accent-border',
      'success-text',
      'warning-text',
      'info-text',
      'dot-grid',
      'shadow-raised',
      'shadow-overlay',
    ],
  },
];

function PrimitiveTable() {
  const dark = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<Record<string, [string, string]>>({});
  useEffect(() => {
    if (!dark.current || !light.current) return;
    const d = getComputedStyle(dark.current);
    const l = getComputedStyle(light.current);
    const out: Record<string, [string, string]> = {};
    for (const g of PRIMITIVES)
      for (const n of g.names)
        out[n] = [
          d.getPropertyValue(`--resigna-${n}`).trim(),
          l.getPropertyValue(`--resigna-${n}`).trim(),
        ];
    setValues(out);
  }, []);
  const isColour = (v: string) => /^(#|rgb)/.test(v);
  return (
    <>
      <div ref={dark} data-theme="dark" className="hidden" aria-hidden="true" />
      <div ref={light} data-theme="light" className="hidden" aria-hidden="true" />
      <div className="flex flex-col gap-6">
        {PRIMITIVES.map((g) => (
          <div
            key={g.group}
            className="overflow-hidden rounded-card border border-border bg-surface"
          >
            <p className="border-b border-border px-4 py-2 type-label text-fg-secondary">
              {g.group}
            </p>
            <table className="w-full text-left type-body-sm">
              <thead className="sr-only">
                <tr>
                  <th>Token</th>
                  <th>Dark</th>
                  <th>Light</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {g.names.map((n) => {
                  const [d, l] = values[n] ?? ['', ''];
                  return (
                    <tr key={n}>
                      <td className="w-[34%] px-4 py-1.5 type-code">--resigna-{n}</td>
                      {[d, l].map((v, i) => (
                        <td key={i} className="px-4 py-1.5">
                          <span className="inline-flex max-w-full items-center gap-2 type-code text-fg-secondary">
                            {isColour(v) && (
                              <span
                                className="size-3.5 shrink-0 rounded-xs border border-border-strong"
                                style={{ background: v }}
                              />
                            )}
                            <span className="truncate" title={v}>
                              {v || '…'}
                            </span>
                          </span>
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </>
  );
}

function Motion() {
  const [run, setRun] = useState(0);
  const rows = [
    ['fast', '150 ms', 'duration-fast', 'Hover, colour, small toggles'],
    ['standard', '200 ms', 'duration-standard', 'Menus and dialogs entering'],
    ['slow', '300 ms', 'duration-slow', 'Large layout changes'],
  ] as const;
  return (
    <Frame
      title="Durations"
      note="ease-standard for movement, ease-entrance in, ease-exit out. No bounce."
    >
      <div className="flex flex-col gap-3">
        {rows.map(([name, ms, cls, use]) => (
          <div key={name} className="grid grid-cols-[110px_1fr_auto] items-center gap-4">
            <span className="type-code text-fg">
              {name} · {ms}
            </span>
            <div className="relative h-6 rounded-control bg-layer-hover">
              <div
                className={cn(
                  'absolute top-1 size-4 rounded-xs bg-accent transition-[left] ease-standard',
                  cls,
                  run % 2 === 1 ? 'left-[calc(100%-1.25rem)]' : 'left-1',
                )}
              />
            </div>
            <span className="hidden type-caption text-fg-secondary md:block">{use}</span>
          </div>
        ))}
        <div>
          <Button size="sm" variant="secondary" onClick={() => setRun((r) => r + 1)}>
            Replay
          </Button>
        </div>
      </div>
    </Frame>
  );
}

const ICONS = [
  [12, 'Chevrons, tiny inline marks'],
  [13, 'Chips and next-step arrows'],
  [14, 'Row actions, tabs, close buttons'],
  [15, 'Sidebar and list-row icons (the default in dense UI)'],
  [16, 'Buttons (inside the control)'],
  [20, 'Empty states and notifications'],
] as const;

// One entry per drawing: aliases such as XCircle and CircleX share a component.
const LIBRARY = Array.from(
  new Map(Object.entries(Icons).map(([name, Icon]) => [Icon.displayName ?? name, { name, Icon }])),
).sort(([a], [b]) => a.localeCompare(b));

function IconLibrary() {
  const filled = FilledIcons as Record<string, Icons.LucideIcon>;
  return (
    <Frame title={`Icon library, ${LIBRARY.length} icons`} note="Outline and filled">
      <ul className="grid gap-2 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
        {LIBRARY.map(([id, { name, Icon }]) => {
          const Solid = filled[`${name}Filled`];
          return (
            <li key={id} className="flex items-center gap-2.5 text-fg">
              <Icon size={20} aria-hidden="true" />
              {Solid && <Solid size={20} aria-hidden="true" />}
              <span className="truncate type-code text-fg-secondary">{id}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-5 type-caption text-fg-secondary">
        Meld Icons by IDEO, redrawn from Lucide (ISC licence).
      </p>
    </Frame>
  );
}

export function FoundationsExtras() {
  return (
    <div className="mt-12 flex flex-col gap-12">
      <Block
        id="primitives"
        title="Primitive variables"
        text="The brand values every semantic token is built from. Components never use these directly; they are the only thing a theme overrides. Read live from the stylesheet."
      >
        <PrimitiveTable />
      </Block>

      <Block
        id="elevation"
        title="Elevation and focus"
        text="Borders before shadows. Only things that float get a shadow. Focus is always visible: a 2 px ring in the focus colour, inset inside lists."
      >
        <div className="grid gap-6 md:grid-cols-2">
          <Frame title="Shadows" className="flex flex-wrap items-center gap-6 bg-canvas">
            {[
              ['border only', ''],
              ['shadow-raised', 'shadow-raised'],
              ['shadow-overlay', 'shadow-overlay'],
            ].map(([label, cls]) => (
              <div key={label} className="flex flex-col items-center gap-2">
                <div
                  className={cn(
                    'grid size-20 place-items-center rounded-card border border-border bg-surface-raised type-caption text-fg-secondary',
                    cls,
                  )}
                >
                  card
                </div>
                <span className="type-code text-fg-secondary">{label}</span>
              </div>
            ))}
          </Frame>
          <Frame title="Focus ring" note="Tab to the buttons">
            <div className="flex flex-wrap items-center gap-6">
              <div className="flex flex-col items-start gap-2">
                <button
                  type="button"
                  className="h-8 rounded-control border border-border-strong px-3 text-sm focus-ring"
                >
                  focus-ring
                </button>
                <span className="type-code text-fg-secondary">2 px, 2 px offset</span>
              </div>
              <div className="flex flex-col items-start gap-2">
                <div className="overflow-hidden rounded-control border border-border">
                  <button type="button" className="h-8 px-3 text-sm focus-ring-inset">
                    focus-ring-inset
                  </button>
                </div>
                <span className="type-code text-fg-secondary">inside lists and rows</span>
              </div>
            </div>
          </Frame>
        </div>
      </Block>

      <Block
        id="motion"
        title="Motion"
        text="Fast, quiet, and always honouring prefers-reduced-motion."
      >
        <Motion />
      </Block>

      <Block
        id="icons"
        title="Icons"
        text="Meld Icons: a 24 px grid, a 1.5 px round stroke and softer corners, with a filled version of each for selected or emphasised states. The size follows the context, not the importance. Icons are decorative unless they stand alone, and a standalone icon is always an IconButton with a label."
      >
        <Frame title="Sizes in use">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ICONS.map(([px, use]) => (
              <div key={px} className="flex items-center gap-3">
                <span className="flex w-16 items-center gap-1.5 text-fg">
                  <Search size={px} aria-hidden="true" />
                  <Bell size={px} aria-hidden="true" />
                </span>
                <span>
                  <span className="type-code text-fg">{px} px</span>
                  <span className="block type-caption text-fg-secondary">{use}</span>
                </span>
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-border pt-4 text-fg-secondary">
            {[Plus, Check, X, Settings, Sparkles].map((I, i) => (
              <I key={i} size={16} aria-hidden="true" />
            ))}
            <span className="type-caption">Common marks: add, done, close, settings, AI.</span>
          </div>
        </Frame>
        <div className="mt-6">
          <IconLibrary />
        </div>
      </Block>

      <Block
        id="layout"
        title="Layout dimensions"
        text="The fixed numbers behind every screen. Tailwind's default breakpoints are kept."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="Shell and rows">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 type-body-sm">
              {[
                ['Sidebar', '228 px open, 52 px collapsed'],
                ['Page panel', 'bg-surface, 8 px from the window edge'],
                ['Header bar', '44 px (h-11)'],
                ['List row', '44 px (h-11), edge to edge'],
                ['Column heading row', '32 px (h-8)'],
                ['Property panel', '320 px, from xl up'],
                ['Detail column', 'max-w-3xl, px-6 lg:px-12'],
                ['Dialog', 'sm / md / lg'],
              ].map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="type-code text-fg">{k}</dt>
                  <dd className="text-fg-secondary">{v}</dd>
                </div>
              ))}
            </dl>
          </Frame>
          <Frame title="Breakpoints">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 type-body-sm">
              {[
                ['sm', '640 px'],
                ['md', '768 px, the sidebar starts collapsed below this'],
                ['lg', '1024 px'],
                ['xl', '1280 px, the property panel appears'],
                ['2xl', '1536 px'],
              ].map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="type-code text-fg">{k}</dt>
                  <dd className="text-fg-secondary">{v}</dd>
                </div>
              ))}
            </dl>
          </Frame>
        </div>
      </Block>

      <Block
        id="type-dense"
        title="Type in dense UI"
        text="Rows, navigation and properties use 13 px; meta uses 12 px. Numbers that change use tabular figures. Counts and IDs use Plex Mono."
      >
        <Frame title="Dense sizes">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="text-[13px] font-medium text-fg">13 px medium: row title</p>
              <p className="text-[13px] text-fg-secondary">13 px regular: row description</p>
              <p className="text-xs text-fg-secondary">12 px: meta, dates, counts</p>
              <p className="text-[11px] font-medium text-fg-secondary">11 px: overline, badges</p>
              <p className="text-[10px] font-semibold uppercase text-accent-text">
                10 px caps: tiny marks
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-fg-secondary tabular-nums">
                3 of 7 · 12:41 · P3 · 1,204
              </p>
              <p className="mt-1 type-caption text-fg-secondary">
                Plex Mono with tabular figures for counts, timestamps and IDs.
              </p>
            </div>
          </div>
        </Frame>
      </Block>
    </div>
  );
}
