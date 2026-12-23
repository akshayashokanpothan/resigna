import Link from 'next/link';
import { cn } from '@/shared/utils/cn';
import { Badge } from '@/shared/components/Badge';

/** Header bar of an admin page: title on the left, controls on the right (h-11, as in the app). */
export function AdminHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="flex h-11 shrink-0 items-center gap-3 border-b border-border px-4">
      <h1 className="text-[13px] font-semibold text-fg">{title}</h1>
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </header>
  );
}

export function AdminBody({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">{children}</div>;
}

export function GaChip() {
  return (
    <Badge tone="success" dot>
      GA only
    </Badge>
  );
}

/** 7 / 30 / 90 day switch. Plain links, so it works without client code. */
export function RangePills({
  base,
  days,
  params = {},
}: {
  base: string;
  days: number;
  params?: Record<string, string | undefined>;
}) {
  return (
    <nav aria-label="Date range" className="flex gap-1">
      {[7, 30, 90].map((d) => {
        const qs = new URLSearchParams(
          Object.entries({ ...params, days: String(d) }).filter(([, v]) => v) as [string, string][],
        );
        return (
          <Link
            key={d}
            href={`${base}?${qs}`}
            aria-current={d === days ? 'true' : undefined}
            className={cn(
              'rounded-pill px-2.5 py-1 text-xs focus-ring',
              d === days
                ? 'bg-layer-selected font-medium text-fg'
                : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
            )}
          >
            {d} days
          </Link>
        );
      })}
    </nav>
  );
}

export function Panel({
  title,
  hint,
  children,
  className,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-card border border-border bg-surface p-4', className)}>
      <h2 className="mb-3 flex items-baseline justify-between text-[13px] font-semibold text-fg">
        {title}
        {hint && <span className="text-xs font-normal text-fg-secondary">{hint}</span>}
      </h2>
      {children}
    </section>
  );
}

export function NoData({ children }: { children?: React.ReactNode }) {
  return (
    <p className="py-6 text-center type-body-sm text-fg-secondary">
      {children ?? 'No data yet. Events appear here once people use the GA version.'}
    </p>
  );
}

export function Kpi({
  label,
  value,
  delta,
  series,
  plain,
}: {
  label: string;
  value: string;
  delta?: { text: string; up: boolean } | null;
  series?: number[];
  /** No comparison text when there is no earlier period to compare with. */
  plain?: boolean;
}) {
  return (
    <div className="rounded-card border border-border bg-surface px-4 py-3">
      <p className="text-xs text-fg-secondary">{label}</p>
      <p className="my-0.5 text-2xl font-semibold text-fg">{value}</p>
      <div className="flex items-end justify-between gap-2">
        <span
          className={cn(
            'text-xs',
            delta ? (delta.up ? 'text-success-text' : 'text-danger-text') : 'text-fg-secondary',
          )}
        >
          {delta?.text ?? (plain ? '' : 'No earlier period yet')}
        </span>
        {series && series.length > 1 && <Sparkline values={series} />}
      </div>
    </div>
  );
}

export function Sparkline({
  values,
  w = 96,
  h = 26,
}: {
  values: number[];
  w?: number;
  h?: number;
}) {
  const max = Math.max(1, ...values);
  const pts = values
    .map(
      (v, i) =>
        `${((i * w) / (values.length - 1)).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`,
    )
    .join(' ');
  return (
    <svg width={w} height={h} aria-hidden="true">
      <polyline points={pts} fill="none" stroke="var(--color-accent)" strokeWidth="1.6" />
    </svg>
  );
}

/** Two-series line chart (visitors solid, sessions dashed) with a light grid. */
export function LineChart({
  data,
  h = 170,
}: {
  data: { d: string; visitors: number; sessions: number }[];
  h?: number;
}) {
  const w = 600;
  const max = Math.max(1, ...data.flatMap((p) => [p.visitors, p.sessions]));
  const x = (i: number) => (data.length > 1 ? (i * (w - 8)) / (data.length - 1) + 4 : w / 2);
  const y = (v: number) => h - 20 - (v / max) * (h - 36);
  const line = (key: 'visitors' | 'sessions') =>
    data.map((p, i) => `${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
  return (
    <figure>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full"
        role="img"
        aria-label="Visitors and sessions per day"
      >
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1="0" x2={w} y1={y(max * t)} y2={y(max * t)} stroke="var(--color-border)" />
            <text x="0" y={y(max * t) - 3} fontSize="10" fill="var(--color-fg-secondary)">
              {Math.round(max * t)}
            </text>
          </g>
        ))}
        <polyline
          points={line('visitors')}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="2"
        />
        <polyline
          points={line('sessions')}
          fill="none"
          stroke="var(--color-fg-secondary)"
          strokeWidth="2"
          strokeDasharray="4 3"
        />
        {data.length > 0 && (
          <>
            <text x="4" y={h - 4} fontSize="10" fill="var(--color-fg-secondary)">
              {data[0]?.d ?? ''.slice(5)}
            </text>
            <text
              x={w - 4}
              y={h - 4}
              fontSize="10"
              textAnchor="end"
              fill="var(--color-fg-secondary)"
            >
              {data[data.length - 1]?.d ?? ''.slice(5)}
            </text>
          </>
        )}
      </svg>
      <figcaption className="mt-1 text-xs text-fg-secondary">
        <span className="text-accent-text">━</span> Visitors · <span>╍</span> Sessions
      </figcaption>
    </figure>
  );
}

export function BarRow({
  label,
  value,
  max,
  suffix,
}: {
  label: string;
  value: number;
  max: number;
  suffix?: string;
}) {
  return (
    <li className="mb-2.5 last:mb-0">
      <div className="mb-1 flex justify-between gap-3 text-[13px]">
        <span className="truncate text-fg">{label}</span>
        <span className="shrink-0 text-fg-secondary">
          {value.toLocaleString()}
          {suffix}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-pill bg-layer-selected">
        <div
          className="h-full rounded-pill bg-accent"
          style={{ width: `${max ? Math.max(2, (value / max) * 100) : 0}%` }}
        />
      </div>
    </li>
  );
}

export const th =
  'px-2 py-1.5 text-left text-xs font-medium text-fg-secondary border-b border-border';
export const td =
  'px-2 py-2 text-[13px] text-fg-secondary border-b border-border [tr:last-child_&]:border-0';
