import Link from 'next/link';
import {
  ArrowRight,
  Boxes,
  Contrast,
  Layers,
  Palette,
  PanelsTopLeft,
  Shapes,
  Type,
} from 'lucide-react';
import { LogoSymbol } from '@/shared/components/Logo';

const PRINCIPLES = [
  [
    'Calm, evidence first',
    'Neutral layers. Indigo only for actions, focus and signals, so the research stays the loudest thing on screen.',
  ],
  ['Borders before shadows', 'Shadows are only for things that float: menus, dialogs, toasts.'],
  [
    'Every screen has three states',
    'Loading, empty and error are designed, not afterthoughts. Loading is a skeleton, or the signal loader when Resigna is making sense of research.',
  ],
  [
    'Accessible by default',
    'WCAG 2.2 AA contrast in both themes, visible focus, full keyboard support, correct semantics.',
  ],
  [
    'Fast, quiet motion',
    '150, 200 and 300 ms. Opacity and small moves, no bounce. Reduced motion is honoured everywhere.',
  ],
] as const;

const SECTIONS = [
  {
    href: '/design/foundations',
    title: 'Foundations',
    text: 'Colour tokens with live contrast, type scale, radius, spacing, motion.',
    Icon: Palette,
  },
  {
    href: '/design/themes',
    title: 'Themes',
    text: 'Light and dark side by side, and how one set of tokens drives both.',
    Icon: Contrast,
  },
  {
    href: '/design/components',
    title: 'Components',
    text: 'Buttons, forms, tabs, menus, dialogs and loading, with every state.',
    Icon: Layers,
  },
  {
    href: '/design/patterns',
    title: 'Patterns',
    text: 'Page layout, list rows, AI suggestions, evidence, and how we write.',
    Icon: PanelsTopLeft,
  },
  {
    href: '/design/brand',
    title: 'Brand assets',
    text: 'Logo, symbol, illustrations and the rules for using them.',
    Icon: Shapes,
  },
] as const;

const STATS = [
  ['2', 'themes: light and dark'],
  ['AA', 'WCAG 2.2 contrast, tested'],
  ['3', 'token tiers'],
  ['40+', 'components and states'],
] as const;

export default function DesignOverviewPage() {
  return (
    <>
      <div className="mb-12 flex flex-col gap-6 rounded-dialog border border-border bg-surface p-8 md:flex-row md:items-center md:justify-between">
        <div className="max-w-xl">
          <p className="type-overline text-accent-text">Resigna Trace · design system v1.0</p>
          <h1 className="mt-3 text-[40px] font-semibold leading-[1.1] tracking-[-0.03em]">
            One system for turning research into signal.
          </h1>
          <p className="mt-4 type-body text-fg-secondary">
            The tokens, components and patterns behind every Resigna screen. Built to the quality
            bar of IBM Carbon: semantic tokens, every state covered, keyboard and screen reader
            support, and documentation that matches the code.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/design/components"
              className="inline-flex h-9 items-center gap-2 rounded-control bg-accent px-4 text-sm font-medium text-white transition-colors duration-fast hover:bg-accent-hover focus-ring"
            >
              Browse components <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/design/foundations"
              className="inline-flex h-9 items-center rounded-control border border-border-strong px-4 text-sm font-medium transition-colors duration-fast hover:bg-layer-hover focus-ring"
            >
              See the tokens
            </Link>
          </div>
        </div>
        <div className="grid size-40 shrink-0 place-items-center self-center rounded-card border border-border bg-canvas">
          <LogoSymbol size={88} />
        </div>
      </div>

      <dl className="mb-12 grid grid-cols-2 gap-4 md:grid-cols-4">
        {STATS.map(([n, label]) => (
          <div key={label} className="rounded-card border border-border bg-surface p-4">
            <dt className="sr-only">{label}</dt>
            <dd className="text-2xl font-semibold tracking-[-0.02em]">{n}</dd>
            <dd className="mt-1 type-caption text-fg-secondary">{label}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="explore" className="mb-14">
        <h2 id="explore" className="type-heading-md">
          Explore
        </h2>
        <ul className="mt-5 grid gap-4 md:grid-cols-2">
          {SECTIONS.map(({ href, title, text, Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="group flex h-full gap-4 rounded-card border border-border bg-surface p-5 transition-colors duration-fast hover:border-border-strong hover:bg-layer-hover focus-ring"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-control bg-accent-subtle text-accent-text">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span>
                  <span className="flex items-center gap-1 type-heading-sm">
                    {title}
                    <ArrowRight
                      className="size-3.5 opacity-0 transition-opacity duration-fast group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="mt-1 block type-body-sm text-fg-secondary">{text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="principles">
        <h2 id="principles" className="type-heading-md">
          Principles
        </h2>
        <ol className="mt-5 divide-y divide-border rounded-card border border-border bg-surface">
          {PRINCIPLES.map(([t, d], i) => (
            <li
              key={t}
              className="grid grid-cols-[32px_1fr] gap-3 p-5 md:grid-cols-[32px_240px_1fr]"
            >
              <span className="type-code text-fg-secondary">{String(i + 1).padStart(2, '0')}</span>
              <h3 className="type-heading-sm">{t}</h3>
              <p className="col-span-2 type-body-sm text-fg-secondary md:col-span-1">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <p className="mt-10 flex items-center gap-2 type-caption text-fg-secondary">
        <Type className="size-3.5" aria-hidden="true" />
        Inter for the interface, IBM Plex Mono for data and code.
      </p>
    </>
  );
}
