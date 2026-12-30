/**
 * What stands on a marker: a silhouette of the unit in black and white, cut from paper. Each is made here from the unit's own model, so it always
 * shows the right machine: vehicles, ships and people from the side, aircraft from above, the nose to the right. Dark body, a grey for what
 * faces the light, white for glass and for the lines between the parts; then a paper edge and a hard shadow.
 */
import * as THREE from 'three';
import { RIG } from './kit';
import { MAT } from './look';
import { PIECES, type PieceId } from './pieces';
import made from './signs.json';
import url from './signs.png';

interface Part { id: PieceId; /** Along, up, away from the eye; metres. */ at?: [number, number, number]; size?: number }
interface Cut { top?: boolean; /** The gun raised, in radians. */ gun?: number; /** Made taller than it is: long ships would be a line. */ tall?: number; /** Nothing above this height, in metres: no aerials. */ lid?: number; /** A ship: cut at the water, its bow leaning forward. */ sea?: boolean; /** Turned a little to the eye. */ turn?: number; parts?: Part[] }
const side = (gun = 0, lid = 99): Cut => ({ gun, lid }), top: Cut = { top: true }, wide = (tall: number): Cut => ({ top: true, tall }), ship = (tall = 1.5): Cut => ({ tall, sea: true }), men = (...parts: Part[]): Cut => ({ parts, turn: 0.42, lid: 2.6 });
const ROW: Partial<Record<PieceId, Cut>> = {
  castTank: side(0.12), lightTank: side(0.12), heavyTank: side(0.1, 3.7), tankKiller: side(0.1), motorised: side(), tank: side(0.12, 3.05), unmannedTank: side(0.12, 3.2), railTank: side(0.12, 3.2), ifv: side(0.14), wheeled: side(0.1), mineTruck: side(), robot: side(0.12),
  towedGun: side(0.3), howitzer: side(0.45, 3.65), rocketLorry: side(0.3), mortar: men({ id: 'mortar', size: 1.3 }, { id: 'soldier', at: [-1.7, 0, 0.4] }), flak: side(0.35), laser: side(0.2), longAir: side(), ballistic: side(), cruise: side(), coastal: side(),
  soldier: men({ id: 'soldier' }, { id: 'rocketman', at: [-1, 0, 1] }, { id: 'soldier', at: [1.15, 0, 1.4] }), militia: men({ id: 'militia' }, { id: 'militia2', at: [-0.95, 0, 1] }), riot: men({ id: 'riot' }, { id: 'riot', at: [-0.85, 0, 1] }, { id: 'riot', at: [-1.7, 0, 2] }), mountain: men({ id: 'mountain' }, { id: 'mountain', at: [-1, 0, 1] }), marine: men({ id: 'marine' }, { id: 'marine', at: [-1, 0, 1] }), special: men({ id: 'special' }, { id: 'special', at: [-1, 0, 1] }), canopy: { ...men({ id: 'canopy' }, { id: 'soldier', size: 1.5, at: [0, -1.4, -3] }), lid: 99 }, powered: { ...men({ id: 'powered' }), lid: 99, turn: 0.75 },
  jeep: side(), truck: side(), fuelLorry: side(), dozer: side(), bridgeLayer: side(), command: side(), radarLorry: side(), ewLorry: side(), post: side(),
  jet: top, swept: top, multirole: top, interceptor: top, stealthStrike: top, gunship: wide(0.76), swarm: wide(0.8), stealth: top, sixth: top, wingman: top, attacker: top, propBomber: wide(0.76), jetBomber: wide(0.8), swingBomber: wide(0.86), flyingWing: wide(0.76), newWing: wide(0.76), earlyWarning: wide(0.84), refueller: wide(0.84), tactical: wide(0.76), airlifter: wide(0.84),
  heli: side(), utility: side(), tandem: side(), tiltrotor: wide(0.9), quad: wide(0.8), watcher: wide(0.6), oneWay: top, spySat: wide(0.72), comSat: wide(0.66), hunterSat: top,
  carrier: ship(1.9), superCarrier: ship(1.9), lightCarrier: ship(1.7), heliCarrier: ship(1.5), gunDestroyer: ship(), missileDestroyer: ship(), corvette: ship(1.3), missileBoat: ship(1.1), cruiser: ship(1.6), frigate: ship(), droneShip: ship(1.3), attackSub: { tall: 1.4 }, missileSub: { tall: 1.4 }, robotSub: { tall: 1.2 }, assault: ship(1.6), landing: ship(1.2), oiler: ship(), gunboat: ship(1.1),
};
export const SIGNS = Object.keys(ROW) as PieceId[];
export const signOf = (id: PieceId) => Math.max(0, SIGNS.indexOf(id));
/** Size of a drawing, in dots. */
export const SW = 240, SH = 140;
export const CUTS = (() => { const t = new THREE.DataArrayTexture(new Uint8Array(SW * SH * 4 * SIGNS.length), SW, SH, SIGNS.length); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();

const INK = [30, 26, 22], GREY = [112, 103, 90], PAPER = [246, 240, 225];
const sheet = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true })!; };
function cut(id: PieceId): CanvasRenderingContext2D {
  const how = ROW[id]!, K = 3, W = SW * K, H = SH * K, pad = 8 * K, tri: number[] = [], stuff: number[] = [], lamp = [MAT.glass, MAT.lamp, MAT.pane, MAT.hot] as number[];
  for (const part of how.parts ?? [{ id }]) { const g = PIECES[part.id].geometry(0), e = g.attributes.aAux, bow = -g.boundingBox!.min.z, turn = how.turn ?? 0, p = g.attributes.position, c = g.attributes.aCol, r = g.attributes.aRig, [dx, dy, dz] = part.at ?? [0, 0, 0], s = part.size ?? 1;
    for (let i = 0; i < p.count; i++) { let y = p.getY(i), z = p.getZ(i), x = p.getX(i); const kind = r.getX(i); if (how.gun && kind === RIG.gun) { const py = r.getZ(i), pz = r.getW(i), a = how.gun, Y = y - py, Z = (z - pz) * (z < pz - 3 ? 1 : 1) * 0.76; y = py + Y * Math.cos(a) - Z * Math.sin(a); z = pz + Y * Math.sin(a) + Z * Math.cos(a); }
      // people run: one leg forward, one behind and bent
      if (kind === RIG.thigh || kind === RIG.shin) { const hip = r.getZ(i), leg = e.getX(i), a = leg > 0 ? 0.62 : -0.42; if (kind === RIG.shin) { const knee = e.getY(i), b = leg > 0 ? -0.35 : -0.85, Y = y - knee; y = knee + Y * Math.cos(b) - z * Math.sin(b); z = Y * Math.sin(b) + z * Math.cos(b); } const Y = y - hip; y = hip + Y * Math.cos(a) - z * Math.sin(a); z = Y * Math.sin(a) + z * Math.cos(a); }
      if (turn) { const X = x * Math.cos(turn) - z * Math.sin(turn); z = x * Math.sin(turn) + z * Math.cos(turn); x = X; }
      if (how.sea) { y = Math.max(0, y); const fore = Math.max(0, (-z / bow - 0.62) / 0.38), aft = Math.max(0, (z / bow - 0.8) / 0.2); z += fore * fore * Math.max(0, 1 - y / (bow * 0.13)) * bow * 0.17 - aft * Math.max(0, 1 - y / (bow * 0.13)) * bow * 0.05; }
      tri.push(-z * s + dx, (how.top ? -x : (kind === RIG.gun ? y : Math.min(y, how.lid ?? 99))) * (how.tall ?? 1) * s + dy, (how.top ? y : x) * s - dz); stuff.push(c.getW(i)); } }
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < tri.length; i += 3) { a = Math.min(a, tri[i]); b = Math.max(b, tri[i]); c = Math.min(c, tri[i + 1]); d = Math.max(d, tri[i + 1]); }
  const k = Math.min((W - pad * 2) / (b - a), (H - pad * 2) / (d - c)), deep = new Float32Array(W * H).fill(-1e9), nor = new Float32Array(W * H * 3), mat = new Uint8Array(W * H), ox = W / 2 - ((a + b) / 2) * k, oy = H - pad + c * k;
  for (let i = 0; i < tri.length; i += 9) { const x0 = tri[i] * k + ox, y0 = oy - tri[i + 1] * k, z0 = tri[i + 2], x1 = tri[i + 3] * k + ox, y1 = oy - tri[i + 4] * k, z1 = tri[i + 5], x2 = tri[i + 6] * k + ox, y2 = oy - tri[i + 7] * k, z2 = tri[i + 8], area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(area) < 0.01) continue;
    let nx = -(y1 - y0) * (z2 - z0) * k + (y2 - y0) * (z1 - z0) * k, ny = (z1 - z0) * k * (x2 - x0) - (x1 - x0) * (z2 - z0) * k, nz = -area; ny = -ny; const l = Math.hypot(nx, ny, nz) || 1, f = nz < 0 ? -1 / l : 1 / l; nx *= f; ny *= f; nz *= f;
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1, y2))); y <= Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2))); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1, x2))); x <= Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2))); x++) { const u = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / area, v = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / area, w = 1 - u - v; if (u < -0.002 || v < -0.002 || w < -0.002) continue; const z = u * z0 + v * z1 + w * z2, q = y * W + x; if (z <= deep[q]) continue; deep[q] = z; nor[q * 3] = nx; nor[q * 3 + 1] = ny; nor[q * 3 + 2] = nz; mat[q] = stuff[i / 3]; } }
  // tones and lines
  const g = sheet(W, H), img = g.createImageData(W, H), px = img.data, gap = (Math.min(b - a, (d - c) * 2.4)) * 0.035, step = 2; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = y * W + x; if (deep[q] < -1e8) continue; const nx = nor[q * 3], ny = nor[q * 3 + 1], light = ny * 0.86 - nx * 0.34; let t = lamp.includes(mat[q]) ? PAPER : light > (how.top ? 0.2 : 0.42) ? GREY : INK;
    if (x > step && y > step && x < W - step && y < H - step) for (const o of [step, -step, W * step, -W * step]) { const e = q + o; if (deep[e] < -1e8) continue; if (deep[q] - deep[e] > gap) t = PAPER; else if (nx * nor[e * 3] + ny * nor[e * 3 + 1] + nor[q * 3 + 2] * nor[e * 3 + 2] < 0.45 && t === INK) t = GREY; else if (deep[q] - deep[e] > gap * 0.3 && t === INK) t = GREY; }
    px[q * 4] = t[0]; px[q * 4 + 1] = t[1]; px[q * 4 + 2] = t[2]; px[q * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  // the paper round it
  const flat = (rgb: number[]) => { const f = sheet(W, H); f.drawImage(g.canvas, 0, 0); f.globalCompositeOperation = 'source-in'; f.fillStyle = `rgb(${rgb})`; f.fillRect(0, 0, W, H); return f.canvas; }, ink = flat(INK), paper = flat(PAPER), out = sheet(W, H), ring = (c2: HTMLCanvasElement, r: number, ex = 0, ey = 0) => { for (let i = 0; i < 28; i++) { const w = (i / 28) * Math.PI * 2; out.drawImage(c2, Math.cos(w) * r + ex, Math.sin(w) * r + ey); } };
  ring(ink, 6 * K, 1.6 * K, 1.8 * K); ring(ink, 6 * K); ring(paper, 4.2 * K); ring(paper, 2 * K); ring(ink, 0.7 * K); out.drawImage(g.canvas, 0, 0); return out;
}
const COLS = 8;
/** They never change, so they lie ready in signs.png, in the order of signs.json. `node scripts/play/living-signs.mjs` makes both anew from the models. */
export function bakeSigns(): { ids: string[]; png: string } { const g = sheet(COLS * SW, Math.ceil(SIGNS.length / COLS) * SH); SIGNS.forEach((id, i) => { g.imageSmoothingQuality = 'high'; g.drawImage(cut(id).canvas, (i % COLS) * SW, Math.floor(i / COLS) * SH, SW, SH); }); return { ids: SIGNS, png: g.canvas.toDataURL('image/png') }; }
export async function loadSigns() {
  const img = new Image(); img.src = url; await img.decode(); const g = sheet(img.naturalWidth, img.naturalHeight), all = CUTS.image.data as Uint8Array; g.drawImage(img, 0, 0);
  SIGNS.forEach((id, layer) => { const at = (made as string[]).indexOf(id); if (at < 0) return; const d = g.getImageData((at % COLS) * SW, Math.floor(at / COLS) * SH, SW, SH).data; for (let y = 0; y < SH; y++) all.set(d.subarray((SH - 1 - y) * SW * 4, (SH - y) * SW * 4), (layer * SH + y) * SW * 4); });
  for (let i = 0; i < all.length; i += 4) if (!all[i + 3]) { all[i] = INK[0]; all[i + 1] = INK[1]; all[i + 2] = INK[2]; }
  CUTS.needsUpdate = true;
}
/** One of them as a picture for a card. */
export function signSheet(layer: number): HTMLCanvasElement { const s = sheet(SW, SH), d = s.createImageData(SW, SH), src = CUTS.image.data as Uint8Array; for (let y = 0; y < SH; y++) d.data.set(src.subarray((layer * SH + SH - 1 - y) * SW * 4, (layer * SH + SH - y) * SW * 4), y * SW * 4); s.putImageData(d, 0, 0); return s.canvas; }
/** All of them on one sheet, to look at. */
export function sheetOfSigns(cols = 7): string { const n = SIGNS.length, g = sheet(cols * (SW + 20), Math.ceil(n / cols) * (SH + 40)); g.fillStyle = '#b5c878'; g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.font = '18px sans-serif'; SIGNS.forEach((id, i) => { const x = (i % cols) * (SW + 20) + 10, y = Math.floor(i / cols) * (SH + 40) + 8; g.drawImage(signSheet(i), x, y); g.fillStyle = '#222'; g.fillText(id, x + 6, y + SH + 22); }); return g.canvas.toDataURL('image/png'); }
