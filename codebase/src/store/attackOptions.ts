/**
 * One question for the unit card: "what can THIS unit attack from where it stands, and how would it go?"
 * (owner: see squadrons and ships on the map, click one, launch attacks). The card asks attackOptions(unitId) and draws one
 * button per option; the target is a province id (a sea cell for ships). Launching is an existing action:
 *   assault -> launchAssault(ids, target)   (store/assault: all brigades arrive on one day; pass the whole selection)
 *   strike  -> useUnitStore.fly(id, 'STRIKE', target, kind)   (aircraft and missiles)
 *   shell   -> useUnitStore.fire(id, target)   raid -> raid(id, target)   engage -> sail(id, target)
 */
import { useUnitStore, controllerOf, mapEnemies } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';
import { assaultPlan, launchAssault } from '@/store/assault';
import { attackZone } from '@/store/clickStrike';
import { reach, targets } from '@/store/reach';
import { seenBy } from '@/store/landWar';
import { neighbours } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { domainOfType } from '@/sim/units';
import { RAID_TYPES } from '@/config/hardWar';
import type { StrikeTarget } from '@/config/air';

export interface AttackOption {
  kind: 'assault' | 'strike' | 'shell' | 'raid' | 'engage';
  label: string; target: number; targetName: string;
  odds: 'strong' | 'fair' | 'thin' | 'hopeless' | null;
  says: string; ok: boolean; reason?: string;
  /** For a strike: what kind of target to name when launching it. */
  strike?: StrikeTarget;
}

/** What a strike on this target is called when ordered. */
const strikeKind = (t: { kind: string; label: string }): StrikeTarget =>
  t.kind === 'base' ? (/air/i.test(t.label) ? 'AIRBASE' : 'PORT') : t.kind === 'works' ? (/rail|line|hub|bridge|tunnel/i.test(t.label) ? 'RAIL' : /port|harbour/i.test(t.label) ? 'PORT' : 'POWER')
    : t.kind === 'unit' && /ship|frigate|destroyer|cruiser|carrier|submarine|fleet|boat/i.test(t.label) ? 'SHIPS' : 'UNITS';

const nameOf = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? String(pid);

/** Run the option as the action it names. */
export function launchOption(u: { id: string }, o: AttackOption): { ok: boolean; reason?: string } {
  const s = useUnitStore.getState();
  switch (o.kind) {
    case 'assault': return launchAssault([u.id], o.target, attackZone(o.target, playerActor() ?? '') ?? undefined);
    case 'strike': return s.fly(u.id, 'STRIKE', o.target, o.strike);
    case 'shell': return s.fire(u.id, o.target);
    case 'raid': return s.raid(u.id, o.target);
    case 'engage': return s.sail(u.id, o.target);
  }
}

export function attackOptions(unitId: string): AttackOption[] {
  const st = useUnitStore.getState();
  const u = st.units.find((x) => x.id === unitId);
  const me = playerActor();
  if (!u || u.nation !== me || u.strength <= 0) return [];
  const domain = domainOfType(u.type);
  const out: AttackOption[] = [];
  if (domain === 'land') {
    const near = new Set<number>([u.location, ...neighbours(u.location)]);
    for (const pid of near) {
      const p = useWorldStore.getState().provinces.get(pid);
      const zone = !p || p.isSea ? null : attackZone(pid, me); if (zone === null) continue;
      const plan = assaultPlan([u.id], pid, undefined, zone);
      out.push({ kind: 'assault', label: 'Assault', target: pid, targetName: nameOf(pid), odds: plan.ok ? plan.verdict : null, says: plan.says, ok: plan.ok, reason: plan.reason });
      if (u.type === 'ARTILLERY') out.push({ kind: 'shell', label: 'Shell', target: pid, targetName: nameOf(pid), odds: null, says: 'Wear the defenders down before the brigades go in.', ok: true });
    }
    const def = RAID_TYPES[u.type];
    if (def) {
      for (const p of useWorldStore.getState().provinces.values()) {
        if (p.isSea || !mapEnemies(controllerOf(p.id), me) || distanceKm(u.location, p.id) > def.reachKm) continue;
        out.push({ kind: 'raid', label: def.label, target: p.id, targetName: p.name, odds: null, says: 'Hit depots, guns and air defence, then come home.', ok: true });
      }
    }
  } else if (domain === 'air' || domain === 'missile') {
    const r = reach(u.id);
    for (const t of targets(u.id, r).slice(0, 12)) {
      const f = t.forecast;
      out.push({ strike: strikeKind(t), kind: 'strike', label: `Strike ${t.label.toLowerCase()}`, target: t.pid, targetName: nameOf(t.pid), odds: f ? (f.targetLoss > 0.5 ? 'strong' : f.targetLoss > 0.25 ? 'fair' : 'thin') : null,
        says: f ? `About ${Math.round(f.targetLoss * 100)}% of it destroyed; ${f.lostAircraft.toFixed(1)} aircraft lost to ${f.defences} defences.` : 'No forecast: not enough is known.', ok: true });
    }
  } else if (domain === 'naval') {
    const seen = seenBy(me);
    const ours = st.units.filter((x) => x.nation === me && domainOfType(x.type) === 'naval' && x.location === u.location);
    const byCell = new Map<number, number>();
    for (const e of st.units) if (e.nation !== me && domainOfType(e.type) === 'naval' && e.strength > 0 && mapEnemies(me, e.nation) && seen?.has(e.id) && distanceKm(u.location, e.location) <= 2500) byCell.set(e.location, (byCell.get(e.location) ?? 0) + 1);
    for (const [cell, n] of byCell) {
      const ratio = ours.length / n;
      out.push({ kind: 'engage', label: 'Engage fleet', target: cell, targetName: `${n} enemy ship${n === 1 ? '' : 's'} near ${nameOf(cell)}`, odds: ratio >= 2 ? 'strong' : ratio >= 1.2 ? 'fair' : ratio >= 0.7 ? 'thin' : 'hopeless', says: `${ours.length} of ours here against ${n} of theirs.`, ok: true });
    }
  }
  const rank = { strong: 0, fair: 1, thin: 2, hopeless: 3 } as Record<string, number>;
  return out.sort((a, b) => (rank[a.odds ?? 'fair'] - rank[b.odds ?? 'fair']) || (a.target - b.target));
}
