import Link from 'next/link';
import { Badge } from '@/shared/components/Badge';
import { cn } from '@/shared/utils/cn';
import {
  AdminBody,
  AdminHeader,
  BarRow,
  GaChip,
  NoData,
  Panel,
  RangePills,
} from '@/modules/analytics/admin/parts';
import { getHeatmap, getHeatmapPaths, parseDays } from '@/modules/analytics/server/admin-data';

type Device = 'desktop' | 'mobile';

export default async function AdminHeatmapsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; path?: string; device?: string }>;
}) {
  const sp = await searchParams;
  const days = parseDays(sp.days);
  const device: Device = sp.device === 'mobile' ? 'mobile' : 'desktop';
  const paths = await getHeatmapPaths(days);
  const path = sp.path && paths.some((p) => p.path === sp.path) ? sp.path : paths[0]?.path;
  const heat = path ? await getHeatmap(path, days, device) : null;

  // Drawn at the panel's width: x is a share of the width, y is real pixels from the top (a
  // 40px row), so the shape follows the viewport the clicks came from.
  const vw = device === 'mobile' ? 390 : 1280;
  const max = Math.max(1, ...(heat?.cells.map((c) => c.n) ?? [1]));
  const rows = Math.max(8, ...(heat?.cells.map((c) => c.cy + 1) ?? [8]));
  const href = (over: Record<string, string>) =>
    `/admin/heatmaps?${new URLSearchParams({ days: String(days), path: path ?? '', device, ...over })}`;

  return (
    <>
      <AdminHeader title="Heatmaps">
        <GaChip />
        <RangePills base="/admin/heatmaps" days={days} params={{ path, device }} />
      </AdminHeader>
      <AdminBody>
        {!heat || paths.length === 0 ? (
          <Panel title="No clicks yet">
            <NoData>Click positions appear once people use the GA version.</NoData>
          </Panel>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <nav aria-label="Page" className="flex max-w-[70%] flex-wrap gap-1">
                {[...paths.slice(0, 9), ...paths.slice(9).filter((p) => p.path === path)].map(
                  (p) => (
                    <Link
                      key={p.path}
                      href={href({ path: p.path })}
                      aria-current={p.path === path ? 'true' : undefined}
                      className={cn(
                        'rounded-pill px-2.5 py-1 font-mono text-xs focus-ring',
                        p.path === path
                          ? 'bg-layer-selected text-fg'
                          : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
                      )}
                    >
                      {p.path}
                    </Link>
                  ),
                )}
              </nav>
              <nav aria-label="Device" className="ml-auto flex gap-1">
                {(['desktop', 'mobile'] as const).map((d) => (
                  <Link
                    key={d}
                    href={href({ device: d })}
                    aria-current={d === device ? 'true' : undefined}
                    className={cn(
                      'rounded-pill px-2.5 py-1 text-xs capitalize focus-ring',
                      d === device
                        ? 'bg-layer-selected font-medium text-fg'
                        : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
                    )}
                  >
                    {d}
                  </Link>
                ))}
              </nav>
            </div>
            <div className="flex gap-3 max-lg:flex-col">
              <Panel
                title="Click heatmap"
                hint="darker = more clicks · research content is never captured"
                className="min-w-0 flex-1 overflow-x-auto"
              >
                <div
                  className="relative mx-auto overflow-hidden rounded-card border border-border bg-canvas"
                  style={{
                    width: device === 'mobile' ? 390 : '100%',
                    aspectRatio: `${vw} / ${rows * 40}`,
                  }}
                  role="img"
                  aria-label={`Click heatmap for ${path}`}
                >
                  <div
                    className="absolute inset-0 opacity-60"
                    style={{
                      backgroundImage: 'linear-gradient(var(--color-border) 1px, transparent 1px)',
                      backgroundSize: `100% ${100 / (rows / 2.5)}%`,
                    }}
                  />
                  <div className="absolute inset-0" style={{ filter: 'blur(5px)' }}>
                    {heat.cells.map((c) => (
                      <span
                        key={`${c.cx}-${c.cy}`}
                        className="absolute rounded-xs"
                        style={{
                          left: `${c.cx * 2.5}%`,
                          top: `${(c.cy / rows) * 100}%`,
                          width: '2.5%',
                          height: `${100 / rows}%`,
                          background: `color-mix(in srgb, var(--color-warning) ${Math.round(20 + 80 * Math.sqrt(c.n / max))}%, transparent)`,
                        }}
                      />
                    ))}
                  </div>
                </div>
              </Panel>
              <div className="flex w-72 shrink-0 flex-col gap-3 max-lg:w-auto">
                <Panel title="This page" hint={path}>
                  <p className="text-xs text-fg-secondary">Clicks</p>
                  <p className="text-2xl font-semibold text-fg">{heat.clicks.toLocaleString()}</p>
                  <p className="mt-1 text-[13px] text-fg-secondary">
                    {heat.sessions.toLocaleString()} sessions{' '}
                    {heat.rage > 0 && <Badge tone="danger">{heat.rage} rage clicks</Badge>}
                  </p>
                </Panel>
                <Panel title="Top clicked elements" hint="by type, no text">
                  <ul>
                    {heat.elements.map((e) => (
                      <BarRow
                        key={e.element}
                        label={e.element}
                        value={e.n}
                        max={heat.elements[0]?.n ?? 1}
                      />
                    ))}
                  </ul>
                </Panel>
                <Panel title="Scroll depth" hint="sessions reaching">
                  {heat.scroll.length === 0 ? (
                    <NoData>No scroll data.</NoData>
                  ) : (
                    <ul>
                      {heat.scroll.map((s) => (
                        <BarRow
                          key={s.depth}
                          label={`${s.depth}%`}
                          value={s.share}
                          max={100}
                          suffix="%"
                        />
                      ))}
                    </ul>
                  )}
                </Panel>
              </div>
            </div>
          </>
        )}
      </AdminBody>
    </>
  );
}
