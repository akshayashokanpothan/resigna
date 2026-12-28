import type { Metadata } from 'next';
import { Download } from '@/shared/icons';
import { DesignSystemReference } from '@/app/(shell)/design-system/DesignSystemReference';
import { DocHeader } from '../DocHeader';

export const metadata: Metadata = { title: 'Brand assets' };

const DOWNLOADS = [
  ['Primary horizontal', '/brand/logo/primary-horizontal-full-color.svg'],
  ['Horizontal, white', '/brand/logo/horizontal-white.svg'],
  ['Horizontal, black', '/brand/logo/horizontal-black.svg'],
  ['Symbol, full colour', '/brand/logo/symbol-only-full-color.svg'],
  ['Symbol, white', '/brand/logo/symbol-white.svg'],
  ['Symbol, black', '/brand/logo/symbol-black.svg'],
  ['Stacked', '/brand/logo/primary-stacked-full-color.svg'],
  ['Wordmark only', '/brand/logo/wordmark-only.svg'],
  ['Trace favicon', '/brand/icons/trace/favicon.svg'],
] as const;

const RULES = [
  [
    'Do',
    [
      'Use the SVG masters, unscaled in proportion.',
      'Keep clear space of one symbol node around the logo.',
      'Use the symbol alone below 24 px of height.',
      'Use the white or black mono logo on photos and busy backgrounds.',
    ],
  ],
  [
    'Don’t',
    [
      'Redraw, recolour, rotate or stretch the logo.',
      'Add shadows, outlines or effects.',
      'Place the full-colour logo on a mid-tone background that fails contrast.',
      'Animate the mark except with the signal loaders.',
    ],
  ],
] as const;

export default function BrandPage() {
  return (
    <>
      <DocHeader eyebrow="Brand assets" title="Logo, symbol and illustrations">
        <p>
          The logo geometry comes from the brand kit and is never altered. In the app it is drawn
          inline so the wordmark uses the loaded Inter.
        </p>
      </DocHeader>

      <section aria-labelledby="dl" className="mb-12">
        <h2 id="dl" className="type-heading-md">
          Logo files
        </h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {DOWNLOADS.map(([label, href]) => (
            <li key={href}>
              <a
                href={href}
                download
                className="flex items-center justify-between gap-2 rounded-control border border-border bg-surface px-3 py-2.5 text-[13px] transition-colors duration-fast hover:border-border-strong hover:bg-layer-hover focus-ring"
              >
                {label}
                <Download className="size-3.5 text-fg-secondary" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="usage" className="mb-12 grid gap-6 md:grid-cols-2">
        <h2 id="usage" className="sr-only">
          Usage rules
        </h2>
        {RULES.map(([t, items]) => (
          <div key={t} className="rounded-card border border-border bg-surface p-5">
            <h3 className="type-heading-sm">{t}</h3>
            <ul className="mt-3 list-disc space-y-2 pl-5 type-body-sm text-fg-secondary">
              {items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <DesignSystemReference parts={['brand']} showHeader={false} />
    </>
  );
}
