/** Asking the map where a nuclear weapon falls: the zones in reach light up, a click names the zone and shows all it would take, and one word fires it. */
import { FIRST_USE, type StrikeKind } from '@/config/nuclear';
import { compact } from '@/lib/format';
import { mapControl } from '@/map/mapControl';
import { isLake, ringsOfZone, zonesOf, type Zone } from '@/sim/zones';
import { playerActor } from '@/store/diplomacyStore';
import { useNuclearStore } from '@/store/nuclearStore';
import { blastPlan, nukeReaches, warheadCarriers } from '@/store/nukeBlast';
import { useUIStore } from '@/store/uiStore';
import { controllerOf } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useWorldStore } from '@/store/worldStore';
import { knownOn, zoneWords } from '@/store/zoneStrike';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';
import { useSimStore } from '@/store/simStore';

/** The zone of a province under a point of the screen. */
export function zoneAtScreen(pid: number, x: number, y: number): Zone | null {
  const p = { x: 0, y: 0 };
  for (const z of zonesOf(pid)) for (const ring of ringsOfZone(z)) {
    let inside = false, px = 0, py = 0, any = false;
    for (let i = 0; i <= ring.length; i += 2) {
      const k = i % ring.length;
      if (!mapControl.project(ring[k], ring[k + 1], p)) { inside = false; break; }
      if (any && (p.y > y) !== (py > y) && x < ((px - p.x) * (y - p.y)) / (py - p.y) + p.x) inside = !inside;
      px = p.x; py = p.y; any = true;
    }
    if (inside) return z;
  }
  return null;
}
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

/** What the bar says before it falls. */
export function nukeSays(kind: StrikeKind, foe: string, zone: Zone): { title: string; detail: string; zones: number[]; final: true } {
  const p = blastPlan(playerActor() ?? '', kind, zone), some = (n: number, one: string, many = `${one}s`) => (n ? `${n} ${n === 1 ? one : many}` : '');
  const gone = [some(p.units, 'unit of theirs', 'units of theirs'), some(p.buildings, 'development'), some(p.bases.length, 'base')].filter(Boolean).join(', ');
  const parts = [
    `Takes ${p.zones.length} zones${p.provinces > 1 ? ` in ${p.provinces} provinces` : ''}`, `about ${compact(p.dead)} dead`, gone ? `hits ${gone}` : '',
    p.ours ? `${some(p.ours, 'unit', 'units')} of OURS ${p.ours === 1 ? 'stands' : 'stand'} there` : '', p.others.length ? `it also falls on ${p.others.map(nm).join(' and ')}` : '',
    'the world joins the war against us and they may answer in kind', 'Cannot be taken back',
  ];
  return { title: `Nuclear strike on ${zoneWords(zone)}, ${nm(foe)}`, detail: parts.filter(Boolean).join(' · '), zones: p.zones.map((z) => z.id), final: true };
}

export function askNuke(kind: StrikeKind, foe: string): void {
  const me = playerActor();
  if (!me) return;
  const us = warheadCarriers(me);
  const tell = (headline: string, detail?: string) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'MILITARY', severity: 'HIGH', headline, detail });
  if (!us.length) return tell('Nothing can carry the warhead', 'It takes a missile battery, a missile silo, a bomber, a strike squadron or a missile submarine.');
  const known = new Map<number, { zone: Zone; something: boolean }[]>();
  const zones = (pid: number) => { let l = known.get(pid); if (!l) known.set(pid, (l = controllerOf(pid) === foe ? zonesOf(pid).filter((z) => !isLake(z) && nukeReaches(me, z, us)).map((zone) => ({ zone, something: knownOn(zone, me) })) : [])); return l; };
  const valid = new Set([...useWorldStore.getState().provinces.values()].filter((p) => !p.isSea && zones(p.id).length > 0).map((p) => p.id));
  if (!valid.size) return tell('Out of reach', `Nothing of ours that carries a warhead reaches ${nm(foe)}.`);
  let aim: Zone | null = null;
  useUnitMarkerStore.getState().selectUnit(null);
  useUIStore.setState({ topic: null, thing: null, subject: null, selectedProvinceId: null });
  useUIStore.getState().setPick({
    label: `Click the zone it falls on. It uses ${FIRST_USE.warheads[kind]} warhead${FIRST_USE.warheads[kind] === 1 ? '' : 's'}`, valid, zones,
    says: (pid) => {
      const at = useUIStore.getState().pointer, lit = zones(pid), under = zoneAtScreen(pid, at.x, at.y);
      aim = lit.find((z) => z.zone.id === under?.id)?.zone ?? lit.find((z) => z.something)?.zone ?? lit[0]?.zone ?? null;
      return aim && nukeSays(kind, foe, aim);
    },
    go: () => {
      if (!aim) return;
      useUIStore.getState().setPick(null);
      const r = useNuclearStore.getState().strike(kind, foe, aim.id);
      if (!r.ok) tell('It was not fired', r.reason);
    },
  });
}
