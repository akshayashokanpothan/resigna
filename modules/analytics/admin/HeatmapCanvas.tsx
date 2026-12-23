import type { Heatmap } from '../server/admin-data';

/**
 * Drawn at the container's width: x is a share of the width, y is real pixels from the top
 * (a 40px row), so the shape follows the viewport the clicks came from.
 */
export function HeatmapCanvas({
  heat,
  device,
  path,
}: {
  heat: Heatmap;
  device: 'desktop' | 'mobile';
  path: string;
}) {
  const vw = device === 'mobile' ? 390 : 1280;
  const max = Math.max(1, ...heat.cells.map((c) => c.n));
  const rows = Math.max(8, ...heat.cells.map((c) => c.cy + 1));
  return (
    <div
      className="relative mx-auto overflow-hidden rounded-card border border-border bg-canvas"
      style={{ width: device === 'mobile' ? 390 : '100%', aspectRatio: `${vw} / ${rows * 40}` }}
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
  );
}
