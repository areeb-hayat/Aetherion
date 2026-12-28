import { useAttack } from '@/store/attackOpen';
import { toggleGoer } from '@/store/attackFlow';
/** "Where should it go?": the one way a move is asked for, from the unit's card
 *  or by clicking the unit on the map. The next click on the map answers. */
import { UNIT_TYPES } from '@/config/units';
import { turnWord } from '@/store/turns';
import { whenWord } from '@/lib/turnText';
import { RAISED_AT, INSTALLATION_LABEL } from '@/config/installations';
import { domainOfType, unitName } from '@/sim/units';
import { useUnitStore } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { playerActor } from '@/store/diplomacyStore';
import { gameDate } from '@/lib/format';

const provinceName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
export const span = (days: number) => turnWord(days);
/** Says what was just ordered, how long it takes, or why not. */
export function tell(headline: string, detail: string, severity: 'INFO' | 'HIGH' = 'INFO') {
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'MILITARY', severity, headline, detail, quiet: severity === 'INFO' });
}

/** Ask the map for a place, then run the order there. */
export function askPlace(label: string, run: (pid: number) => { ok: boolean; reason?: string; days?: number; met?: boolean }, done: (pid: number) => string, valid?: ReadonlySet<number>, says?: (pid: number) => { title: string; detail?: string } | null) {
  useUIStore.getState().setPick({ label, valid, says, go: (pid) => {
    const r = run(pid);
    if (!r.ok) return tell(r.reason ?? 'Not possible', '', 'HIGH'); // still asking: click somewhere else
    useUIStore.getState().setPick(null);
    tell(done(pid), r.met ? 'It has met the enemy. They fight when you end the turn.' : r.days ? `There ${whenWord(r.days)}, about ${gameDate(useSimStore.getState().gameHours + r.days * 24)}.` : 'Done.');
  } });
}

export function orderMove(id: string) {
  const store = useUnitStore.getState();
  const u = store.units.find((x) => x.id === id);
  if (!u || u.nation !== playerActor()) return;
  const name = unitName(u);
  const domain = domainOfType(u.type);
  if (domain === 'land') return askPlace(`Click where ${name} should go: a province, or a zone of its own`, (pid) => {
    const zone = useZoneSelect.getState().zone;
    if (pid === u.location) return zone !== null ? store.placeOnZone(u.id, zone) : { ok: false, reason: 'It is already there. Zoom in to pick a zone.' };
    return store.move(u.id, pid, zone ?? undefined);
  }, (pid) => `${name} ordered to ${provinceName(pid)}`);
  if (domain === 'naval') return askPlace(`Click the water or naval base ${name} should sail to`, (pid) => store.sail(u.id, pid), (pid) => `${name} sailing to ${provinceName(pid)}`);
  return askPlace(`Click an ${INSTALLATION_LABEL[RAISED_AT[domain]].toLowerCase()} to move ${name} to`, (pid) => store.rebase(u.id, pid), (pid) => `${name} on its way to ${provinceName(pid)}`);
}

/** A unit clicked on the map: picked, and ready to be sent. Clicking the same
 *  stack again goes on to the next in it. While a place is being asked for, the
 *  click means the ground it stands on. */
export function clickUnit(ids: string[], additive = false) {
  // an attack is being put together: he goes along, or stays
  if (useAttack.getState().now?.arm) { if (ids.map((id) => toggleGoer(id)).some((x) => x)) return; useUIStore.getState().setConfirm(null); }
  if (additive) return toggleInGroup(ids);
  const sel = useUnitMarkerStore.getState().selectedUnit;
  const i = ids.indexOf(sel ?? '');
  const pick = useUIStore.getState().pick;
  if (pick && i < 0) {
    const at = useUnitStore.getState().units.find((u) => u.id === ids[0])?.location;
    if (at !== undefined) return useUIStore.getState().select(at); // asks first, like any other click
  }
  const next = ids[(i + 1) % ids.length];
  useUIStore.setState({ pick: null, selectedProvinceId: null });
  // picking a unit only picks it: its card and its ring show, and the next click on the map is an order (store/clickStrike), not a question
  useUnitMarkerStore.getState().setStack(ids.length > 1 ? ids : []);
  useUnitMarkerStore.getState().selectUnit(next);
}

/** Ctrl+click: add the unit to the group, or take it out. The group is then ordered together (store/groupOrders). */
export function toggleInGroup(ids: string[]) {
  const m = useUnitMarkerStore.getState();
  const mine = useUnitStore.getState().units.filter((u) => ids.includes(u.id) && u.nation === playerActor() && domainOfType(u.type) === 'land').map((u) => u.id);
  if (!mine.length) return;
  const base = m.group.length ? m.group : m.selectedUnit ? [m.selectedUnit] : [];
  const next = mine.every((id) => base.includes(id)) ? base.filter((id) => !mine.includes(id)) : [...new Set([...base, ...mine])];
  m.setGroup(next.length > 1 ? next : []);
  if (next.length <= 1) m.selectUnit(next[0] ?? null);
}

/** Double-click: every land unit of ours of that type, picked together. */
export function selectAllOfType(id: string) {
  const all = useUnitStore.getState().units;
  const u = all.find((x) => x.id === id);
  if (!u || u.nation !== playerActor()) return;
  const same = all.filter((x) => x.nation === u.nation && x.type === u.type && x.strength > 0 && domainOfType(x.type) === 'land').map((x) => x.id);
  const m = useUnitMarkerStore.getState();
  if (same.length > 1) { m.selectUnit(null); m.setGroup(same); tell(`${same.length} ${UNIT_TYPES[u.type].label.toLowerCase()}s picked`, 'Click a gold province to send them together.'); }
}
