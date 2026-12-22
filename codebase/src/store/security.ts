/**
 * J3: INTERNAL SECURITY, TERRORISM, INSURGENCY AND FOREIGN AGENTS.
 * Per nation: police / intelligence / counter-terror levels and three laws
 * (trade-offs with freedom), terrorist and insurgent groups with a cause,
 * funding (domestic and foreign) and cells; monthly attacks that are foiled or
 * land (casualties, unrest, treasury, strike feed, chronicle); foreign agents
 * (theft, bribery, sabotage, influence) caught or not. AI nations raise their
 * guard under threat. Hash-driven and persisted: a reload agrees.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { SECURITY as S } from '@/config/security';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { recordStrike } from '@/store/strikeStore';
import { useTimeline } from '@/store/timeline';
import { pushUnrest, nationalismOf } from '@/store/emblemStore';
import { counterIntel } from '@/store/shadow';
import { occupiedBy } from '@/sim/controlChannel';
import { familyOf } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { unit } from '@/sim/people';
import { spendTreasury } from '@/engine/engineSingleton';
import { getNationStat } from '@/features/menu/nationStats';
import { gameDate } from '@/lib/format';

const MONTH_H = 720;
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
export type Cause = 'separatist' | 'jihadist' | 'leftist' | 'far-right' | 'nationalist' | 'anti-occupation';
const CAUSES: Cause[] = ['separatist', 'jihadist', 'leftist', 'far-right', 'nationalist'];
export type Dial = 'police' | 'intel' | 'counterTerror';
export type Law = keyof typeof S.laws;
export interface Posture { police: number; intel: number; counterTerror: number; surveillance: number; detention: number; emergency: number }
export interface Group { id: string; nation: string; name: string; cause: Cause; strength: number; foreign: Record<string, number>; cells: Record<number, number>; formed: number; lastAttack: number; crushed?: number }
export interface Incident { id: string; at: number; nation: string; group: string; pid: number; kind: string; dead: number; foiled: boolean; text: string; effects: string[] }
export interface Agent { id: string; actor: string; target: string; kind: (typeof S.kinds)[number]; since: number; caught: boolean; text: string }

interface State {
  posture: Record<string, Partial<Posture>>;
  groups: Group[]; incidents: Incident[]; agents: Agent[];
  seq: number; lastMonth: number;
  tick: (h: number) => void; reset: () => void;
}
const DEFAULT: Posture = { police: 1, intel: 1, counterTerror: 1, surveillance: 0, detention: 0, emergency: 0 };

export function postureOf(nation: string): Posture {
  const p = useSecurity.getState().posture[nation];
  const closed = familyOf(governmentFor(nation)) === 'CLOSED';
  return { ...DEFAULT, ...(closed ? { police: 2, intel: 2, surveillance: 1 } : {}), ...p };
}
const effectiveness = (n: string) => { const p = postureOf(n); return Math.min(0.95, S.detect.police[p.police] + S.detect.intel[p.intel] + S.detect.counterTerror[p.counterTerror] + S.laws.surveillance.detect[p.surveillance] + S.laws.detention.detect[p.detention] + S.laws.emergency.detect[p.emergency]) * (0.6 + 0.4 * counterIntel(n)); };
const freedomLost = (n: string) => { const p = postureOf(n); return S.laws.surveillance.freedom[p.surveillance] + S.laws.detention.freedom[p.detention] + S.laws.emergency.freedom[p.emergency]; };
const lawUnrest = (n: string) => { const p = postureOf(n); return familyOf(governmentFor(n)) === 'ELECTORAL' ? S.laws.surveillance.unrest[p.surveillance] + S.laws.detention.unrest[p.detention] + S.laws.emergency.unrest[p.emergency] : 0; };
const gdpOf = (n: string) => { const s = getNationStat(n); return s ? s.population * s.gdpPerCapita : 0; };
export const securityCostPerYear = (n: string): number => annualCost(n);
const annualCost = (n: string) => { const p = postureOf(n); return gdpOf(n) * (S.cost.police[p.police] + S.cost.intel[p.intel] + S.cost.counterTerror[p.counterTerror]); };

function grievance(n: string, h: number): number {
  const d = useDiplomacyStore.getState();
  const G = S.grievance;
  const occ = Object.keys(d.wars).some((pk) => pk.split('|').includes(n)) && Object.keys(d.wars).some((pk) => { const [a, b] = pk.split('|'); return occupiedBy(a === n ? b : a, n).length > 0; });
  return Math.min(1, G.base + G.weary * Math.min(1, d.warStanding(n).weariness) + (occ ? G.occupied : 0) + G.nationalism * nationalismOf(n) + (familyOf(governmentFor(n)) === 'CLOSED' ? G.closed : 0) + 0 * h);
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const GROUP_NAMES = ['Front', 'Brigade', 'Movement', 'Army', 'League', 'Council'];
const note = (sev: 'INFO' | 'MEDIUM' | 'HIGH', headline: string, detail: string, h: number) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DOMESTIC', severity: sev, headline, detail });

export const useSecurity = create<State>()(
  persist(
    (set, get) => ({
      posture: {}, groups: [], incidents: [], agents: [], seq: 0, lastMonth: 0,
      reset: () => set({ posture: {}, groups: [], incidents: [], agents: [], seq: 0, lastMonth: 0 }),
      tick: (h) => {
        const now = Math.floor(h / MONTH_H);
        if (now <= get().lastMonth) return;
        set({ lastMonth: now });
        const me = playerActor();
        const d = useDiplomacyStore.getState();
        const nations = [...new Set([...ACTING_POWERS, ...(me ? [me] : [])])].sort();
        let groups = get().groups.map((g) => ({ ...g }));
        const incidents: Incident[] = [];
        let seq = get().seq;
        const posture = { ...get().posture };
        for (const n of nations) {
          const gr = grievance(n, h);
          const mine = groups.filter((g) => g.nation === n && !g.crushed);
          // formation
          if (mine.length < S.maxGroups && unit(n, now, 'form') < S.formBase * gr * 4) {
            const cause = gr > 0.5 && Object.keys(d.wars).some((pk) => pk.split('|').includes(n)) && unit(n, now, 'occ') < 0.5 ? 'anti-occupation' : CAUSES[Math.floor(unit(n, now, 'cause') * CAUSES.length)];
            const foreign: Record<string, number> = {};
            const hostile = nations.find((x) => x !== n && d.opinionOf(x, n) < -40 && unit(n, x, now, 'fund') < 0.3);
            if (hostile) foreign[hostile] = 0.3 + unit(n, hostile, 'share') * 0.5;
            const home = provincesOf(n);
            if (home.length) {
              seq++;
              const pid = home[Math.floor(unit(n, now, 'cell') * home.length)];
              groups.push({ id: `G${seq}`, nation: n, name: `${cap(cause)} ${GROUP_NAMES[Math.floor(unit(n, now, 'nm') * GROUP_NAMES.length)]}`, cause: cause as Cause, strength: 8, foreign, cells: { [pid]: 1 }, formed: h, lastAttack: 0 });
              if (n === me) note('MEDIUM', `A new ${cause} group is reported in ${nm(n)}`, hostile ? `Our services think ${nm(hostile)} is paying for it.` : 'Small, local and unfunded so far.', h);
            }
          }
          const eff = effectiveness(n);
          for (const g of groups.filter((x) => x.nation === n && !x.crushed)) {
            const fund = Object.values(g.foreign).reduce((a, b) => a + b, 0);
            g.strength = Math.max(0, Math.min(100, g.strength + gr * S.grow + fund * S.fund - eff * S.suppress));
            if (unit(g.id, now, 'cellgrow') < 0.3) { const home = provincesOf(n); if (home.length) { const pid = home[Math.floor(unit(g.id, now, 'cp') * home.length)]; g.cells[pid] = (g.cells[pid] ?? 0) + 1; } }
            if (g.strength < 2) { g.crushed = h; continue; }
            if (unit(g.id, now, 'atk') < (g.strength / 100) * S.attackRate) {
              const cells = Object.keys(g.cells).map(Number);
              const pid = cells[Math.floor(unit(g.id, now, 'tgt') * cells.length)];
              seq++;
              const foiled = unit(g.id, now, 'foil') < eff;
              const dead = foiled ? 0 : Math.max(1, Math.round(g.strength * (S.casualties.low + unit(g.id, now, 'cas') * S.casualties.span)));
              const kind = unit(g.id, now, 'kind') < 0.15 ? 'assassination attempt' : unit(g.id, now, 'kind') < 0.5 ? 'bombing' : 'armed raid';
              const effects: string[] = [];
              if (foiled) { g.strength = Math.max(0, g.strength - 10); g.cells[pid] = Math.max(0, (g.cells[pid] ?? 0) - 1); effects.push('Cell broken up, arrests made'); }
              else {
                pushUnrest(n, dead * S.unrestPerTen / 10); effects.push(`Unrest up, ${dead} dead`);
                const hit = gdpOf(n) / 12 * S.gdpHit * dead; if (n === me) spendTreasury(hit, 'attacks'); effects.push('Investors and visitors shy away; living standards dip');
                g.lastAttack = h;
              }
              const text = foiled ? `${nm(n)}'s services foil a ${kind} by the ${g.name}.` : `The ${g.name} carries out a ${kind} in ${useWorldStore.getState().provinces.get(pid)?.name ?? 'a district'}, ${nm(n)}: ${dead} dead.`;
              incidents.push({ id: `I${seq}`, at: h, nation: n, group: g.id, pid, kind, dead, foiled, text, effects });
              recordStrike({ kind: 'terror', side: g.id, against: n, targetPid: pid, unitType: 'CELL', at: h, outcome: foiled ? 'repelled' : 'hit', note: text });
              if (!foiled) useTimeline.getState().record({ at: h, name: `${cap(kind)} at ${useWorldStore.getState().provinces.get(pid)?.name ?? nm(n)}`, category: 'politics', nations: [n, ...Object.keys(g.foreign)], pid, importance: dead >= 25 ? 2 : 1, summary: text, detail: `${text} Foreign backing: ${Object.keys(g.foreign).map(nm).join(', ') || 'none known'}.`, links: [] });
              if (n === me) note(foiled ? 'INFO' : 'HIGH', foiled ? `Plot foiled: ${g.name}` : `Attack in ${nm(n)}: ${dead} dead`, text, h);
            }
          }
          // laws bite a free society; AI guard rises under threat and eases when it is quiet
          const lu = lawUnrest(n); if (lu > 0) pushUnrest(n, lu);
          // the cost of the services is in the ledger (securityCostPerYear), not a hidden monthly charge
          else {
            const threat = groups.filter((x) => x.nation === n && !x.crushed).reduce((t, x) => t + x.strength, 0);
            const cur = postureOf(n);
            if (threat > 40 && cur.counterTerror < 3) posture[n] = { ...posture[n], counterTerror: cur.counterTerror + 1 };
            else if (threat < 5 && cur.counterTerror > 1 && unit(n, now, 'ease') < 0.2) posture[n] = { ...posture[n], counterTerror: cur.counterTerror - 1 };
          }
        }
        // foreign agents
        const agents = [...get().agents];
        for (let i = 0; i < S.agentTries; i++) {
          const a = nations[Math.floor(unit('ag', now, i, 'a') * nations.length)], t = nations[Math.floor(unit('ag', now, i, 't') * nations.length)];
          if (a === t) continue;
          const hostility = Math.max(0, -d.opinionOf(a, t)) / 100;
          if (unit('ag', now, i, 'go') > S.agentBase * (0.2 + hostility)) continue;
          const kind = S.kinds[Math.floor(unit('ag', now, i, 'k') * S.kinds.length)];
          const caught = unit('ag', now, i, 'c') < counterIntel(t) * 0.8 + effectiveness(t) * 0.3;
          seq++;
          const verb = { theft: 'steal technology and plans', bribery: 'bribe officials', sabotage: 'sabotage facilities', influence: 'sway opinion' }[kind];
          const text = caught ? `${nm(t)}'s counter-intelligence arrests ${nm(a)} agents trying to ${verb}.` : `Agents of ${nm(a)} ${verb} in ${nm(t)} unseen.`;
          if (caught) d.applyDelta(t, a, -8);
          else if (kind === 'sabotage' && t === me) spendTreasury(gdpOf(t) * 0.00005, 'attacks');
          else if (kind === 'influence') d.applyDelta(t, a, 2);
          else if (kind === 'bribery') pushUnrest(t, 0.4);
          agents.push({ id: `A${seq}`, actor: a, target: t, kind, since: h, caught, text });
          if (t === me && (caught || kind !== 'theft')) note(caught ? 'MEDIUM' : 'INFO', caught ? `Foreign agents caught: ${nm(a)}` : `Something is wrong: ${kind}`, caught ? text : 'We did not see who.', h);
        }
        set({ groups, incidents: [...get().incidents, ...incidents].slice(-S.keep), agents: agents.slice(-S.keep), seq, posture });
      },
    }),
    { name: 'aetherion-security', version: 1, storage: deferredStorage(), partialize: (s) => ({ posture: s.posture, groups: s.groups, incidents: s.incidents, agents: s.agents, seq: s.seq, lastMonth: s.lastMonth }) as never },
  ),
);

/* -- actions --------------------------------------------------------------- */
export function setDial(dial: Dial, level: number): { ok: boolean; reason?: string } {
  const me = playerActor(); if (!me) return { ok: false, reason: 'No nation is ours' };
  if (level < 0 || level > 3) return { ok: false, reason: 'Levels run 0 to 3' };
  useSecurity.setState((s) => ({ posture: { ...s.posture, [me]: { ...s.posture[me], [dial]: level } } }));
  return { ok: true };
}
export function setLaw(law: Law, level: number): { ok: boolean; reason?: string } {
  const me = playerActor(); if (!me) return { ok: false, reason: 'No nation is ours' };
  if (level < 0 || level > 2) return { ok: false, reason: 'Levels run 0 to 2' };
  useSecurity.setState((s) => ({ posture: { ...s.posture, [me]: { ...s.posture[me], [law]: level } } }));
  return { ok: true };
}
/** A one-off crackdown on a group at home: costs money and goodwill, takes strength away. */
export function crackdown(groupId: string): { ok: boolean; reason?: string } {
  const me = playerActor(); const g = useSecurity.getState().groups.find((x) => x.id === groupId);
  if (!me || !g || g.nation !== me || g.crushed) return { ok: false, reason: 'Not an active group of ours' };
  const cost = gdpOf(me) * S.crackdown.cost;
  if (useSimStore.getState().treasury < cost) return { ok: false, reason: 'Treasury is short' };
  spendTreasury(cost, 'home');
  useSecurity.setState((s) => ({ groups: s.groups.map((x) => (x.id === groupId ? { ...x, strength: Math.max(0, x.strength - S.crackdown.strength), crushed: x.strength - S.crackdown.strength < 2 ? useSimStore.getState().gameHours : undefined } : x)) }));
  pushUnrest(me, S.crackdown.unrest);
  return { ok: true };
}

/* -- views ----------------------------------------------------------------- */
export interface SecurityView {
  nation: string; levels: Record<Dial, { level: number; label: string }>; laws: Record<Law, { level: number; label: string; says: string }>;
  costPerYear: number; freedom: number; detection: number; threat: number; says: string[];
}
export function securityView(nation: string): SecurityView {
  const p = postureOf(nation);
  const threat = Math.min(100, useSecurity.getState().groups.filter((g) => g.nation === nation && !g.crushed).reduce((t, g) => t + g.strength, 0));
  const freedom = Math.max(0, 100 - (familyOf(governmentFor(nation)) === 'CLOSED' ? 55 : 0) - freedomLost(nation));
  const eff = effectiveness(nation);
  const says = [`${Math.round(eff * 100)}% of plots are found before they strike.`, `Freedom stands at ${Math.round(freedom)} out of 100.`];
  if (threat > 40) says.push('The terror threat is high: expect attacks.');
  const lu = lawUnrest(nation); if (lu > 0) says.push('Tough laws are stirring resentment in a free society.');
  return {
    nation, levels: { police: { level: p.police, label: S.levels[p.police] }, intel: { level: p.intel, label: S.levels[p.intel] }, counterTerror: { level: p.counterTerror, label: S.levels[p.counterTerror] } },
    laws: Object.fromEntries((Object.keys(S.laws) as Law[]).map((l) => [l, { level: p[l], label: S.laws[l].label, says: S.laws[l].says[p[l]] }])) as SecurityView['laws'],
    costPerYear: annualCost(nation), freedom, detection: eff, threat, says,
  };
}
export const terrorView = (nation: string) => {
  const s = useSecurity.getState();
  return { groups: s.groups.filter((g) => g.nation === nation).map((g) => ({ ...g, nationName: nm(g.nation), backers: Object.keys(g.foreign).map(nm), cellProvinces: Object.keys(g.cells).map(Number) })), incidents: s.incidents.filter((i) => i.nation === nation).reverse(),
    threat: securityView(nation).threat };
};
export const espionageView = (nation: string) => { const s = useSecurity.getState(); return { against: s.agents.filter((a) => a.target === nation && (a.caught || nation !== playerActor())).reverse(), by: s.agents.filter((a) => a.actor === nation && a.caught).reverse() }; };
