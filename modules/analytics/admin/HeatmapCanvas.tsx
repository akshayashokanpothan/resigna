import type { Heatmap, PageLayout, PageScreen } from '../server/admin-data';

/**
 * Drawn at the container's width: x is a share of the width, y is real pixels from the top
 * (a 40px row), so the shape follows the viewport the clicks came from.
 */
export function HeatmapCanvas({
  heat,
  device,
  path,
  layout,
  screen,
}: {
  heat: Heatmap;
  device: 'desktop' | 'mobile';
  path: string;
  layout?: PageLayout | null;
  screen?: PageScreen | null;
}) {
  const vw = device === 'mobile' ? 390 : 1280;
  const max = Math.max(1, ...heat.cells.map((c) => c.n));
  const rows = Math.max(
    8,
    ...heat.cells.map((c) => c.cy + 1),
    layout ? Math.ceil(layout.vh / 40) : 0,
  );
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
      {screen && (
        // eslint-disable-next-line @next/next/no-img-element -- signed private image, not optimisable
        <img
          src={screen.url}
          alt=""
          className="absolute left-0 top-0 w-full"
          style={{ height: `${(screen.vh / (rows * 40)) * 100}%`, objectFit: 'fill' }}
        />
      )}
      {!screen && layout && (
        <div className="absolute inset-0" aria-hidden="true">
          {layout.boxes.map(([x, y, w, h, k], i) => (
            <span
              key={i}
              className="absolute"
              style={{
                left: `${x}%`,
                top: `${(y / (rows * 40)) * 100}%`,
                width: `${w}%`,
                height: `${(h / (rows * 40)) * 100}%`,
                border: '1px solid color-mix(in srgb, var(--color-fg-secondary) 45%, transparent)',
                borderRadius: k === 1 ? 6 : k === 0 ? 8 : 3,
                background:
                  k === 1
                    ? 'color-mix(in srgb, var(--color-fg-secondary) 24%, transparent)'
                    : k === 3
                      ? 'color-mix(in srgb, var(--color-fg-secondary) 34%, transparent)'
                      : k === 2 || k === 4
                        ? 'color-mix(in srgb, var(--color-fg-secondary) 14%, transparent)'
                        : 'transparent',
              }}
            />
          ))}
        </div>
      )}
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
                opacity: screen ? 0.28 + 0.4 * t : 0.4 + 0.45 * t,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
