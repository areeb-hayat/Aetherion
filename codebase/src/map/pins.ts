/**
 * Things that lie on the map but are drawn by the page (names, units, signs) are pinned to their place on the ground here. Every map
 * picture moves all of them in one short pass, straight on the element: nothing is rendered again and nothing trails behind the ground.
 * Pins that lie on one sheet (map/Pinned) move together: the sheet is slid once, and only those the globe's curve or a zoom
 * carries off their spot are moved on their own. Moving a hundred elements one by one cost the browser 14 ms a picture.
 */
import * as THREE from 'three';
import { spherifyPoint } from '@/map/data/sphere';

export interface Pin { el: HTMLElement | SVGElement; v: THREE.Vector3; goal: THREE.Vector3 | null; dx: number; dy: number; tail: string; sheet: Sheet | null; x: number; y: number; sx: number; sy: number; on: boolean | null }
export interface Sheet { el: HTMLElement; x: number; y: number }
const pins = new Set<Pin>(), sheets = new WeakMap<Element, Sheet>(), live = new Set<Sheet>();
const ground = new WeakMap<readonly number[], THREE.Vector3>();
let now: { e: THREE.Matrix4['elements']; w: number; h: number; eye: THREE.Vector3 } | null = null;
const RIM = 1.0007, OFF = 0.7; // px a thing may stand from its true spot before it is moved on its own

/** The point on the globe of a flat map point; remembered for as long as the place itself (its centroid) lives. */
export function onGlobe(at: readonly [number, number] | readonly number[]): THREE.Vector3 {
  let v = ground.get(at); if (!v) ground.set(at, (v = new THREE.Vector3(...spherifyPoint(at[0], at[1], RIM)))); return v;
}
function look(p: Pin): boolean {
  const { e, w, h, eye } = now!, { x, y, z } = p.v;
  if (x * eye.x + y * eye.y + z * eye.z <= RIM) return false;
  const d = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
  p.sx = ((e[0] * x + e[4] * y + e[8] * z + e[12]) * d * 0.5 + 0.5) * w + p.dx; p.sy = (0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) * d * 0.5) * h + p.dy;
  return true;
}
function set(p: Pin, on: boolean) {
  if (!on) { if (p.on !== false) { p.on = false; p.el.style.visibility = 'hidden'; } return; }
  const x = p.sx - (p.sheet?.x ?? 0), y = p.sy - (p.sheet?.y ?? 0);
  if (p.on !== true) { p.on = true; p.el.style.visibility = ''; } else if (Math.abs(x - p.x) < OFF && Math.abs(y - p.y) < OFF) return;
  p.x = x; p.y = y; p.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)${p.tail}`;
}
/** Pin an element to a place on the flat map; `tail` is added to its transform. */
export function pin(el: HTMLElement | SVGElement, at: readonly [number, number] | readonly number[], tail = '', dx = 0, dy = 0): Pin {
  const p: Pin = { el, v: onGlobe(at), goal: null, dx, dy, tail, sheet: sheets.get(el.parentElement!) ?? null, x: 0, y: 0, sx: 0, sy: 0, on: null }; pins.add(p); if (now) set(p, look(p)); return p;
}
export const unpin = (p: Pin | null | undefined) => { if (p) pins.delete(p); };
/** It belongs somewhere else now: it slides there (a marching brigade), unless that is far off. */
export function repin(p: Pin, at: readonly [number, number] | readonly number[], tail: string, dx: number, dy: number) {
  const v = onGlobe(at);
  if (p.goal ? p.goal !== v : p.v !== v) { if (v.distanceToSquared(p.v) < 0.02) { p.v = p.v.clone(); p.goal = v; } else { p.v = v; p.goal = null; } }
  if (p.dx !== dx || p.dy !== dy || p.tail !== tail) { p.dx = dx; p.dy = dy; p.tail = tail; p.x = 1e9; }
  if (now) set(p, look(p));
}
export function sheet(el: HTMLElement): () => void { const s: Sheet = { el, x: 0, y: 0 }; sheets.set(el, s); live.add(s); return () => { live.delete(s); }; }
/** Is something still sliding to its new place? The map keeps its full pace until it is there. */
export const pinsMoving = (): boolean => sliding;
let sliding = false;

const m = new THREE.Matrix4(), eye = new THREE.Vector3();
/** Once per picture, from the renderer. */
export function placePins(camera: THREE.PerspectiveCamera, w: number, h: number, dt: number) {
  m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); eye.copy(camera.position);
  now = { e: m.elements, w, h, eye }; sliding = false;
  const drift = new Map<Sheet, { x: number[]; y: number[] }>(), shown: boolean[] = [], ease = 1 - Math.exp(-dt * 9);
  let i = 0;
  for (const p of pins) {
    p.sheet ??= sheets.get(p.el.parentElement!) ?? null; // (a sheet is on the page only after what lies on it)
    if (p.goal) { p.v.lerp(p.goal, ease); if (p.v.distanceToSquared(p.goal) < 1e-9) { p.v = p.goal; p.goal = null; } else sliding = true; }
    const on = (shown[i++] = look(p));
    if (!on || p.on !== true || !p.sheet || p.sx < -60 || p.sy < -60 || p.sx > w + 60 || p.sy > h + 60) continue;
    let d = drift.get(p.sheet); if (!d) drift.set(p.sheet, (d = { x: [], y: [] })); d.x.push(p.sx - p.x); d.y.push(p.sy - p.y);
  }
  const mid = (a: number[]) => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
  for (const [s, d] of drift) { const x = mid(d.x), y = mid(d.y); if (Math.abs(x - s.x) + Math.abs(y - s.y) > 0.05) { s.x = x; s.y = y; s.el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`; } }
  i = 0; for (const p of pins) set(p, shown[i++]);
}
