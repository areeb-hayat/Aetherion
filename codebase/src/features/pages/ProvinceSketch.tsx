/** A province drawn small, zone by zone, with the signs of what stands on it; and, if asked, with one thing more. */
import type React from 'react';
import type { TerrainId } from '@/config/terrain';
import { signOfBase, signOfKind } from '@/config/signs';
import { depositsOf } from '@/store/deposits';
import { baseZones } from '@/store/baseZones';
import { developmentsAt } from '@/store/buildings';
import { isLake, ringsOfZone, zonesOf } from '@/sim/zones';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { signOfRaw } from '@/config/signs';

const GROUND: Partial<Record<TerrainId, string>> = { DESERT: '#dcc48a', STEPPE: '#c9bd7f', SAVANNA: '#cdbb74', HILLS: '#b9a873', HIGHLANDS: '#b09c72', MOUNTAINS: '#a08f78', ALPINE: '#c9c4b8', FOREST: '#8fa05a', RAINFOREST: '#7f9a50', TAIGA: '#8b9a6a', POLAR: '#dfe3df', TUNDRA: '#c3c2a4', WETLAND: '#9db07a', SWAMP: '#8fa274', MANGROVE: '#8aa274' };
/** `also`: other provinces it shows with it. `wet`: zones drawn as if a lake lay on them. `picks`: zones that can be chosen, and those that are. */
export function ProvinceSketch({ pid, zone, add, label, w = 300, h = 210, also = [], wet, picks, tint }: { /** Zones in a colour of their own. */ tint?: ReadonlyMap<number, string>; pid: number; zone?: number; add?: PaintedName; label: string; w?: number; h?: number; also?: readonly number[]; wet?: ReadonlySet<number>; picks?: { can: ReadonlySet<number>; on: readonly number[]; pick: (zone: number) => void } }) {
  const all = [pid, ...also.filter((q) => q !== pid)], zones = all.flatMap(zonesOf); if (!zones.length) return null;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const rings = zones.map((z) => ringsOfZone(z));
  for (const l of rings) for (const r of l) for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); }
  const k = Math.min((w - 16) / (x1 - x0), (h - 16) / (y1 - y0)), X = (x: number) => w / 2 + (x - (x0 + x1) / 2) * k, Y = (y: number) => h / 2 - (y - (y0 + y1) / 2) * k;
  const on = new Map<number, PaintedName[]>(), put = (z: number | null | undefined, s?: PaintedName) => { if (z !== null && z !== undefined && s) on.set(z, [...(on.get(z) ?? []), s]); };
  for (const q of all) for (const d of developmentsAt(q)) if (!wet?.has(d.zone ?? -1)) put(d.zone, signOfKind(d.kind, d.code));
  for (const q of all) for (const b of baseZones(q)) put(b.zone, signOfBase(b.kind));
  for (const q of all) for (const d of depositsOf(q)) if (!wet?.has(d.zone)) if (!on.has(d.zone) && !(add && d.zone === zone)) put(d.zone, signOfRaw(d.res));
  if (add) put(zone, add);
  return (
    <figure className="sketch"><div style={{ width: w, height: h }}>
      <svg width={w} height={h} role="img" aria-label={label}>{zones.map((z, i) => <path key={z.id} d={rings[i].map((r) => `M${Array.from({ length: r.length / 2 }, (_, j) => `${X(r[2 * j]).toFixed(1)} ${Y(r[2 * j + 1]).toFixed(1)}`).join('L')}Z`).join('')} fill={tint?.get(z.id) ? tint.get(z.id) : isLake(z) || wet?.has(z.id) ? '#7fb0b8' : z.g.includes('urban') ? '#d8c9a8' : GROUND[z.t] ?? '#b3b868'} stroke="#231d18" strokeWidth={1.2} fillRule="evenodd" {...(picks?.can.has(z.id) ? { className: `sketch-pick${picks.on.includes(z.id) ? ' is-on' : ''}`, onClick: () => picks.pick(z.id), role: 'button', tabIndex: 0, 'aria-pressed': picks.on.includes(z.id), 'aria-label': `Zone ${i + 1}`, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); picks.pick(z.id); } } } : {})} />)}
        {zones.map((z, i) => z.id === zone && <path key={z.id} d={rings[i].map((r) => `M${Array.from({ length: r.length / 2 }, (_, j) => `${X(r[2 * j])} ${Y(r[2 * j + 1])}`).join('L')}Z`).join('')} fill="none" stroke={add ? '#c97a12' : '#231d18'} strokeWidth={3.5} fillRule="evenodd" />)}</svg>
      {zones.map((z) => { const l = on.get(z.id); return l && <span key={z.id} className="sketch-signs" style={{ left: X(z.c[0]), top: Y(z.c[1]) }}>{l.slice(-4).map((s, i) => <i key={i} className={add && z.id === zone && i === Math.min(4, l.length) - 1 ? 'is-new' : ''}><Painted name={s} size={16} /></i>)}</span>; })}
    </div><figcaption>{label}</figcaption></figure>
  );
}
