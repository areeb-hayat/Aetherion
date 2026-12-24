/**
 * The sample page of the living map: `?living` (nothing of the campaign is loaded). Drag to move, wheel to go nearer or farther.
 * For tools: ?living&b=A|B|C&light=night&t=22&x=5&z=16&far=34&still=1&bare=1&load=10, and window.__living.
 */
import * as THREE from 'three';
import { BALANCES, type BalanceId, type LightId, type Side } from './look';
import { personOf } from '@/features/theatre/stubData';
import { makePerson, PORTRAIT } from './person';
import { loadFlags } from './flags';
import { sheetOfSigns } from './signs';
import { ROUND, Sample } from './sample';
import { Show } from './show';
import { FAR, NEAR, Stage, TILT, type View } from './stage';

export function open(root: HTMLElement) {
  const ask = new URLSearchParams(location.search), num = (k: string, d: number) => (ask.has(k) ? Number(ask.get(k)) : d), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.innerHTML = ''; document.title = 'Daisy Doctrine: living map, sample'; const canvas = document.createElement('canvas'); Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', display: 'block', touchAction: 'none', cursor: 'grab' }); root.append(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: ask.has('still') }), stage = new Stage(renderer);
  const fit = () => { const k = Math.min(2, window.devicePixelRatio || 1); stage.size(Math.round(innerWidth * k), Math.round(innerHeight * k)); }; fit(); addEventListener('resize', fit);
  let balance = (ask.get('b') as BalanceId) in BALANCES ? (ask.get('b') as BalanceId) : 'P', light: LightId = ask.get('light') === 'night' ? 'night' : 'day', t = num('t', 0), run = t, playing = !ask.has('still') && !calm, last = 0; if (calm) t = num('t', 17);
  const view: View = { x: num('x', 4), z: num('z', 10), far: num('far', 62), yaw: num('yaw', 0) }, want = { ...view }; if (ask.has('tilt')) view.tilt = want.tilt = num('tilt', 0.6);
  stage.set(balance, light); stage.shared.uMotion.value = calm ? 0 : 1; const scene = ask.get('scene') ?? 'board', fight = scene === 'fight' ? new Sample(stage) : null, show = fight ? null : new Show(stage, scene === 'hills'), sample = (fight ?? show)!; if (fight && ask.has('load')) fight.heavy(num('load', 10));
  let over: Partial<View> = {};
  const pick = (a: number, b: number) => [personOf({ id: 'g', seed: a, department: 'military', nation: 'PAK', sex: 'm' }), personOf({ id: 'm', seed: b, department: 'diplomacy', nation: 'PAK', sex: 'f' })].map((p, i) => { const q = makePerson(stage.shared, { ...p, rank: i ? 3 : 4 }, i ? 'report' : 'confident'); stage.scene.add(q.mesh); return q; }); let people = pick(num('who', 105), num('who2', 24)), who = 0; const FACE = { x: PORTRAIT.x, z: PORTRAIT.z, yaw: PORTRAIT.yaw, tilt: 0.04, y: 6.5, far: 23.5, fov: 30 }; let face = ask.has('face');
  const draw = () => { people.forEach((p, i) => { p.mesh.visible = face && who === i; p.set(BALANCES[balance].form); }); stage.aim(face ? { ...FACE, ...over } : view, t); sample.fx.set(BALANCES[balance].smoke); sample.update(t, view.far); stage.render(t, run); if (!face && !plain) sample.markers.render(renderer, stage.camera, stage.w, stage.h, stage.h / innerHeight, t, stage.shared.uNight.value); };
  let plain = ask.has('plain'); const ready = loadFlags().then(() => { if (ask.has('still')) draw(); return 1; });


  // the few buttons of the sample, in the game's own paper and ink
  const paper = 'background:#f6f0e1;color:#2b2622;border:2px solid #2b2622;font:600 14px Inter,system-ui,sans-serif;height:40px;padding:0 16px;cursor:pointer;margin:0 -2px 0 0', bar = document.createElement('div'); Object.assign(bar.style, { position: 'fixed', left: '24px', bottom: '24px', display: 'flex', gap: '16px', filter: 'drop-shadow(4px 4px 0 #2b2622d9)' });
  const button = (into: HTMLElement, text: string, does: () => void, on: () => boolean) => { const b = document.createElement('button'); b.textContent = text; b.style.cssText = paper; b.onclick = () => { does(); paint(); }; into.append(b); all.push(() => { b.style.background = on() ? '#d9a23b' : '#f6f0e1'; b.setAttribute('aria-pressed', String(on())); }); }, all: (() => void)[] = [], paint = () => all.forEach((f) => f()), group = () => { const g = document.createElement('div'); g.style.display = 'flex'; bar.append(g); return g; };
  { const g = group(); for (const k of ['P', 'A', 'B', 'C'] as const) button(g, `${k}  ${BALANCES[k].name}`, () => { balance = k; stage.set(k, light); }, () => balance === k); }
  { const g = group(); button(g, 'Day', () => { light = 'day'; stage.set(balance, light); }, () => light === 'day'); button(g, 'Night', () => { light = 'night'; stage.set(balance, light); }, () => light === 'night'); }
  { const g = group(), to = (x: number, z: number, far: number) => () => { face = false; Object.assign(want, { x, z, far }); }, at = (far: number) => () => !face && Math.abs(want.far - far) < far * 0.1; button(g, 'Near', to(4.5, 15, 27), at(27)); button(g, 'Middle', to(4, 6, 72), at(72)); button(g, 'Far', to(2, 6, 230), at(230)); button(g, 'Person', () => { who = face ? 1 - who : 0; face = true; }, () => face); }
  { const g = group(); button(g, 'Fight again', () => { t = 9; }, () => false); button(g, 'Markers', () => { plain = !plain; }, () => !plain); button(g, 'Stand still', () => { playing = !playing; }, () => !playing); } if (!ask.has('bare')) root.append(bar); paint();

  let hold: [number, number] | null = null; canvas.onpointerdown = (e) => { hold = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; }; canvas.onpointerup = canvas.onpointercancel = () => { hold = null; canvas.style.cursor = 'grab'; };
  canvas.onpointermove = (e) => { if (!hold) return; const k = stage.pixel * (stage.h / innerHeight), dx = (e.clientX - hold[0]) * k, dz = ((e.clientY - hold[1]) * k) / Math.sin(TILT); hold = [e.clientX, e.clientY]; want.x = view.x = Math.max(-190, Math.min(190, view.x - dx)); want.z = view.z = Math.max(-190, Math.min(190, view.z - dz)); };
  canvas.onwheel = (e) => { e.preventDefault(); want.far = Math.max(NEAR, Math.min(FAR, want.far * Math.exp(e.deltaY * 0.0012))); paint(); }; canvas.addEventListener('wheel', () => paint());

  const frame = (now: number) => { const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; if (playing) { t = (t + dt) % ROUND; run += dt; } const k = 1 - Math.exp(-dt * 7); view.x += (want.x - view.x) * k; view.z += (want.z - view.z) * k; view.far *= Math.exp(Math.log(want.far / view.far) * k); draw(); if (!ask.has('still')) requestAnimationFrame(frame); };
  if (ask.has('still')) draw(); else requestAnimationFrame(frame);
  const see = (o: Partial<View> & { t?: number; b?: BalanceId; light?: LightId; face?: number | null; over?: Partial<View>; id?: string; nation?: number }) => { const { t: at, b, light: l, face: f, over: ov, id, nation, ...v } = o; if (id && show) { const p = show.spots.get(id); if (!p) throw new Error('no ' + id); Object.assign(v, { x: p.x, z: p.z, far: v.far ?? p.far }); } if (nation !== undefined && show) show.side = nation as Side; if (f !== undefined) { face = f !== null; who = f ?? 0; } over = ov ?? {}; if (at !== undefined) t = run = at; if (b) balance = b; if (l) light = l; stage.set(balance, light); for (const key of ['tilt', 'yaw', 'y', 'fov'] as const) if (!(key in v)) delete view[key]; Object.assign(view, v); draw(); };
  Object.assign(window, { __living: { ready, stage, signs: sheetOfSigns, spots: () => (show ? [...show.spots].map(([id, p]) => ({ id, group: p.item.group, x: p.x, z: p.z, far: p.far })) : []), faces: (a: number, b: number) => { people.forEach((p) => stage.scene.remove(p.mesh)); people = pick(a, b); }, sample, renderer, view, want, see, draw, info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, pieces: sample.crowd.drawn, units: sample.crowd.units, moving: sample.actorsDrawn, puffs: sample.fx.count, w: stage.w, h: stage.h }) } });
}
