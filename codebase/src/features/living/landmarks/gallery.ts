/** Every landmark and natural wonder on a table, to look at and approve: `?landmarks` (nothing of the campaign is loaded). For tools: window.__marks. */
import * as THREE from 'three';
import { Crowd } from '../crowd';
import { Piece, PIECES, type PieceId } from '../pieces';
import { Stage } from '../stage';
import { LANDMARK_MODELS, NATURE_MODELS } from './index';
import { build } from './kit';

export function openGallery(root: HTMLElement) {
  root.innerHTML = ''; const canvas = document.createElement('canvas'); Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', display: 'block' }); root.append(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }), stage = new Stage(renderer); stage.size(innerWidth, innerHeight); stage.set('P', 'day'); stage.shared.uMotion.value = 0;
  (PIECES as Record<string, unknown>)['lm:table'] = new Piece({ name: 'Table', scale: 1, model: build((k) => k.box(400, 1, 400, 0, -1, 0, '#a3ad7c', 'leaf')) }, 'lm:table');
  const crowd = new Crowd(stage.scene, stage.shared); crowd.near = 1e6;
  /** Draws these pieces in rows of `cols`, `step` apart. */
  const draw = (ids: string[], cols: number, o: { step?: number; far?: number; tilt?: number; yaw?: number; lod?: 0 | 1; night?: boolean; y?: number; size?: number; row?: number } = {}) => {
    const step = o.step ?? 7.6, rows = Math.ceil(ids.length / cols), deep = o.row ?? step * 1.5; stage.set('P', o.night ? 'night' : 'day'); stage.aim({ x: 0, z: 0, far: o.far ?? 40, tilt: o.tilt, yaw: o.yaw, y: o.y }, 17); crowd.near = o.lod ? 0 : 1e6; crowd.begin(stage.camera, o.lod ? 1e6 : o.far ?? 40);
    crowd.put('lm:table' as PieceId, { x: 0, y: 0, z: 0 }); ids.forEach((id, i) => crowd.put(id as PieceId, { x: ((i % cols) - (cols - 1) / 2) * step, y: 0, z: (Math.floor(i / cols) - (rows - 1) / 2) * deep, size: id.startsWith('nat:') ? o.size ?? 4 : 1 })); crowd.end(o.far ?? 40); stage.render(17, 17);
  };
  const all = [...LANDMARK_MODELS.map((k) => `lm:${k}`), ...NATURE_MODELS.map((k) => `nat:${k}`)];
  const stats = () => all.map((id) => { const p = PIECES[id as PieceId], n = (l: number) => p.geometry(l).attributes.position.count / 3; return { id, near: n(0), far: n(1), h: +p.height().toFixed(1), reach: +p.reach().toFixed(1) }; });
  const ready = stage.warm().then(() => { draw(all.slice(0, 8), 4); return 1; });
  Object.assign(window, { __marks: { ready, draw, all, stats, stage, png: () => canvas.toDataURL('image/webp', 0.9) } });
}
