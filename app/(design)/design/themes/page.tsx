import type { Metadata } from 'next';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Logo } from '@/shared/components/Logo';
import { DocHeader } from '../DocHeader';

export const metadata: Metadata = { title: 'Themes' };

const PRIMS = [
  ['canvas', '#0B0D12', '#F3F5F8'],
  ['surface', '#11151C', '#FFFFFF'],
  ['fg', '#F5F7FA', '#11151C'],
  ['fg-secondary', '#9AA5B1', '#465162'],
  ['accent', '#6E5CF6', '#5A49E6'],
  ['accent-text', '#8B7CFF', '#4F3FD6'],
  ['border-strong', '#636D7E', '#7A8394'],
] as const;

function Mini({ theme }: { theme: 'light' | 'dark' }) {
  return (
    <div
      data-theme={theme}
      className="overflow-hidden rounded-card border border-border bg-canvas text-fg"
    >
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <Logo height={16} />
        <span className="ml-auto type-caption text-fg-secondary">
          {theme === 'dark' ? 'Dark' : 'Light'}
        </span>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-[1fr_1.4fr]">
        <div className="flex flex-col gap-1 text-[13px]">
          {['Home', 'Projects', 'Research'].map((n, i) => (
            <span
              key={n}
              className={
                i === 1
                  ? 'rounded-control bg-layer-selected px-2.5 py-1.5 font-medium'
                  : 'rounded-control px-2.5 py-1.5 text-fg-secondary'
              }
            >
              {n}
            </span>
          ))}
        </div>
        <div className="rounded-control border border-border bg-surface p-3">
          <p className="type-heading-sm">Checkout interviews</p>
          <p className="mt-1 type-body-sm text-fg-secondary">12 sources · 48 observations</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge tone="accent">Insight</Badge>
            <Badge tone="success">Accepted</Badge>
            <Badge tone="warning">Needs review</Badge>
          </div>
          <div className="mt-3 flex gap-2">
            <Button size="sm">Find patterns</Button>
            <Button size="sm" variant="secondary">
              Share
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ThemesPage() {
  return (
    <>
      <DocHeader eyebrow="Themes" title="Light and dark from one set of tokens">
        <p>
          Resigna ships Dark (the original) and Light, with a Light / Dark / System choice in
          Settings. Light overrides only the brand primitives; every semantic token and component
          follows, so components never branch on theme.
        </p>
      </DocHeader>

      <div className="grid gap-6 lg:grid-cols-2">
        <Mini theme="dark" />
        <Mini theme="light" />
      </div>

      <section className="mt-12" aria-labelledby="prims">
        <h2 id="prims" className="type-heading-md">
          Primitive values per theme
        </h2>
        <div className="mt-5 overflow-hidden rounded-card border border-border bg-surface">
          <table className="w-full text-left type-body-sm">
            <thead className="border-b border-border text-fg-secondary">
              <tr>
                <th className="px-4 py-2 font-medium">Token</th>
                <th className="px-4 py-2 font-medium">Dark</th>
                <th className="px-4 py-2 font-medium">Light</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {PRIMS.map(([n, d, l]) => (
                <tr key={n}>
                  <td className="px-4 py-2 type-code">{n}</td>
                  <td className="px-4 py-2">
                    <span className="inline-flex items-center gap-2 type-code text-fg-secondary">
                      <span
                        className="size-3.5 rounded-xs border border-border-strong"
                        style={{ background: d }}
                      />
                      {d}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <span className="inline-flex items-center gap-2 type-code text-fg-secondary">
                      <span
                        className="size-3.5 rounded-xs border border-border-strong"
                        style={{ background: l }}
                      />
                      {l}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-12 grid gap-6 md:grid-cols-2" aria-label="How themes work">
        <div className="rounded-card border border-border bg-surface p-5">
          <h3 className="type-heading-sm">How it works</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 type-body-sm text-fg-secondary">
            <li>
              <span className="type-code text-fg">data-theme</span> is set on the page before first
              paint, so there is no flash.
            </li>
            <li>It also works on any element, which is how the two previews above are made.</li>
            <li>System follows the operating system and updates live.</li>
            <li>Illustrations have a light copy; the logo inks follow the tokens.</li>
          </ul>
        </div>
        <div className="rounded-card border border-border bg-surface p-5">
          <h3 className="type-heading-sm">Contrast, tested</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 type-body-sm text-fg-secondary">
            <li>Body and secondary text at least 4.5:1 on canvas, surface and raised.</li>
            <li>Accent and status copy at least 4.5:1 on every layer.</li>
            <li>Control borders at least 3:1 (WCAG 1.4.11).</li>
            <li>White on accent and danger buttons at least 4.5:1.</li>
          </ul>
        </div>
      </section>
    </>
  );
}
