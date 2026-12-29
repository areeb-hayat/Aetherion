/** Aiming a strike on the map (docs/SPEC_DOMINATION.md 6): a thin line round what is in reach, a small sign on every known target, bright where it can be hit and grey with its reason where not.
 *  With a target picked: the way there, and whatever rises or shoots at it. The land itself is never painted over. */
import { useEffect, useMemo, useRef } from 'react';
import { DRAWINGS } from '@/config/mapArt';
import { z } from '@/config/tokens';
import { KM_PER_UNIT } from '@/config/units';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { placesNear, windowOnMap } from '@/map/nearby';
import { landZones, zoneById, zonesOf, type Zone } from '@/sim/zones';
import { ART } from '@/ui/icons/art';
import { zonePath } from '@/features/map/ZonePaint';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useUIStore } from '@/store/uiStore';
import { useWarfare } from '@/store/warfare';
import { useWorldStore } from '@/store/worldStore';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { launcherById } from '@/store/silos';
import { placeOf, type Meet } from '@/store/zoneStrike';
import { inReachOf, partyPicked, targetsIn, type Target } from '@/store/strikeSight';
import './strike.css';

/** Farther out than this the signs of single places run into each other. */
const FAR = 0.9;
const SIZE = 22;
const middle = (pid: number, zone?: number): readonly [number, number] | undefined => (zone === undefined ? undefined : zoneById(zone)?.c) ?? useWorldStore.getState().provinces.get(pid)?.centroid;
/** Signs on the map, made once and moved with it. */
function signs(box: HTMLElement) {
  const pool: HTMLButtonElement[] = []; let n = 0;
  return {
    begin: () => { n = 0; },
    put: (x: number, y: number, cls: string, art: string, title: string, go?: () => void) => {
      let b = pool[n]; if (!b) { b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.dataset.plain = ''; b.dataset.noorder = ''; box.append(b); pool.push(b); }
      n++; if (b.className !== cls) b.className = cls; if (b.dataset.art !== art) { b.dataset.art = art; b.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true">${art}</svg>`; }
      if (b.title !== title) { b.title = title; b.setAttribute('aria-label', title); } b.onclick = go ?? null; b.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; b.style.display = '';
    },
    end: () => { for (let i = n; i < pool.length; i++) pool[i].style.display = 'none'; },
  };
}
const AIM = '<path fill="none" stroke="currentColor" stroke-width="3.5" d="M16 3v8M16 21v8M3 16h8M21 16h8"/><circle cx="16" cy="16" r="8.5" fill="none" stroke="currentColor" stroke-width="3.5"/>';
const MEET: Record<Meet['what'], string> = { fighter: ART.jet, site: ART.airdef, ship: ART.ship };
const pick = (zone: Zone) => { useZoneSelect.setState({ pid: zone.p, zone: zone.id }); useUIStore.getState().select(zone.p); };

export function StrikeZones() {
  const one = useUnitMarkerStore((s) => s.selectedUnit), group = useUnitMarkerStore((s) => s.group), rev = useUnitStore((s) => s.rev), confirm = useUIStore((s) => s.confirm), ask = useUIStore((s) => s.pick?.zones), silos = useWarfare((s) => s.silos);
  const aimed = useMemo(() => new Set(confirm?.zones ?? (confirm?.zone === undefined ? [] : [confirm.zone])), [confirm]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const party = useMemo(() => partyPicked(), [one, group, rev, silos]);
  const on = !!party || !!ask || aimed.size > 0, line = useRef<SVGPathElement>(null), hole = useRef<SVGPathElement>(null), mark = useRef<SVGPathElement>(null), way = useRef<SVGPathElement>(null), halo = useRef<SVGPathElement>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!on || !box.current) return;
    const el = box.current, sign = signs(el), reach = new Map<number, number[]>(), known = new Map<number, Target[]>(), q = { x: 0, y: 0 }; let last = '';
    const inside = (pid: number): number[] => { let l = reach.get(pid); if (!l) reach.set(pid, (l = ask ? ask(pid).map((x) => x.zone.id) : party ? landZones(pid).filter((x) => inReachOf(party, x)).map((x) => x.id) : [])); return l; };
    const targets = (pid: number): Target[] => { let l = known.get(pid); if (!l) known.set(pid, (l = ask ? ask(pid).filter((x) => x.something).map((x) => ({ zone: x.zone, town: false, why: null })) : party ? targetsIn(party, pid) : [])); return l; };
    const plans = confirm?.strikes ?? [], meets = plans.flatMap((p) => p.meets ?? []).filter((m, i, l) => l.findIndex((x) => x.id === m.id) === i), target = plans.length ? [...aimed][0] : undefined, to = target === undefined ? undefined : zoneById(target)?.c;
    const froms = plans.flatMap((p) => [...p.strikers, ...p.escorts]).flatMap((id) => { const u = launcherById(id), at = u && placeOf(u); return at ? [at] : []; }).filter((a, i, l) => l.findIndex((b) => b[0] === a[0] && b[1] === a[1]) === i);
    const track = (a: readonly [number, number], b: readonly [number, number]) => { let d = ''; for (let i = 0; i <= 24; i++) { const t = i / 24; d += mapControl.project(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, q) ? `${d && !d.endsWith('|') ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}` : d ? '|' : ''; } return d.replaceAll('|', ''); };
    const tick = () => {
      const alt = mapControl.altitude(), win = alt < FAR ? windowOnMap() : null, close = alt < DRAWINGS.zones; let edge = '', marked = '';
      sign.begin();
      // farther out, where zones are not drawn, the same reach as one round line
      if (!close && party && !ask) for (const x of party.us) { if (!x.at || !x.r.km) continue; let run = ''; for (let i = 0; i < 72; i++) { const a = (i / 72) * 2 * Math.PI, km = x.r.km / KM_PER_UNIT; if (mapControl.project(x.at[0] + km * Math.cos(a), x.at[1] + km * Math.sin(a), q)) run += `${run ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`; } if (run) edge += `${run}Z`; }
      if (win) {
        const taken = new Set<string>(), t0 = performance.now(), put: { x: number; y: number; t: Target }[] = [];
        for (const p of placesNear(win.x, win.y, win.reach)) {
          if (!close && !known.has(p.id) && performance.now() - t0 > 8) { last = ''; continue; } // the rest in the next frames
          if (close) { for (const id of inside(p.id)) edge += zonePath(id); for (const x of zonesOf(p.id)) if (aimed.has(x.id)) marked += zonePath(x.id); }
          const l = targets(p.id);
          for (const t of close ? l : l.filter((x) => !x.why).sort((a, b) => Number(a.town) - Number(b.town)).slice(0, 1)) if (!aimed.has(t.zone.id) && mapControl.project(t.zone.c[0], t.zone.c[1], q, t.zone.id)) put.push({ x: q.x, y: q.y + (close ? SIZE : 0), t });
        }
        // those that can be hit first; none on top of another
        for (const s of put.sort((a, b) => Number(!!a.t.why) - Number(!!b.t.why) || a.t.zone.id - b.t.zone.id)) {
          const gx = Math.round(s.x / 30), gy = Math.round(s.y / 30), k = `${gx}|${gy}`; if (taken.has(k)) continue; taken.add(k);
          sign.put(s.x, s.y, `aim-sign ${s.t.why ? 'aim-no' : 'aim-yes'}`, AIM, s.t.why ?? 'Strike here', () => pick(s.t.zone));
        }
      }
      let d = ''; if (to) { for (const a of froms) d += track(a, to); }
      for (const m of meets) { const at = middle(m.pid, m.zone); if (at && mapControl.project(at[0], at[1], q)) sign.put(q.x, q.y - SIZE, 'aim-sign aim-meets', MEET[m.what], `${m.name} is in the way`); }
      sign.end();
      const sig = `${edge.length}|${edge.slice(0, 60)}|${marked.slice(0, 60)}|${d.slice(0, 60)}`; if (sig === last) return; last = sig;
      line.current?.setAttribute('d', edge); hole.current?.setAttribute('d', edge); mark.current?.setAttribute('d', marked); way.current?.setAttribute('d', d); halo.current?.setAttribute('d', d);
    };
    tick(); const off = onMapFrame(tick);
    return () => { off(); el.replaceChildren(); };
  }, [party, aimed, ask, on, confirm]);
  if (!on) return null;
  return (<>
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.globe }} aria-hidden data-testid="strike-zones">
      {/* the zones in reach are cut out of their own thick outline: what is left is one line round all of them */}
      <mask id="reach-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><rect width="100%" height="100%" fill="#fff" /><path ref={hole} fill="#000" stroke="#000" strokeWidth={1.2} /></mask>
      <path ref={line} data-layer="reach" mask="url(#reach-cut)" fill="none" stroke="#231d18" strokeWidth={6} strokeLinejoin="round" />
      <path ref={mark} data-layer="aimed" fill="none" stroke="#231d18" strokeWidth={4} strokeLinejoin="miter" />
      <path ref={halo} fill="none" stroke="#fff6dc" strokeWidth={6} strokeLinecap="square" /><path ref={way} data-layer="way" fill="none" stroke="#c2452f" strokeWidth={3} strokeDasharray="10 7" />
    </svg>
    <div ref={box} className="aim-signs" style={{ zIndex: z.globe }} data-testid="strike-signs" />
  </>);
}
