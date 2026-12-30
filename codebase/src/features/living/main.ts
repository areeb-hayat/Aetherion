/**
 * The page of the living map, to look at and approve: `?living` (nothing of the campaign is loaded). Drag to move, wheel to go nearer or farther.
 * For tools: ?living&scene=board|hills|attacks|fight&light=night&t=22&x=5&z=16&far=34&still=1&bare=1&load=10, and window.__living.
 */
import type { Group } from './sites';
import * as THREE from 'three';
import { BALANCES, type BalanceId, type LightId, type Side } from './look';
import { personOf } from '@/features/theatre/stubData';
import { makePerson, PORTRAIT } from './person';
import { loadFlags } from './flags';
import { mockup, type Scene } from './mockup';
import { bakeSigns, sheetOfSigns } from './signs';
import { ROUND, Sample } from './sample';
import { Show, type Scenery } from './show';
import { FAR, NEAR, Stage, TILT, type View } from './stage';

/** `app`: one of the small apps, to look at and not to answer: what it asks for, its name and the groups it lists. */
export interface App { ask: string; name: string; groups?: Group[] }
export function open(root: HTMLElement, app?: App) {
  const ask = new URLSearchParams(app?.ask ?? location.search), num = (k: string, d: number) => (ask.has(k) ? Number(ask.get(k)) : d), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.innerHTML = ''; document.title = app ? `Daisy Doctrine: ${app.name}` : 'Daisy Doctrine: living map'; const canvas = document.createElement('canvas'); Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', display: 'block', touchAction: 'none', cursor: 'grab' }); root.append(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: ask.has('still') }), stage = new Stage(renderer);
  const fit = () => { const k = Math.min(2, window.devicePixelRatio || 1); stage.size(Math.round(innerWidth * k), Math.round(innerHeight * k)); }; fit(); addEventListener('resize', fit);
  let balance = (ask.get('b') as BalanceId) in BALANCES ? (ask.get('b') as BalanceId) : 'P', light: LightId = ask.get('light') === 'night' ? 'night' : 'day', t = num('t', 0), run = t, playing = !ask.has('still') && !calm, last = 0; if (calm) t = num('t', 17);
  const view: View = { x: num('x', 4), z: num('z', 10), far: num('far', 62), yaw: num('yaw', 0) }, want = { ...view }; if (ask.has('tilt')) view.tilt = want.tilt = num('tilt', 0.6);
  stage.set(balance, light); stage.shared.uMotion.value = calm ? 0 : 1; const scene = ask.get('scene') ?? 'board', fight = scene === 'fight' ? new Sample(stage) : null, show = fight ? null : new Show(stage, scene as Scenery), sample = (fight ?? show)!; if (fight && ask.has('load')) fight.heavy(num('load', 10));
  let over: Partial<View> = {};
  const pick = (a: number, b: number) => [personOf({ id: 'g', seed: a, department: 'military', nation: 'PAK', sex: 'm' }), personOf({ id: 'm', seed: b, department: 'diplomacy', nation: 'PAK', sex: 'f' })].map((p, i) => { const q = makePerson(stage.shared, { ...p, rank: i ? 3 : 4 }, i ? 'report' : 'confident'); stage.scene.add(q.mesh); return q; }); let people = pick(num('who', 105), num('who2', 24)), who = 0; const FACE = { x: PORTRAIT.x, z: PORTRAIT.z, yaw: PORTRAIT.yaw, tilt: 0.04, y: 6.5, far: 23.5, fov: 30 }; let face = ask.has('face');
  const draw = () => { people.forEach((p, i) => { p.mesh.visible = face && who === i; p.set(BALANCES[balance].form); }); stage.aim(face ? { ...FACE, ...over } : view, t); sample.fx.set(BALANCES[balance].smoke); sample.update(t, view.far); stage.render(t, run); if (!face && !plain) sample.markers.render(renderer, stage.camera, stage.w, stage.h, stage.h / innerHeight, t, stage.shared.uNight.value, view.far); };
  let plain = ask.has('plain'); const word = document.createElement('p'); word.textContent = 'Opening the map'; Object.assign(word.style, { position: 'fixed', inset: '0', margin: '0', display: 'grid', placeItems: 'center', background: '#ece4d2', color: '#1d1a16', font: '600 20px system-ui, sans-serif' }); root.append(word);
  const ready = Promise.all([loadFlags(), stage.warm()]).then(() => { word.remove(); if (ask.has('still')) draw(); return 1; });


  if (!ask.has('bare')) void ready.then(() => mockup(root, { app, scene: scene as Scene, show, go: (x, z, far) => { const strike = scene === 'attacks', wide = strike ? Math.min(far * 1.15, 69) : far; /* a strike runs from side to side: it goes between the list and the card */ Object.assign(want, { x: x + (strike ? ((stage.pixel * stage.w) / stage.at.far) * wide * 0.05 : far * 0.012), z, far: wide }); if (strike) t = calm ? 9 : 0.5; }, night: () => light === 'night', setNight: (on) => { light = on ? 'night' : 'day'; stage.set(balance, light); }, side: () => (show ? show.side : 1), setSide: (n) => { if (show) show.side = n as Side; }, markers: () => !plain, setMarkers: (on) => { plain = !on; }, again: () => { t = 9; } }));

  let hold: [number, number] | null = null; canvas.onpointerdown = (e) => { hold = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; }; canvas.onpointerup = canvas.onpointercancel = () => { hold = null; canvas.style.cursor = 'grab'; };
  canvas.onpointermove = (e) => { if (!hold) return; const k = stage.pixel * (stage.h / innerHeight), dx = (e.clientX - hold[0]) * k, dz = ((e.clientY - hold[1]) * k) / Math.sin(TILT); hold = [e.clientX, e.clientY]; want.x = view.x = Math.max(-190, Math.min(190, view.x - dx)); want.z = view.z = Math.max(-190, Math.min(190, view.z - dz)); };
  canvas.onwheel = (e) => { e.preventDefault(); want.far = Math.max(NEAR, Math.min(FAR, want.far * Math.exp(e.deltaY * 0.0012))); };

  // 60 pictures a second while the map moves or a fight is on, 30 when all is calm: the eye does not see it, the graphics card rests. A hidden page draws none.
  const frame = (now: number) => { if (!ask.has('still')) requestAnimationFrame(frame); const calmNow = !hold && !fight && scene !== 'attacks' && Math.abs(want.x - view.x) + Math.abs(want.z - view.z) < 0.01 && Math.abs(want.far / view.far - 1) < 0.001; if (!ask.has('full') && now - last < 1000 / (calmNow ? 30 : 60) - 4) return; const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; if (playing) { t = (t + dt) % ROUND; run += dt; } const k = 1 - Math.exp(-dt * 7); view.x += (want.x - view.x) * k; view.z += (want.z - view.z) * k; view.far *= Math.exp(Math.log(want.far / view.far) * k); draw(); };
  if (!ask.has('still')) void ready.then(() => requestAnimationFrame(frame));
  const see = (o: Partial<View> & { t?: number; b?: BalanceId; light?: LightId; face?: number | null; over?: Partial<View>; id?: string; nation?: number }) => { const { t: at, b, light: l, face: f, over: ov, id, nation, ...v } = o; if (id && show) { const p = show.spots.get(id); if (!p) throw new Error('no ' + id); Object.assign(v, { x: p.x, z: p.z, far: v.far ?? p.far }); } if (nation !== undefined && show) show.side = nation as Side; if (f !== undefined) { face = f !== null; who = f ?? 0; } over = ov ?? {}; if (at !== undefined) t = run = at; if (b) balance = b; if (l) light = l; stage.set(balance, light); for (const key of ['tilt', 'yaw', 'y', 'fov'] as const) if (!(key in v)) delete view[key]; Object.assign(view, v); draw(); };
  Object.assign(window, { __living: { ready, stage, signs: sheetOfSigns, plain: () => { if (show) show.flags.length = 0; }, bake: bakeSigns, spots: () => (show ? [...show.spots].map(([id, p]) => ({ id, group: p.item.group, x: p.x, z: p.z, far: p.far })) : []), faces: (a: number, b: number) => { people.forEach((p) => stage.scene.remove(p.mesh)); people = pick(a, b); }, sample, renderer, view, want, see, draw, info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, pieces: sample.crowd.drawn, units: sample.crowd.units, moving: sample.actorsDrawn, puffs: sample.fx.count, w: stage.w, h: stage.h }) } });
}
