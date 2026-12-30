/** Drawing the front of an army group (docs/SPEC_DOMINATION.md 5.2): press on a zone and draw the line over the map; and the lines that stand, for the map to show. */
import { create } from 'zustand';
import { zoneById, zoneProvince } from '@/sim/zones';
import { zoneAtScreen } from '@/store/askNuke';
import { setFront, useStanding, zonesBetween, type Group } from '@/store/standing';
import { setMapDragHook, useUIStore } from '@/store/uiStore';
import { order } from '@/store/undo';
import { neighbours } from '@/sim/graph';
import { playerActor } from '@/store/diplomacyStore';
import { controllerOf, mapEnemies } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

interface Draw { name: string | null; line: number[]; down: boolean; why: string }
const rest: Draw = { name: null, line: [], down: false, why: '' };
export const useFrontDraw = create<Draw>(() => rest);
const D = () => useFrontDraw.getState();
export function drawFront(name: string | null): void {
  if (name) useUIStore.setState({ subject: null, topic: null, thing: null }); useFrontDraw.setState({ ...rest, name });
  useUIStore.getState().setPick(name === null ? null : { label: `Front of ${name}: press on a zone and draw the line`, go: () => undefined, hint: () => D().why || (D().line.length ? `${D().line.length} zones` : 'Press here and draw') });
}
const under = (): number | null => { const { hoveredProvinceId: pid, pointer: at } = useUIStore.getState(); return pid === null || useWorldStore.getState().provinces.get(pid)?.isSea ? null : zoneAtScreen(pid, at.x, at.y)?.id ?? null; };
/** The zone under the cursor goes on the end of the line; going back over it shortens it. */
function follow(): void {
  const { name, line, down } = D(), z = name && down ? under() : null; if (z === null || line[line.length - 1] === z) return;
  const had = line.indexOf(z); if (had >= 0) return useFrontDraw.setState({ line: line.slice(0, had + 1), why: '' });
  const more = line.length ? zonesBetween(line[line.length - 1], z) : [z]; useFrontDraw.setState(more ? { line: [...line, ...more.filter((q) => !line.includes(q))], why: '' } : { why: 'No way over land leads there' });
}
setMapDragHook({
  down: () => { if (!D().name) return false; const z = under(); if (z === null) return false; useFrontDraw.setState({ line: [z], down: true, why: '' }); return true; },
  move: follow,
  up: () => {
    follow(); const { name, line } = D(); if (!name) return; let why = '';
    if (line.length) order(`Front of ${name}`, () => { const r = setFront(name, line); why = r.ok ? '' : r.reason ?? ''; });
    if (why) useFrontDraw.setState({ line: [], down: false, why }); else drawFront(null);
  },
});
useUIStore.subscribe((s, p) => { if (p.pick && !s.pick && D().name) useFrontDraw.setState(rest); });

export interface FrontLine { name: string; pts: (readonly [number, number])[]; aim: Group['aim']; ids: string[]; drawing: boolean; /** Where the enemy is, for the teeth of the line: they point at him. */ foe: readonly number[] | null }
/** The fronts of our groups, and the one being drawn. */
export function frontLines(): FrontLine[] {
  const pts = (l: readonly number[]) => l.flatMap((z) => { const q = zoneById(z); return q ? [[q.c[0], q.c[1]] as const] : []; }), d = D();
  const W = useWorldStore.getState().provinces, us = playerActor() ?? '', foeOf = (l: readonly number[]): readonly number[] | null => {
    const by = [...new Set([...new Set(l.map(zoneProvince))].flatMap((p) => [...neighbours(p)]))].filter((p) => !W.get(p)?.isSea && mapEnemies(controllerOf(p), us)).map((p) => W.get(p)!.centroid); return by.length ? [by.reduce((n, c) => n + c[0], 0) / by.length, by.reduce((n, c) => n + c[1], 0) / by.length] : null; };
  // the line it stands on, without the small bends from middle to middle
  const smooth = (p: (readonly [number, number])[]) => { for (let k = 0; k < 3; k++) p = p.map((q, i) => (i && i < p.length - 1 ? [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4] as const : q)); return p; };
  const list: FrontLine[] = useStanding.getState().groups.filter((g) => g.line?.length && g.aim && g.name !== d.name).map((g) => ({ name: g.name, pts: smooth(pts(g.line!)), aim: g.aim, ids: g.ids, drawing: false, foe: foeOf(g.line!) }));
  if (d.name && d.line.length) list.push({ name: d.name, pts: pts(d.line), aim: undefined, ids: [], drawing: true, foe: null });
  return list;
}
/** Its provinces, for words: "from Lahore to Kasur". */
export function frontWords(line: readonly number[]): string {
  const name = (z: number) => useWorldStore.getState().provinces.get(zoneProvince(z))?.name ?? '', a = name(line[0]), b = name(line[line.length - 1]); return a === b ? `in ${a}` : `from ${a} to ${b}`;
}
