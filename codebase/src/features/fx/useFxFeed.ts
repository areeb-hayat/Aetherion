/** Turns what the sim says happened, and what is happening, into effects. */
import { battleList } from '@/store/landWar';
import { watchHurt } from '@/store/hurt';
import { useEffect } from 'react';
import { useUnitStore } from '@/store/unitStore';
import { usePeopleStore } from '@/store/peopleStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useSimStore } from '@/store/simStore';
import { useStrikeStore, type StrikeEvent } from '@/store/strikeStore';
import { capitalProvinceOf } from '@/sim/territory';
import { useFxStore, type Fx, type FxType } from './fxStore';

export function fxTypeOf(e: Pick<StrikeEvent, 'kind' | 'unitType'>): FxType {
  if (e.kind === 'nuke') return 'nuclear';
  if (e.unitType.startsWith('DRONE')) return 'drone';
  if (e.kind === 'ground') return e.unitType === 'ARTILLERY' ? 'artillery' : 'ground';
  return e.kind;
}

/** Start an effect now; faster game speed plays it quicker. */
export function playFx(type: FxType, pid: number, side: string, against: string, outcome: Fx['outcome'] = 'hit', key = `${type}-${pid}-${performance.now()}`, from?: number, zones?: readonly number[], by: Pick<Fx, 'unit' | 'model'> = {}) {
  const speed = useSimStore.getState().speed;
  const length = speed >= 3 ? 2500 : speed === 2 ? 3500 : 5000;
  useFxStore.getState().play({ ...by, key, type, pid, zones, from, side, against, outcome, seed: (pid % 97) + 1 + (performance.now() % 13), start: performance.now(), length });
}

/** Fighting and risings that are still going on: looped until they stop. */
function standing(): Omit<Fx, 'start' | 'length' | 'seed'>[] {
  const out = new Map<string, Omit<Fx, 'start' | 'length' | 'seed'>>();
  // every zone that is fought over, by whom and from where
  for (const b of battleList()) {
    const units = useUnitStore.getState().units, a = units.find((u) => b.attackers.has(u.id) && u.strength > 0), d = units.find((u) => b.defenders.has(u.id) && u.strength > 0); if (!a || !d) continue;
    const key = `war-${b.zone}`; out.set(key, { key, type: 'ground', pid: b.pid, zones: b.zone >= 0 ? [b.zone] : undefined, from: a.location, side: a.nation, against: d.nation, outcome: 'hit', loop: true });
  }
  for (const pid of Object.keys(usePoliticsStore.getState().breakaways).map(Number)) {
    out.set(`unrest-${pid}`, { key: `unrest-${pid}`, type: 'unrest', pid, side: '', against: '', outcome: 'hit', loop: true });
  }
  return [...out.values()].slice(0, 8);
}

export function useFxFeed() {
  useEffect(() => {
    let lastStrike = useStrikeStore.getState().seq;
    let lastPerson = Math.max(0, ...usePeopleStore.getState().events.map((e) => e.id));
    const offStrikes = useStrikeStore.subscribe((s) => {
      if (s.seq < lastStrike) { lastStrike = s.seq; useFxStore.getState().clear(); return; }
      const fresh = s.events.filter((e) => e.id > lastStrike);
      lastStrike = s.seq;
      // a busy day can resolve hundreds; draw the newest
      for (const e of fresh.slice(-10)) playFx(fxTypeOf(e), e.targetPid, e.side, e.against, e.outcome, `s-${e.id}`, e.fromPid, e.zones ?? (e.targetZone === undefined ? undefined : [e.targetZone]), { unit: e.kind === 'nuke' || e.kind === 'terror' ? undefined : e.unitType, model: e.model });
    });
    const offHurt = watchHurt();
    const offPeople = usePeopleStore.subscribe((s) => {
      const fresh = s.events.filter((e) => e.id > lastPerson);
      lastPerson = Math.max(lastPerson, ...fresh.map((e) => e.id));
      for (const e of fresh.slice(-5)) {
        const type = e.kind === 'coup' || e.kind === 'coupFailed' ? 'coup' : e.kind === 'assassinated' ? 'terror' : null;
        const pid = type && capitalProvinceOf(e.nation);
        if (type && pid != null) playFx(type, pid, e.nation, e.nation, e.kind === 'coupFailed' ? 'repelled' : 'hit', `p-${e.id}`);
      }
    });
    const tick = setInterval(() => {
      const want = standing();
      const st = useFxStore.getState();
      const have = new Set(st.live.filter((f) => f.loop).map((f) => f.key));
      for (const fx of want) if (!have.has(fx.key)) st.play({ ...fx, seed: (fx.pid % 89) + 1, start: performance.now(), length: 0 });
      for (const key of have) if (!want.some((f) => f.key === key) && !key.startsWith('dev')) st.end(key);
    }, 1000);
    return () => { offHurt(); offStrikes(); offPeople(); clearInterval(tick); };
  }, []);
}
