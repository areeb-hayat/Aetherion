/**
 * REFUGEES AND CIVILIAN SUFFERING (queue G3, left open in P-022). Each month a
 * nation at war has people displaced by occupation, strikes and weariness.
 * They flee to land neighbours it is not fighting (warmer ones take more) or
 * stay displaced at home. Camps strain host and home (unrest), and empty back
 * home once the war is over. Deterministic: arithmetic only, no randomness.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { REFUGEES as R } from '@/config/refugees';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { pushUnrest } from '@/store/emblemStore';
import { borderNations } from '@/store/borders';
import { borderClosed } from '@/store/tradeState';
import { occupiedBy } from '@/sim/controlChannel';
import { homeless } from '@/sim/homeless';
import { whole, type Bits } from '@/sim/bits';
import { neighbours } from '@/sim/graph';
import { knockedOutNow } from '@/sim/damageChannel';
import { gameDate } from '@/lib/format';
import { getNationStat } from '@/features/menu/nationStats';

const MONTH_H = 720;
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

interface State {
  /** "from>to" → people. `to === from` means displaced inside their own country. */
  camps: Record<string, number>;
  lastMonth: number;
  /** "host>home": the host has offered asylum to those who flee home. */
  shelter: Record<string, true>;
  tick: (gameHours: number) => void;
  /** The same in bites. */ month: (gameHours: number) => Bits;
  /** People who leave a besieged city by a corridor: displaced inside their own country. */
  flee: (nation: string, people: number) => void;
  reset: () => void;
}

const popOf = (id: string) => getNationStat(id)?.population ?? 0;

export const useRefugeeStore = create<State>()(
  persist(
    (set, get) => ({
      camps: {}, lastMonth: 0, shelter: {},
      reset: () => set({ camps: {}, lastMonth: 0, shelter: {} }),
      flee: (nation, people) => set((s) => ({ camps: { ...s.camps, [`${nation}>${nation}`]: (s.camps[`${nation}>${nation}`] ?? 0) + people } })),
      tick: (gameHours) => whole(get().month(gameHours)),
      month: function* (gameHours) {
        const now = Math.floor(gameHours / MONTH_H);
        if (now <= get().lastMonth) return;
        set({ lastMonth: now });
        const d = useDiplomacyStore.getState();
        const w = useWorldStore.getState();
        const camps = { ...get().camps };
        const atWar = new Map<string, Set<string>>(), coming: [string, string, number, number][] = [], staying: [number, number, number][] = [];
        for (const war of Object.values(d.wars)) {
          for (const x of [war.attacker, ...war.attackerAllies]) for (const y of [war.defender, ...war.defenderAllies]) {
            (atWar.get(x) ?? atWar.set(x, new Set()).get(x)!).add(y);
            (atWar.get(y) ?? atWar.set(y, new Set()).get(y)!).add(x);
          }
        }
        // 1. new displacement
        const struck = new Map<string, number>();
        for (const pid of knockedOutNow()) { const p = w.provinces.get(pid); if (p?.nationId) struck.set(p.nationId, (struck.get(p.nationId) ?? 0) + p.data.population); }
        for (const [id, foes] of atWar) {
          let out = 0; const worst: [number, number][] = [];
          for (const f of foes) for (const pid of occupiedBy(f, id)) { const n = (w.provinces.get(pid)?.data.population ?? 0) * R.occupiedPerMonth; out += n; worst.push([pid, n]); }
          out += (struck.get(id) ?? 0) * R.struckPerMonth;
          const weary = d.warStanding(id).weariness;
          out += popOf(id) * Math.min(1, weary) * R.wearyPerMonth;
          out = Math.min(out, popOf(id) * R.stockCap - sumFrom(camps, id));
          if (out <= 0) continue;
          const open = Object.keys(get().shelter).filter((k) => k.endsWith('>' + id)).map((k) => k.split('>')[0]);
          const hosts = [...new Set([...borderNations(id), ...open])].filter((h) => !foes.has(h) && !atWar.get(id)?.has(h) && !borderClosed(h, id));
          const wts = hosts.map((h) => Math.max(0.2, 1 + d.opinionOf(h, id) / 100) * (open.includes(h) ? R.asylum.pull : 1));
          const total = wts.reduce((a, b) => a + b, 0);
          // half flee abroad if anyone will take them; the rest stay displaced at home
          const abroad = hosts.length ? out * 0.5 : 0;
          const src = worst.sort((a, b) => b[1] - a[1])[0]?.[0] ?? [...knockedOutNow()].find((p) => w.provinces.get(p)?.nationId === id) ?? null;
          hosts.forEach((h, i) => { const n = abroad * wts[i] / total, near = src ?? provincesOf(id).find((p) => neighbours(p).some((q) => w.provinces.get(q)?.nationId === h)); if (near === undefined || !coming.push([id, h, n, near])) camps[`${id}>${h}`] = (camps[`${id}>${h}`] ?? 0) + n; });
          camps[`${id}>${id}`] = (camps[`${id}>${id}`] ?? 0) + (out - abroad);
          if (src !== null) { const to = [src, ...neighbours(src)].find((q) => w.provinces.get(q)?.nationId === id && !w.provinces.get(q)!.isSea && !worst.some(([o]) => o === q)); if (to !== undefined) staying.push([src, to, out - abroad]); }
        }
        // 2. return home / drift
        for (const k of Object.keys(camps)) {
          const from = k.split('>')[0];
          const to = k.split('>')[1], followed = to === from ? 0 : Math.min(camps[k], homeless.kept(from, to)); // (store/camps sends its own home)
          camps[k] = followed + (camps[k] - followed) * (1 - (atWar.has(from) ? R.drift : R.returnPeace));
          if (camps[k] < 1000) delete camps[k];
        }
        // 3. strain
        for (const nation of new Set(Object.keys(camps).flatMap((k) => k.split('>')))) {
          const host = hostedIn(camps, nation), home = displacedFrom(camps, nation), pop = popOf(nation);
          if (!pop) continue;
          const strain = Math.min(R.hostStrainCap, (host / pop) * 100 * R.hostStrainPerPct) + Math.min(R.homeStrainCap, (home / pop) * 100 * R.homeStrainPerPct);
          if (strain >= 1) pushUnrest(nation, strain / 12);
        }
        set({ camps });
        // (a few at a time, their peoples written down together: in a world war dozens of groups come at once)
        for (let i = 0; i < coming.length; i += 4) {
          yield;
          homeless.together(() => { for (const [home, host, n, near] of coming.slice(i, i + 4)) if (!homeless.come(home, host, n, near)) set((s) => ({ camps: { ...s.camps, [`${home}>${host}`]: (s.camps[`${home}>${host}`] ?? 0) + n } })); });
        }
        yield;
        for (const [src, to, n] of staying) homeless.lost({ pid: to, n, cause: 'war', from: src, walk: src !== to });
        const big = Object.entries(camps).filter(([k, n]) => { const [f, t] = k.split('>'); return f !== t && n > 500_000; }).sort((a, b) => b[1] - a[1])[0];
        if (big && get().lastMonth % 3 === 0) { const [f, t] = big[0].split('>'); useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(gameHours), category: 'GLOBAL', severity: 'MEDIUM', headline: `${Math.round(big[1] / 1000)}k refugees from ${nm(f)} shelter in ${nm(t)}`, detail: 'The camps strain the host and ease only when the war ends.' }); }
      },
    }),
    { name: 'aetherion-refugees', version: 1, storage: deferredStorage(), partialize: (s) => ({ camps: s.camps, lastMonth: s.lastMonth, shelter: s.shelter }) as never },
  ),
);

function sumFrom(c: Record<string, number>, id: string) { let t = 0; for (const [k, n] of Object.entries(c)) if (k.startsWith(id + '>')) t += n; return t; }
export const displacedFrom = (c: Record<string, number>, id: string) => sumFrom(c, id);
export function hostedIn(c: Record<string, number>, id: string) { let t = 0; for (const [k, n] of Object.entries(c)) { const [f, to] = k.split('>'); if (to === id && f !== id) t += n; } return t; }

export const shelters = (host: string, home: string): boolean => !!useRefugeeStore.getState().shelter[`${host}>${home}`];
export const guestsFrom = (host: string, home: string): number => useRefugeeStore.getState().camps[`${home}>${host}`] ?? 0;
/** Asylum: some come at once, and more choose us while it stands. */
export const giveAsylum = (host: string, home: string): void => useRefugeeStore.setState((s) => {
  const inside = s.camps[`${home}>${home}`] ?? 0, come = inside * R.asylum.share, camps = { ...s.camps };
  if (come > 0) { camps[`${home}>${home}`] = inside - come; camps[`${home}>${host}`] = (camps[`${home}>${host}`] ?? 0) + come; }
  return { shelter: { ...s.shelter, [`${host}>${home}`]: true }, camps };
});
/** Everybody of theirs is sent home, and the offer ends. */
export const handBack = (host: string, home: string): void => useRefugeeStore.setState((s) => {
  const shelter = { ...s.shelter }, camps = { ...s.camps }, back = camps[`${home}>${host}`] ?? 0;
  delete shelter[`${host}>${home}`]; delete camps[`${home}>${host}`];
  if (back > 0) camps[`${home}>${home}`] = (camps[`${home}>${home}`] ?? 0) + back;
  return { shelter, camps };
});

export interface RefugeeView {
  nation: string; displacedInside: number; fledAbroad: number; hosted: number;
  hostedFrom: { from: string; name: string; people: number }[]; fledTo: { to: string; name: string; people: number }[];
  /** 0..100 civilian suffering: displaced plus weariness plus struck infrastructure. */
  suffering: number; says: string;
}
export function refugeesOf(nation: string): RefugeeView {
  const c = useRefugeeStore.getState().camps;
  const pop = popOf(nation) || 1;
  const inside = c[`${nation}>${nation}`] ?? 0;
  const fledTo = Object.entries(c).filter(([k]) => k.startsWith(nation + '>') && !k.endsWith('>' + nation)).map(([k, n]) => ({ to: k.split('>')[1], name: nm(k.split('>')[1]), people: n })).sort((a, b) => b.people - a.people);
  const hostedFrom = Object.entries(c).filter(([k]) => k.endsWith('>' + nation) && !k.startsWith(nation + '>')).map(([k, n]) => ({ from: k.split('>')[0], name: nm(k.split('>')[0]), people: n })).sort((a, b) => b.people - a.people);
  const fled = fledTo.reduce((t, x) => t + x.people, 0), hosted = hostedFrom.reduce((t, x) => t + x.people, 0);
  const weary = useDiplomacyStore.getState().warStanding(nation).weariness;
  const suffering = Math.min(100, Math.round(((inside + fled) / pop) * 400 + weary * 40 + (provincesOf(nation).filter((p) => [...knockedOutNow()].includes(p)).length ? 10 : 0)));
  const says = suffering < 5 && !hosted ? 'Civilians are largely untouched.'
    : `${Math.round((inside + fled) / 1000)}k of our people are displaced${fled ? `, ${Math.round(fled / 1000)}k abroad` : ''}${hosted ? `; we shelter ${Math.round(hosted / 1000)}k from ${hostedFrom[0].name}${hostedFrom.length > 1 ? ' and others' : ''}` : ''}.`;
  return { nation, displacedInside: inside, fledAbroad: fled, hosted, hostedFrom, fledTo, suffering, says };
}
