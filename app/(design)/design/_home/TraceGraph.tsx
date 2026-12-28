'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Sparkles } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { cn } from '@/shared/utils/cn';

type NodeId = string;
type GraphNode = {
  id: NodeId;
  kind: 'Token' | 'Component' | 'Product';
  title: string;
  href: string;
  /** Position on a 1000 x 460 canvas (centre of the node). */
  x: number;
  y: number;
  body: React.ReactNode;
};

const W = 1000;
const H = 460;

const NODES: GraphNode[] = [
  {
    id: 't-accent',
    kind: 'Token',
    title: '--color-accent',
    href: '/design/foundations',
    x: 130,
    y: 90,
    body: <span className="block h-3 w-full rounded-sm bg-accent" aria-hidden="true" />,
  },
  {
    id: 't-radius',
    kind: 'Token',
    title: '--radius-control',
    href: '/design/foundations',
    x: 130,
    y: 230,
    body: <span className="type-code text-fg-secondary">10px</span>,
  },
  {
    id: 't-border',
    kind: 'Token',
    title: '--color-border',
    href: '/design/foundations',
    x: 130,
    y: 370,
    body: (
      <span
        className="block h-3 w-full rounded-sm border border-border bg-surface"
        aria-hidden="true"
      />
    ),
  },
  {
    id: 'c-button',
    kind: 'Component',
    title: 'Button',
    href: '/design/components',
    x: 500,
    y: 90,
    body: (
      <span className="pointer-events-none">
        <Button size="sm" tabIndex={-1}>
          Accept
        </Button>
      </span>
    ),
  },
  {
    id: 'c-badge',
    kind: 'Component',
    title: 'Badge',
    href: '/design/components',
    x: 500,
    y: 230,
    body: (
      <span className="pointer-events-none flex gap-1.5">
        <Badge tone="accent">AI</Badge>
        <Badge tone="success" dot>
          Ready
        </Badge>
      </span>
    ),
  },
  {
    id: 'c-card',
    kind: 'Component',
    title: 'Card',
    href: '/design/components',
    x: 500,
    y: 370,
    body: <span className="type-caption text-fg-secondary">Border first, shadow never</span>,
  },
  {
    id: 'p-suggest',
    kind: 'Product',
    title: 'Suggestion row',
    href: '/design/product',
    x: 870,
    y: 90,
    body: (
      <span className="pointer-events-none flex items-center gap-2 rounded-control border border-dashed border-accent-border px-2 py-1 type-body-sm">
        <Sparkles className="size-3 text-accent-text" aria-hidden="true" /> 4 patterns to review
      </span>
    ),
  },
  {
    id: 'p-quote',
    kind: 'Product',
    title: 'Quote item',
    href: '/design/product',
    x: 870,
    y: 230,
    body: (
      <span className="block border-l-2 border-accent-text pl-2 type-body-sm text-fg-secondary">
        “I never know which notes matter.”
      </span>
    ),
  },
  {
    id: 'p-themes',
    kind: 'Product',
    title: 'Themes · Overview',
    href: '/design/product',
    x: 870,
    y: 370,
    body: <span className="type-caption text-fg-secondary">Screen · uses 9 components</span>,
  },
];

const EDGES: [NodeId, NodeId][] = [
  ['t-accent', 'c-button'],
  ['t-radius', 'c-button'],
  ['t-accent', 'c-badge'],
  ['t-radius', 'c-card'],
  ['t-border', 'c-card'],
  ['c-button', 'p-suggest'],
  ['c-badge', 'p-suggest'],
  ['c-card', 'p-quote'],
  ['c-badge', 'p-quote'],
  ['c-button', 'p-themes'],
  ['c-card', 'p-themes'],
];

/** The hovered node plus everything it is built from (left) and everything built from it (right). */
function traceFrom(id: NodeId): Set<NodeId> {
  const seen = new Set<NodeId>([id]);
  for (const dir of ['up', 'down'] as const) {
    const queue = [id];
    while (queue.length) {
      const cur = queue.pop()!;
      for (const [a, b] of EDGES) {
        const next = dir === 'up' ? (b === cur ? a : null) : a === cur ? b : null;
        if (next && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
  }
  return seen;
}

const nodeById = (id: NodeId) => NODES.find((n) => n.id === id)!;

export function TraceGraph() {
  const [active, setActive] = useState<NodeId | null>(null);
  const lit = active ? traceFrom(active) : null;
  const edgeLit = (a: NodeId, b: NodeId) => (lit ? lit.has(a) && lit.has(b) : false);

  return (
    <div
      className="relative hidden w-full select-none lg:block"
      style={{ aspectRatio: `${W} / ${H}` }}
      onMouseLeave={() => setActive(null)}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="absolute inset-0 size-full"
        aria-hidden="true"
        preserveAspectRatio="none"
      >
        {EDGES.map(([a, b]) => {
          const from = nodeById(a);
          const to = nodeById(b);
          const x1 = from.x + 105;
          const x2 = to.x - 105;
          const mid = (x1 + x2) / 2;
          const on = edgeLit(a, b);
          return (
            <path
              key={`${a}-${b}`}
              d={`M${x1} ${from.y} C ${mid} ${from.y}, ${mid} ${to.y}, ${x2} ${to.y}`}
              fill="none"
              strokeWidth={on ? 2 : 1.25}
              strokeDasharray={on ? undefined : '5 6'}
              className={cn(
                'transition-[stroke,opacity] duration-standard',
                on ? 'stroke-accent-text' : 'stroke-border-strong',
                lit && !on && 'opacity-25',
              )}
            />
          );
        })}
      </svg>
      {NODES.map((n) => {
        const on = lit?.has(n.id);
        return (
          <Link
            key={n.id}
            href={n.href}
            onMouseEnter={() => setActive(n.id)}
            onFocus={() => setActive(n.id)}
            onBlur={() => setActive(null)}
            style={{ left: `${(n.x / W) * 100}%`, top: `${(n.y / H) * 100}%`, width: '21%' }}
            className={cn(
              'absolute -translate-x-1/2 -translate-y-1/2 rounded-card border bg-surface p-3.5 transition-[border-color,background-color,opacity] duration-standard focus-ring',
              on
                ? n.id === active
                  ? 'border-accent-border bg-accent-subtle'
                  : 'border-border-strong'
                : 'border-border',
              lit && !on && 'opacity-40',
            )}
          >
            <span className="type-overline text-fg-muted">{n.kind}</span>
            <span className="mt-0.5 block type-heading-sm">{n.title}</span>
            <span className="mt-2 block">{n.body}</span>
          </Link>
        );
      })}
    </div>
  );
}

/** Small-screen fallback: the same story as a list. */
export function TraceGraphList() {
  return (
    <ol className="grid gap-3 lg:hidden">
      {(['Token', 'Component', 'Product'] as const).map((k) => (
        <li key={k} className="rounded-card border border-border bg-surface p-4">
          <p className="type-overline text-fg-muted">{k}s</p>
          <p className="mt-1 type-body-sm text-fg-secondary">
            {NODES.filter((n) => n.kind === k)
              .map((n) => n.title)
              .join(' · ')}
          </p>
        </li>
      ))}
    </ol>
  );
}
