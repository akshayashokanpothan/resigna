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
      <div className="absolute inset-0">
        {heat.cells.map((c) => {
          const t = Math.sqrt(c.n / max);
          // blue (few) -> green -> yellow -> red (many), like a thermal map
          const hue = Math.round(230 - 230 * t);
          const color = `hsl(${hue} 90% 52%)`;
          return (
            <span
              key={`${c.cx}-${c.cy}`}
              className="absolute"
              style={{
                left: `${c.cx * 2.5 + 1.25}%`,
                top: `${((c.cy + 0.5) / rows) * 100}%`,
                width: `${7 + 5 * t}%`,
                aspectRatio: '1',
                transform: 'translate(-50%, -50%)',
                background: `radial-gradient(circle, ${color} 0%, color-mix(in srgb, ${color} 55%, transparent) 40%, transparent 70%)`,
                opacity: 0.55 + 0.4 * t,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
