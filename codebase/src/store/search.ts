/** The search box (S13, SPEC_HUD 4): a country, a place, a unit, a building, a card or a thing to do, by the words a player would type. Every hit opens the same card the map does. */
import { BUILDINGS } from '@/config/buildings';
import { HUD, TOPICS, VERBS, type TopicId } from '@/config/hud';
import { hasNoGovernment, isSovereign } from '@/sim/sovereignty';
import { unitName } from '@/sim/units';
import { askWhere, openTopic, showNation, showPlace, showUnit } from '@/store/askOrder';
import { playerActor } from '@/store/diplomacyStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { capitalProvinceOf } from '@/sim/territory';
import { mapControl } from '@/map/mapControl';

/** Its card, and the map over its capital. */
const goNation = (id: string): void => { showNation(id); const c = useWorldStore.getState().provinces.get(capitalProvinceOf(id) ?? -1)?.centroid; if (c) mapControl.focus(c[0], c[1]); };

export interface Hit { key: string; label: string; what: string; go: () => void }
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** 3 = it starts so, 2 = a word of it starts so, 1 = it is in there. */
const fit = (text: string, q: string): number => { const t = plain(text), i = t.indexOf(q); return i < 0 ? 0 : i === 0 ? 3 : /[\s(,-]/.test(t[i - 1]) ? 2 : 1; };

export function find(text: string): Hit[] {
  const q = plain(text.trim());
  if (!q) return [];
  const out: (Hit & { n: number })[] = [], w = useWorldStore.getState(), me = playerActor();
  const add = (n: number, bonus: number, h: Hit) => { if (n) out.push({ ...h, n: n * 10 + bonus }); };
  for (const v of VERBS) add(Math.max(fit(v.words, q), fit(v.label, q)), 9, { key: `v${v.label}`, label: v.label, what: 'Do', go: () => openTopic(v.topic) });
  for (const id of Object.keys(TOPICS) as TopicId[]) { const t = TOPICS[id]; add(Math.max(fit(t.title, q), Math.min(2, fit('find' in t ? t.find : '', q))), 8, { key: id, label: t.title, what: t.says, go: () => openTopic(id) }); }
  for (const n of w.nations.values()) if (isSovereign(n.id) && !hasNoGovernment(n.id)) add(fit(n.name, q), 7, { key: `n${n.id}`, label: n.name, what: 'Country', go: () => (n.id === me ? openTopic('nation.summary') : goNation(n.id)) });
  for (const b of BUILDINGS) add(fit(b.name, q), 6, { key: `b${b.code}`, label: b.name, what: 'Build it', go: () => askWhere(b.code, b.name) });
  for (const u of useUnitStore.getState().units) if (u.nation === me && u.strength > 0) add(fit(unitName(u), q), 5, { key: u.id, label: unitName(u), what: `Our unit, ${w.provinces.get(u.location)?.name ?? ''}`, go: () => showUnit(u.id) });
  if (q.length >= 3) for (const p of w.provinces.values()) if (!p.isSea) add(fit(p.name, q), p.nationId === me ? 4 : 1, { key: `p${p.id}`, label: p.name, what: w.nations.get(p.nationId)?.name ?? '', go: () => showPlace(p.id) });
  return out.sort((a, b) => b.n - a.n || a.label.length - b.label.length || (a.key < b.key ? -1 : 1)).slice(0, HUD.found);
}
