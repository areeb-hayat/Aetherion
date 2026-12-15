/** A real colour picker: saturation/value square, hue slider, hex field, eyedropper, recents, presets. */
import { useRef } from 'react';
import { PRESET_PALETTES } from '@/config/flagParts';
import { useFlagStore } from './flagStore';

export function hexToHsv(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0;
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx];
}
export function hsvToHex(h: number, s: number, v: number): string {
  const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  const x = (c: number) => Math.round(c * 255).toString(16).padStart(2, '0');
  return `#${x(f(5))}${x(f(3))}${x(f(1))}`;
}

declare global { interface Window { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } } }

export function ColorPicker({ value, onChange, label }: { value: string; onChange: (hex: string) => void; label?: string }) {
  const [h, s, v] = hexToHsv(value);
  const box = useRef<HTMLDivElement>(null);
  const recent = useFlagStore((st) => st.recent);
  const push = useFlagStore((st) => st.pushRecent);

  const pick = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const ns = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const nv = 1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    onChange(hsvToHex(h, ns, nv));
  };

  return (
    <div className="flex flex-col gap-2">
      {label && <div className="text-th-label text-th-muted">{label}</div>}
      <div
        ref={box}
        className="relative h-28 w-full cursor-crosshair touch-none border-2 border-th-ink"
        style={{ backgroundColor: `hsl(${h} 100% 50%)`, backgroundImage: 'linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,transparent)' }}
        onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); pick(e); }}
        onPointerMove={(e) => { if (e.buttons) pick(e); }}
        onPointerUp={() => push(value)}
      >
        <span className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 border-2 border-white bg-transparent shadow-[0_0_0_1px_#000]" style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%` }} />
      </div>
      <input
        type="range" min={0} max={360} value={h} aria-label="Hue"
        onChange={(e) => onChange(hsvToHex(+e.target.value, s || 0.6, v || 0.8))}
        onPointerUp={() => push(value)}
        className="h-3 w-full cursor-pointer appearance-none border-2 border-th-ink"
        style={{ background: 'linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)' }}
      />
      <div className="flex items-center gap-2">
        <span className="h-7 w-7 shrink-0 border-2 border-th-ink" style={{ background: value }} />
        <input
          value={value}
          onChange={(e) => { const t = e.target.value; if (/^#[0-9a-f]{6}$/i.test(t)) onChange(t.toLowerCase()); else if (/^[0-9a-f]{6}$/i.test(t)) onChange(`#${t.toLowerCase()}`); }}
          onBlur={() => push(value)}
          spellCheck={false}
          className="w-24 border-2 border-th-ink bg-th-panel px-1 py-0.5 font-mono text-th-row text-th-ink"
          aria-label="Hex colour"
        />
        {window.EyeDropper && (
          <button
            className="border-2 border-th-ink bg-th-panel px-2 py-0.5 text-th-label text-th-ink"
            onClick={async () => { try { const r = await new window.EyeDropper!().open(); onChange(r.sRGBHex); push(r.sRGBHex); } catch { /* cancelled */ } }}
          >
            Pick from screen
          </button>
        )}
      </div>
      {recent.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-th-label text-th-muted">Recent</span>
          {recent.map((c) => <button key={c} aria-label={c} onClick={() => onChange(c)} className="h-5 w-5 border-2 border-th-ink" style={{ background: c }} />)}
        </div>
      )}
      <details className="text-th-label text-th-muted">
        <summary className="cursor-pointer">Palettes</summary>
        <div className="mt-1 flex flex-col gap-1">
          {PRESET_PALETTES.map((p) => (
            <div key={p.name} className="flex items-center gap-1">
              <span className="w-20 shrink-0">{p.name}</span>
              {p.colors.map((c) => <button key={c} aria-label={c} onClick={() => { onChange(c); push(c); }} className="h-5 w-5 border-2 border-th-ink" style={{ background: c }} />)}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
