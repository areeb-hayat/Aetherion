/** Hand-rolled SVG charts for the statistics page (no chart library). Calm Brutal:
 *  flat fills, 2px ink axes, theme colours only. */
import type { ReactNode } from 'react';

export const SERIES = ['var(--th-info)', 'var(--th-action)', 'var(--th-good)', 'var(--th-war)', 'var(--th-ink)'];

const W = 360, H = 160, PL = 40, PB = 18, PT = 8, PR = 8;

export const compact = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e12) return `${(v / 1e12).toFixed(1)}T`;
  if (a >= 1e9) return `${(v / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(1)}k`;
  return v.toFixed(a < 10 && a % 1 ? 1 : 0);
};

export function ChartCard({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="border-2 border-th-ink bg-th-panel p-2">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-th-row font-bold text-th-ink">{title}</span>
        {note && <span className="text-th-label text-th-muted">{note}</span>}
      </div>
      {children}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-th-label text-th-muted">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1">
          <i className="inline-block h-2 w-2 border border-th-ink" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="grid h-[160px] place-items-center text-th-row text-th-muted">{children}</div>;
}

export interface LineSeries { label: string; color: string; values: number[] }

/** Line chart, or stacked area when `stacked`. xs are years (or any number). */
export function LineChart({ xs, series, stacked = false, fmt = compact, xfmt = (v: number) => v.toFixed(1), lo: forceLo, hi: forceHi }: { xs: number[]; series: LineSeries[]; stacked?: boolean; fmt?: (v: number) => string; xfmt?: (v: number) => string; lo?: number; hi?: number }) {
  if (xs.length < 2) return <Empty>Needs a few turns of history</Empty>;
  const n = xs.length;
  const cum = series.map((s) => s.values.slice());
  if (stacked) for (let k = 1; k < cum.length; k++) for (let i = 0; i < n; i++) cum[k][i] += cum[k - 1][i];
  const top = stacked ? cum[cum.length - 1] : series.flatMap((s) => s.values);
  const lo = forceLo ?? (stacked ? 0 : Math.min(0, ...top));
  let hi = forceHi ?? Math.max(...top, 1e-9);
  if (hi === lo) hi = lo + 1;
  const x = (i: number) => PL + ((xs[i] - xs[0]) / (xs[n - 1] - xs[0] || 1)) * (W - PL - PR);
  const y = (v: number) => PT + (1 - (v - lo) / (hi - lo)) * (H - PT - PB);
  const ticks = [0, 0.5, 1].map((t) => lo + t * (hi - lo));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} stroke="var(--th-hair)" strokeWidth="1" />
          <text x={PL - 4} y={y(t) + 3} textAnchor="end" fontSize="9" fill="var(--th-muted)" fontFamily="monospace">{fmt(t)}</text>
        </g>
      ))}
      {[0, n - 1].map((i) => (
        <text key={i} x={x(i)} y={H - 4} textAnchor={i === 0 ? 'start' : 'end'} fontSize="9" fill="var(--th-muted)" fontFamily="monospace">{xfmt(xs[i])}</text>
      ))}
      {series.map((s, k) => {
        const vals = stacked ? cum[k] : s.values;
        const line = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
        if (!stacked) return <path key={s.label} d={line} fill="none" stroke={s.color} strokeWidth="2" />;
        const base = k ? cum[k - 1] : vals.map(() => lo);
        const back = base.map((_v, i) => `L${x(n - 1 - i).toFixed(1)} ${y(base[n - 1 - i]).toFixed(1)}`).join('');
        return <path key={s.label} d={`${line}${back}Z`} fill={s.color} fillOpacity="0.75" stroke="var(--th-ink)" strokeWidth="1" />;
      })}
      <line x1={PL} x2={PL} y1={PT} y2={H - PB} stroke="var(--th-ink)" strokeWidth="2" />
      <line x1={PL} x2={W - PR} y1={H - PB} y2={H - PB} stroke="var(--th-ink)" strokeWidth="2" />
    </svg>
  );
}

export interface BarRow { label: string; value: number; color?: string; hot?: boolean }

export function BarList({ rows, fmt = compact }: { rows: BarRow[]; fmt?: (v: number) => string }) {
  const max = Math.max(...rows.map((r) => r.value), 1e-9);
  return (
    <div className="flex flex-col gap-1">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[6.5rem_1fr_3.5rem] items-center gap-2 text-th-row">
          <span className={`truncate ${r.hot ? 'font-bold text-th-ink' : 'text-th-muted'}`}>{r.label}</span>
          <span className="h-3 border border-th-ink bg-th-header">
            <span className="block h-full" style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? (r.hot ? 'var(--th-action)' : 'var(--th-info)') }} />
          </span>
          <span className="text-right font-mono tabular-nums text-th-ink">{fmt(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function Donut({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  if (total <= 0) return <Empty>Nothing to show yet</Empty>;
  const R = 52, r = 30, cx = 70, cy = 70;
  let a0 = -Math.PI / 2;
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 140 140" className="h-[140px] w-[140px] shrink-0" role="img">
        {parts.filter((p) => p.value > 0).map((p) => {
          const da = (p.value / total) * Math.PI * 2;
          const a1 = a0 + Math.min(da, Math.PI * 2 - 1e-4);
          const big = da > Math.PI ? 1 : 0;
          const pt = (rad: number, a: number) => `${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)}`;
          const d = `M${pt(R, a0)}A${R} ${R} 0 ${big} 1 ${pt(R, a1)}L${pt(r, a1)}A${r} ${r} 0 ${big} 0 ${pt(r, a0)}Z`;
          a0 += da;
          return <path key={p.label} d={d} fill={p.color} stroke="var(--th-ink)" strokeWidth="1.5" />;
        })}
      </svg>
      <div className="flex flex-col gap-0.5 text-th-row">
        {parts.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-1.5">
            <i className="inline-block h-2 w-2 border border-th-ink" style={{ background: p.color }} />
            <span className="text-th-muted">{p.label}</span>
            <span className="font-mono tabular-nums text-th-ink">{Math.round((p.value / total) * 100)}%</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export interface RadarSeries { label: string; color: string; values: number[] } // values 0..1

export function Radar({ axes, series }: { axes: string[]; series: RadarSeries[] }) {
  const cx = 100, cy = 90, R = 62, n = axes.length;
  const pt = (i: number, f: number) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return [cx + R * f * Math.cos(a), cy + R * f * Math.sin(a)] as const;
  };
  const poly = (vals: number[]) => vals.map((v, i) => pt(i, Math.max(0.03, Math.min(1, v))).map((c) => c.toFixed(1)).join(',')).join(' ');
  return (
    <svg viewBox="0 0 200 180" className="mx-auto w-full max-w-[260px]" role="img">
      {[0.33, 0.66, 1].map((f) => (
        <polygon key={f} points={axes.map((_, i) => pt(i, f).join(',')).join(' ')} fill="none" stroke="var(--th-hair)" strokeWidth="1" />
      ))}
      {axes.map((a, i) => {
        const [x, y] = pt(i, 1.2);
        return <text key={a} x={x} y={y + 3} textAnchor="middle" fontSize="9" fill="var(--th-muted)">{a}</text>;
      })}
      {series.map((s) => (
        <polygon key={s.label} points={poly(s.values)} fill={s.color} fillOpacity="0.3" stroke={s.color} strokeWidth="2" />
      ))}
    </svg>
  );
}
