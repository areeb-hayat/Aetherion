/**
 * What sets a short story off (docs/SPEC_DOMINATION.md 14): something that is really there today, in a real place, with real others in it. Null: it could not
 * happen here now. Weights: 0.3 might happen anywhere like this, 1 it is the talk of the country, 1.5 and more it has just happened.
 */
import type { ShortId } from '@/config/stories';
import { bindsToFight } from '@/config/diplomacy';
import { compact } from '@/lib/format';
import { controllerOf } from '@/store/unitStore';
import { governmentFor, perCapitaFor } from '@/sim/economy';
import { provinceCoastal } from '@/sim/geography';
import { neighbours } from '@/sim/graph';
import { nationLedger } from '@/sim/nationLedger';
import { faithName, peopleName } from '@/sim/peoples';
import { holdsElections } from '@/sim/regime';
import { snowIn } from '@/sim/seasons';
import { isSovereign } from '@/sim/sovereignty';
import { capitalProvinceOf } from '@/sim/territory';
import { netOf } from '@/store/agentState';
import { useBuildingStore } from '@/store/buildings';
import { useCamps, livesIn } from '@/store/campState';
import { useDams } from '@/store/damState';
import { dealsNow } from '@/store/dealState';
import { depositsOf } from '@/store/deposits';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useFlashpoints } from '@/store/flashState';
import { useOutrage } from '@/store/outrage';
import { useOverseasStore } from '@/store/overseas';
import { kinBeside, mixOf, wantsOf } from '@/store/peoples';
import { usePolicyStore } from '@/store/policyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { usePrestige } from '@/store/prestige';
import { topPlaces } from '@/store/producers';
import { movesRate } from '@/store/provinceLife';
import { useSecurity } from '@/store/security';
import { siteFor } from '@/store/projects';
import { borderingNations } from '@/store/unitStore';
import { warheadsOf } from '@/store/warheads';
import { useWarLosses, type Tally } from '@/store/warLosses';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { zoneProvince } from '@/config/zones';

const TURN = 168, YEAR = 52 * TURN, D = () => useDiplomacyStore.getState(), prov = (pid: number) => useWorldStore.getState().provinces.get(pid);
export interface Cause { weight: number; pid: number; other?: string; third?: string; /** Fills {lost} and {people}. */ word?: string }
/** What an earlier answer left behind (`mark` in config/stories): who and where, for what comes back a year or more later. */
export interface Mark { at: number; pid: number; other?: string }
const best = <T,>(list: readonly T[], by: (x: T) => number): T | undefined => { let top: T | undefined, most = -Infinity; for (const x of list) { const v = by(x); if (v > most) { most = v; top = x; } } return top; };
/** A province of ours beside theirs. */
export function edgeTo(n: string, other: string): number | undefined {
  const theirs = new Set(provincesOf(other)); return provincesOf(n).find((p) => [...neighbours(p)].some((q) => theirs.has(q)));
}

/** All that is asked of the state of the world, once for each look at it. */
export function causesOf(n: string, h: number, marks: Readonly<Record<string, Mark>>): (id: ShortId) => Cause | null {
  const d = D(), city = siteFor(n, 'city')?.id ?? capitalProvinceOf(n) ?? provincesOf(n)[0], own = provincesOf(n), sites = useBuildingStore.getState().sites, head = perCapitaFor(n), dev = nationLedger(n)?.development ?? 0.5;
  const wars = Object.values(d.wars).filter((w) => w.attacker === n || w.defender === n || w.attackerAllies?.includes(n) || w.defenderAllies?.includes(n)), war = wars.filter((w) => w.attacker === n || w.defender === n).sort((a, b) => a.since - b.since)[0], foe = war && (war.attacker === n ? war.defender : war.attacker), long = war ? (h - war.since) / TURN : 0;
  const loss = war && Object.values(useWarLosses.getState().wars).find((w) => w.end === undefined && w.attacker === war.attacker && w.defender === war.defender), ours: Tally | undefined = loss && (loss.attacker === n ? loss.a : loss.d), theirs = loss && (loss.attacker === n ? loss.d : loss.a);
  const near = [...borderingNations(n)].filter((x) => x !== n && isSovereign(x) && !wars.some((w) => [w.attacker, w.defender].includes(x))), like = (x: string) => d.opinionOf(x, n), cold = near.filter((x) => like(x) < 15).sort((a, b) => like(a) - like(b))[0];
  const built = (f: (code: string) => boolean): number | undefined => best(own.filter((p) => (sites[p] ?? []).some((s) => s.nation === n && s.doneAt <= h && f(s.code))), (p) => prov(p)?.data.population ?? 0);
  const at = (weight: number, pid: number | undefined = city, x: Partial<Cause> = {}): Cause | null => (pid === undefined ? null : { weight, pid, ...x });
  let wants: { pid: number; c: string; wish: number } | null | undefined; // (the angriest people that is not the country's own)
  const minority = () => { if (wants === undefined) { wants = null; for (const pid of own) for (const w of wantsOf(pid)) if (!w.own && w.share > 0.2 && w.wish > (wants?.wish ?? 12)) wants = { pid, c: w.c, wish: w.wish }; } return wants; };
  const mark = (k: string): Mark | undefined => (marks[k] && h - marks[k].at > YEAR ? marks[k] : undefined), back = (k: string): Cause | null => { const m = mark(k); return m ? { weight: 2.5, pid: m.pid, other: m.other } : null; };
  const democracy = holdsElections(governmentFor(n)), taken = own.filter((p) => { const c = controllerOf(p); return !!c && c !== n; });
  return (id) => {
    switch (id) {
      /* --- wars --- */
      case 'bombed': return ours && ours.civilians > 500 ? at(1.3, taken.length ? own.find((p) => taken.some((t) => [...neighbours(t)].includes(p)) && !taken.includes(p)) ?? city : city, { other: foe }) : null;
      case 'occupied': { const p = best(taken, (x) => prov(x)?.data.population ?? 0); return p === undefined ? null : at(1.6, p, { other: controllerOf(p) ?? undefined }); }
      case 'prisoners': return theirs && theirs.prisoners > 800 ? at(1.2, city, { other: foe }) : null;
      case 'deserters': return war && long > 20 ? at(0.6 + (war.attacker === n ? war.attackerExhaustion : war.defenderExhaustion), foe ? edgeTo(n, foe) ?? city : city) : null;
      case 'cardboard': return war && long > 8 && dev < 0.85 ? at(0.7) : null;
      case 'widows': return ours && ours.killed > 2500 ? at(0.6 + Math.min(1, ours.killed / 30_000), city, { other: foe, word: compact(ours.killed) }) : null;
      case 'volunteers': { const w = Object.values(d.wars).find((x) => !wars.includes(x) && [x.attacker, x.defender].some((y) => isSovereign(y) && (like(y) > 30 || near.includes(y)))); const who = w && best([w.attacker, w.defender], like); return who ? at(0.9, edgeTo(n, who) ?? city, { other: who }) : null; }
      case 'judge': { const f = best(useFlashpoints.getState().list.filter((x) => x.by !== n && x.them !== n && !d.wars[[x.by, x.them].sort().join('|')] && like(x.by) > -20 && like(x.them) > -20), (x) => like(x.by) + like(x.them) + (near.includes(x.by) || near.includes(x.them) ? 60 : 0)); return f ? at(2.4, city, { other: f.by, third: f.them }) : null; }
      case 'trawlers': { const x = near.filter((y) => like(y) < 30 && provincesOf(y).some((p) => provinceCoastal(prov(p)!))).sort((a, b) => like(a) - like(b))[0], p = own.find((q) => provinceCoastal(prov(q)!) && (prov(q)?.data.population ?? 0) > 0); return x && p !== undefined ? at(0.7, p, { other: x }) : null; }
      case 'rifles': { const o = dealsNow().arms.find((x) => x.seller === n); return o ? at(0.9, city, { other: o.buyer }) : null; }
      case 'defector': { const x = [...near, ...(foe ? [foe] : [])].find((y) => (netOf(n, y)?.at ?? 0) >= 1); return x ? at(0.8, city, { other: x }) : null; }
      case 'smugglers': { const x = near.find((y) => d.sanctions[`${y}>${n}`]?.length || d.sanctions[`${n}>${y}`]?.length); return x ? at(1, edgeTo(n, x), { other: x }) : null; }
      case 'exporters': { const k = Object.keys(d.sanctions).find((x) => x.startsWith(`${n}>`) && d.sanctions[x].length); return k ? at(1, built((c) => c.startsWith('IND')) ?? city, { other: k.split('>')[1] }) : null; }
      case 'patron': { const x = ['CHN', 'USA', 'RUS', 'SAU', 'GBR', 'FRA', 'JPN'].filter((y) => y !== n && isSovereign(y) && like(y) > 5 && !wars.some((w) => [w.attacker, w.defender].includes(y))).sort((a, b) => like(b) - like(a))[0]; return x && head < 15_000 ? at(0.8, city, { other: x }) : null; }
      case 'envoy': { const g = best(useSecurity.getState().groups.filter((x) => x.nation === n && !x.crushed && x.strength > 15), (x) => x.strength), p = g && best(Object.keys(g.cells).map(Number).filter((q) => own.includes(q)), (q) => g.cells[q]); return p === undefined ? null : at(0.7 + g!.strength / 80, p); }
      case 'sailors': { const b = useOverseasStore.getState().bases.find((x) => x.owner === n && isSovereign(x.host)); return b ? at(0.6, b.province, { other: b.host }) : null; }
      case 'allycalls': { const w = Object.values(d.wars).find((x) => !wars.includes(x) && [x.attacker, x.defender].some((y) => bindsToFight(d.treaties[[y, n].sort().join('|')] ?? []))); const who = w && [w.attacker, w.defender].find((y) => bindsToFight(d.treaties[[y, n].sort().join('|')] ?? [])); return who ? at(1.5, city, { other: who }) : null; }
      case 'survivors': { const x = useOutrage.getState().list.find((y) => y.by === n && h - y.at < 2 * YEAR); return x ? at(1.8, x.pid, { other: x.on ?? undefined }) : null; }
      case 'bombclub': return warheadsOf(n) > 0 ? at(0.6) : null;
      /* --- at home --- */
      case 'tongue': { const m = minority(); return m ? at(0.7 + m.wish / 80, m.pid, { word: peopleName(m.c) }) : null; }
      case 'shrine': { const p = best(own.filter((q) => { const f = new Map<string, number>(); for (const x of mixOf(q)) f.set(x.f, (f.get(x.f) ?? 0) + x.share); return [...f.values()].filter((s) => s > 0.2).length > 1; }), (q) => prov(q)?.data.population ?? 0); if (p === undefined) return null; const f = new Map<string, number>(); for (const x of mixOf(p)) f.set(x.f, (f.get(x.f) ?? 0) + x.share); return at(0.8, p, { word: faithName([...f].sort((a, b) => b[1] - a[1])[1][0]) }); }
      case 'preacher': { const m = minority(), x = m && kinBeside(m.pid, m.c); return m && x && x !== n && like(x) < 25 ? at(1 + m.wish / 80, m.pid, { other: x, word: peopleName(m.c) }) : null; }
      case 'firedamp': { const p = best(own.filter((q) => prov(q)?.data.population && depositsOf(q).some((x) => ['coal', 'iron', 'copper', 'gold', 'nickel', 'zinc', 'uranium', 'tin'].includes(x.res))), (q) => prov(q)!.data.population), x = near.filter((y) => perCapitaFor(y) > head)[0] ?? near[0] ?? (n === 'USA' ? 'CAN' : 'USA'); return p === undefined ? null : at(0.55, p, { other: x }); }
      case 'giant': { const p = built((c) => c.startsWith('IND')); return p === undefined ? null : at(dev > 0.5 ? 0.8 : 0.5, p); }
      case 'damcrack': { const x = Object.values(useDams.getState().dams).find((y) => y.nation === n && y.phase === 'full'); return x ? at(0.9, zoneProvince(x.place)) : null; }
      case 'snowed': { const p = best(own.filter((q) => ['mountain', 'highland', 'hills'].includes(String(prov(q)?.data.terrain ?? '').toLowerCase())), (q) => snowIn(q, h)); return p !== undefined && snowIn(p, h) > 0.4 ? at(1.1, p) : null; }
      case 'genius': { const p = built((c) => c === 'CIV-02'); return p === undefined ? null : at(0.7, p, { other: ['USA', 'GBR', 'DEU'].find((x) => x !== n) }); }
      case 'ghosttown': { const p = best(own.filter((q) => (prov(q)?.data.population ?? 0) > 20_000), (q) => -movesRate(q)); return p !== undefined && movesRate(p) < -0.004 ? at(0.9, p) : null; }
      case 'boom': { const t = topPlaces(n)[0], p = t && own.find((q) => depositsOf(q).some((x) => x.res === t.res)); return p === undefined ? null : at(0.7, p); }
      case 'callup': { const l = usePolicyStore.getState().levelsOf(n).CONSCRIPTION; return l > 0 ? at(0.5 + 0.3 * l + (war ? 0.3 : 0), own.find((p) => p !== capitalProvinceOf(n) && (prov(p)?.data.population ?? 0) > 100_000) ?? city) : null; }
      case 'hero': { const w = Object.values(useWarLosses.getState().wars).find((x) => x.end !== undefined && h - x.end < YEAR && (x.attacker === n ? x.d.killed > x.a.killed : x.defender === n && x.a.killed > x.d.killed)); return w ? at(1.8, w.pk && edgeTo(n, w.attacker === n ? w.defender : w.attacker) || city) : null; }
      case 'ballots': return democracy ? at(0.6, own.find((p) => p !== capitalProvinceOf(n) && (prov(p)?.data.population ?? 0) > 100_000) ?? city) : null;
      case 'stadium': return !war && dev > 0.45 && (usePrestige.getState().points ?? 0) > 20 ? at(0.5, city, { other: ['BRA', 'FRA', 'JPN', 'ITA'].find((x) => x !== n && isSovereign(x)) }) : null;
      case 'square': { const p = best(own.filter((q) => (prov(q)?.data.population ?? 0) > 200_000), (q) => usePoliticsStore.getState().unrestOf(prov(q)!)); return p !== undefined && usePoliticsStore.getState().unrestOf(prov(p)!) > 40 ? at(1.3, p) : null; }
      case 'overdose': return dev < 0.7 ? at(0.5, city, { other: near[0] ?? 'IND' }) : null;
      case 'campfire': { const c = best(Object.values(useCamps.getState().camps).filter((x) => x.nation === n), livesIn); return c && livesIn(c) > 4000 ? at(1.5, c.pid) : null; }
      case 'counterfeit': return cold ? at(0.45, city, { other: cold }) : null;
      case 'statue': return democracy ? null : at(0.6, own.find((p) => p !== city && (prov(p)?.data.population ?? 0) > 100_000) ?? city);
      /* --- what comes back --- */
      case 'sonofspy': return back('betrayed'); case 'whiteshirt': return back('whiteflag'); case 'otherbomb': { const c = back('physicist'), x = c && (c.other ?? cold); return c && x ? { ...c, other: x } : null; }
    }
  };
}
