'use client';

import { useEffect, useRef } from 'react';

/**
 * The Lens symbol with its "Focus lock" entrance: brackets draw in from the corners while
 * contracting, the three lines connect in turn, the nodes pop in and the indigo node lights
 * last. Afterwards the brackets follow the pointer with damping, and a dashed ring tightens when
 * the pointer comes close. Click replays. Reduced motion shows the finished symbol, still.
 * Geometry is the approved Lens brand-kit symbol (256 x 256), kept flat: no glow or shadow.
 */
const BRACKETS = [
  'M42 78V52Q42 38 56 38H82',
  'M174 38H200Q214 38 214 52V78',
  'M214 178V204Q214 218 200 218H174',
  'M82 218H56Q42 218 42 204V178',
];
const NODES: ReadonlyArray<readonly [number, number]> = [
  [86, 92],
  [170, 128],
  [86, 164],
];
const EDGES = [
  [0, 1],
  [1, 2],
  [2, 0],
] as const;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const outCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const inOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const outBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

export function LensMark({ className }: { className?: string }) {
  const root = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = root.current;
    if (!svg) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const q = <T extends Element>(s: string) => Array.from(svg.querySelectorAll<T>(s));
    const brackets = q<SVGPathElement>('[data-br]');
    const edges = q<SVGLineElement>('[data-ed]');
    const nodes = q<SVGCircleElement>('[data-nd]');
    const signal = svg.querySelector<SVGCircleElement>('[data-sg]');
    const ring = svg.querySelector<SVGCircleElement>('[data-ring]');
    const frame = svg.querySelector<SVGGElement>('[data-frame]');
    if (!signal || !ring || !frame) return;

    let t = reduce ? 99 : 0;
    let focus = 0;
    let sx = 0;
    let sy = 0;
    let tx = 0;
    let ty = 0;
    let near = 0;
    let last = 0;
    let raf = 0;

    const draw = () => {
      const idle = seg(t, 3.2, 3.8);
      const breathe = reduce ? 0 : Math.sin((t - 3.2) * 1.5708) * 0.012 * idle;
      const scale = 1 + 0.8 * (1 - outCubic(seg(t, 0.1, 1.3)));
      brackets.forEach((b, i) => {
        const p = outCubic(seg(t, 0.1 + i * 0.12, 0.9 + i * 0.12));
        b.setAttribute('stroke-dasharray', `${p} ${1.001 - p}`);
        b.setAttribute('stroke-dashoffset', String(-(0.5 - p / 2)));
        b.setAttribute('opacity', p > 0.001 ? '1' : '0');
      });
      const s = scale * (1 - 0.07 * focus) + breathe;
      frame.setAttribute(
        'transform',
        `translate(${sx * idle} ${sy * idle}) translate(128 128) scale(${s}) translate(-128 -128)`,
      );
      edges.forEach((e, i) => {
        const p = inOut(seg(t, 1.2 + i * 0.3, 1.7 + i * 0.3));
        e.setAttribute('stroke-dasharray', `${p} ${1.001 - p}`);
        e.setAttribute('opacity', p > 0.001 ? '1' : '0');
      });
      nodes.forEach((n, i) => {
        n.setAttribute('r', String(17 * Math.max(0, outBack(seg(t, 1 + i * 0.3, 1.5 + i * 0.3)))));
      });
      const on = seg(t, 2.4, 3.0);
      signal.setAttribute('r', String(11 * Math.max(0, outBack(seg(t, 2.4, 2.9)))));
      signal.setAttribute('fill', on > 0.5 ? '#6366F1' : '#39409A');
      ring.setAttribute('opacity', String(focus * 0.8));
      ring.setAttribute('r', String(200 + (172 - 200) * focus));
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      t += dt;
      focus += (near - focus) * (1 - Math.exp(-dt * 6));
      sx += (tx - sx) * (1 - Math.exp(-dt * 4));
      sy += (ty - sy) * (1 - Math.exp(-dt * 4));
      draw();
      raf = requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      if (reduce || t < 3.2) return;
      const r = svg.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * 256;
      const py = ((e.clientY - r.top) / r.height) * 256;
      const d = Math.hypot(px - 128, py - 128);
      near = d < 135 ? 1 : 0;
      tx = Math.max(-1, Math.min(1, (px - 128) / 50)) * 4;
      ty = Math.max(-1, Math.min(1, (py - 128) / 50)) * 4;
    };
    const onLeave = () => {
      near = 0;
      tx = 0;
      ty = 0;
    };
    const replay = () => {
      if (!reduce) t = 0;
    };

    draw();
    if (!reduce) raf = requestAnimationFrame(tick);
    window.addEventListener('pointermove', onMove);
    document.addEventListener('pointerleave', onLeave);
    svg.addEventListener('click', replay);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      svg.removeEventListener('click', replay);
    };
  }, []);

  const common = {
    fill: 'none',
    stroke: '#fff',
    strokeWidth: 10,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    pathLength: 1,
  };
  return (
    <svg
      ref={root}
      viewBox="-36 -36 328 328"
      role="img"
      aria-label="Lens symbol: viewfinder brackets around three connected points"
      className={className}
    >
      <circle
        data-ring
        cx={128}
        cy={128}
        r={200}
        fill="none"
        stroke="#6366F1"
        strokeWidth={1.5}
        strokeDasharray="2 9"
        strokeLinecap="round"
        opacity={0}
      />
      <g data-frame>
        {BRACKETS.map((d) => (
          <path key={d} data-br d={d} {...common} />
        ))}
      </g>
      {EDGES.map(([a, b]) => (
        <line
          key={`${a}${b}`}
          data-ed
          x1={NODES[a]![0]}
          y1={NODES[a]![1]}
          x2={NODES[b]![0]}
          y2={NODES[b]![1]}
          {...common}
        />
      ))}
      {NODES.map(([x, y]) => (
        <circle key={`${x}${y}`} data-nd cx={x} cy={y} r={17} fill="#fff" />
      ))}
      <circle data-sg cx={(86 + 170 + 86) / 3 - 12} cy={128} r={11} fill="#6366F1" />
    </svg>
  );
}
