/** Asking the map where a nuclear weapon falls: the zones a loaded one reaches light up, a click opens the window that says what it would do and asks twice (features/war/NukeWindow). */
import { STRIKE_LABEL, type StrikeKind } from '@/config/nuclear';
import { compact } from '@/lib/format';
import { mapControl } from '@/map/mapControl';
import { isLake, ringsOfZone, zonesOf, type Zone } from '@/sim/zones';
import { playerActor } from '@/store/diplomacyStore';
import { blastPlan } from '@/store/nukeBlast';
import { useNukeAsk } from '@/store/nukeAsk';
import { carriersOf, carries } from '@/store/warheads';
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

/** What stands beside the pointer. */
export function nukeSays(kind: StrikeKind, foe: string, zone: Zone): { title: string; detail: string; zones: number[]; final: true } {
  const p = blastPlan(playerActor() ?? '', kind, zone);
  return { title: `${STRIKE_LABEL[kind]} on ${zoneWords(zone)}, ${nm(foe)}`, detail: `Takes ${p.zones.length} ${p.zones.length === 1 ? 'zone' : 'zones'} · about ${compact(p.dead)} dead${p.ours ? ' · OUR OWN units stand there' : ''}`, zones: p.zones.map((z) => z.id), final: true };
}

export function askNuke(kind: StrikeKind, foe: string): void {
  const me = playerActor();
  if (!me) return;
  const us = carriersOf(me).filter((c) => c.ready && c.load?.kind === kind && c.load.of === me);
  const tell = (headline: string, detail?: string) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'MILITARY', severity: 'HIGH', headline, detail });
  if (!us.length) return tell('None of these is loaded', 'Put one in a missile silo, on a missile submarine or on a bomber.');
  const known = new Map<number, { zone: Zone; something: boolean }[]>();
  // every zone within reach that they own or hold, and our own land they stand on
  const zones = (pid: number) => { let l = known.get(pid); if (!l) known.set(pid, (l = controllerOf(pid) === foe || useWorldStore.getState().provinces.get(pid)?.nationId === foe ? zonesOf(pid).filter((z) => !isLake(z) && us.some((c) => carries(me, c, z))).map((zone) => ({ zone, something: knownOn(zone, me) })) : [])); return l; };
  const valid = new Set([...useWorldStore.getState().provinces.values()].filter((p) => !p.isSea && zones(p.id).length > 0).map((p) => p.id));
  if (!valid.size) return tell('Out of reach', `Nothing that is loaded with one reaches ${nm(foe)}.`);
  let aim: Zone | null = null;
  useUnitMarkerStore.getState().selectUnit(null);
  useUIStore.setState({ topic: null, thing: null, subject: null, selectedProvinceId: null });
  useUIStore.getState().setPick({
    label: `${STRIKE_LABEL[kind]}: click the zone it falls on`, valid, zones,
    says: (pid) => {
      const at = useUIStore.getState().pointer, lit = zones(pid), under = zoneAtScreen(pid, at.x, at.y);
      aim = lit.find((z) => z.zone.id === under?.id)?.zone ?? lit.find((z) => z.something)?.zone ?? lit[0]?.zone ?? null;
      return aim && nukeSays(kind, foe, aim);
    },
    go: () => { if (!aim) return; useUIStore.getState().setPick(null); useNukeAsk.setState({ at: { kind, foe, zone: aim.id } }); },
  });
}
