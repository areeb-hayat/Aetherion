/** A country before the start: five bars, what helps, what threatens, how hard it is. Read from the world as it is on the first day; it changes nothing. */
import { HARDNESS, START, type StartBarId } from '@/config/start';
import { STOCKS, STOCK_IDS, type StockId } from '@/config/stockpiles';
import { getNationStat } from '@/features/menu/nationStats';
import { inDefencePact, isRival } from '@/sim/diplomacy';
import { devIndex } from '@/config/economy';
import { perCapitaFor } from '@/sim/economy';
import { forcesOf } from '@/sim/military';
import { structuralLegitimacy } from '@/sim/regime';
import { computeFlows, type Flow } from '@/sim/stockpiles';
import { isDependency, isSovereign, sovereignOf } from '@/sim/sovereignty';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { sharesBorder } from '@/store/pretexts';
import { useWorldStore } from '@/store/worldStore';

export interface StartCard { bars: Record<StartBarId, { level: number; says: string }>; strengths: string[]; dangers: string[]; hard: (typeof HARDNESS)[number]; points: number; /** What makes it so. */ why: string }

let world: { rev: unknown; size: number; flows: Map<string, Flow>; gdp: string[]; people: string[]; army: string[]; top: { gdp: number; people: number; army: number } } | null = null;
function worldNow() {
  const w = useWorldStore.getState();
  if (world && world.rev === w.sovereigntyRev && world.size === w.provinces.size) return world;
  const ids = [...w.nations.keys()].filter((n) => isSovereign(n) && (getNationStat(n)?.gdp ?? 0) > 0), by = (f: (n: string) => number) => [...ids].sort((a, b) => f(b) - f(a));
  const gdp = by((n) => getNationStat(n)!.gdp), people = by((n) => getNationStat(n)!.population), army = by((n) => forcesOf(n).total);
  world = { rev: w.sovereigntyRev, size: w.provinces.size, gdp, people, army, top: { gdp: getNationStat(gdp[0])!.gdp, people: getNationStat(people[0])!.population, army: forcesOf(army[0]).total }, flows: computeFlows({ years: 0, control: {}, blockaded: new Map(), knocked: [], hostile: new Map(), shut: () => 0 }) };
  return world;
}
/** Between 0 and 1 on a scale where each step up is a multiple, not a sum: the richest country is thousands of times the smallest. */
const scale = (x: number, top: number, decades: number) => Math.max(0.03, Math.min(1, 1 + Math.log10(Math.max(x, 1e-9) / top) / decades));
const place = (list: string[], n: string) => list.indexOf(n) + 1;
const nth = (k: number) => (k === 1 ? '' : k === 2 ? 'second ' : k === 3 ? 'third ' : `${k}${k % 10 === 1 && k % 100 !== 11 ? 'st' : k % 10 === 2 && k % 100 !== 12 ? 'nd' : k % 10 === 3 && k % 100 !== 13 ? 'rd' : 'th'} `);
/** The stocks a country lives on, in the order they matter at the start. */
const LIFE: readonly StockId[] = ['FOOD', 'POWER', 'OIL', 'STEEL', 'METAL'];

export function startCard(n: string): StartCard | null {
  const s = getNationStat(n), w = worldNow(); if (!s) return null;
  const f = forcesOf(n), flow = w.flows.get(n), nations = useWorldStore.getState().nations, name = (x: string) => nations.get(x)?.name ?? x;
  const own = (id: StockId) => { const k = STOCK_IDS.indexOf(id), use = flow?.base[k] ?? 0; return use > 0 ? (flow!.made[k] ?? 0) / use : 1; };
  const calm = structuralLegitimacy(s.government, devIndex(perCapitaFor(n))), ground = LIFE.reduce((a, id) => a + Math.min(1, own(id)), 0) / LIFE.length;
  const next = [...nations.keys()].filter((x) => x !== n && isSovereign(x) && x !== sovereignOf(n) && sharesBorder(n, x)), giant = [...next].filter((x) => !inDefencePact(n, x) && useDiplomacyStore.getState().opinionOf(x, n) < START.friendly).sort((a, b) => forcesOf(b).total - forcesOf(a).total)[0], over = giant ? forcesOf(giant).total / Math.max(f.total, 1e-9) : 0;
  const foes = [...nations.keys()].filter((x) => x !== n && isRival(n, x)).sort((a, b) => Number(next.includes(b)) - Number(next.includes(a)) || forcesOf(b).total - forcesOf(a).total), foe = foes[0];
  const friends = [...nations.keys()].filter((x) => x !== n && isSovereign(x) && inDefencePact(n, x)).length;
  const up: string[] = [], down: string[] = [], r = { gdp: place(w.gdp, n), people: place(w.people, n), army: place(w.army, n) };
  if (r.gdp && r.gdp <= START.top) up.push(`The ${nth(r.gdp)}richest economy on earth`);
  if (f.warheads > 0) up.push('Has nuclear weapons');
  if (r.army && r.army <= START.top) up.push(`The ${nth(r.army)}strongest army`);
  if (friends >= 3) up.push(`${friends} countries would fight for it`);
  const plenty = LIFE.filter((id) => own(id) >= START.rich).sort((a, b) => own(b) - own(a))[0];
  if (plenty) up.push(`More ${STOCKS[plenty].label.toLowerCase()} than it needs`);
  if (r.people && r.people <= START.top) up.push(`The ${nth(r.people)}largest people`);
  if (!next.length) up.push('No neighbour on land');
  if (calm >= START.firm) up.push('A government that sits firmly');
  if (s.gdpPerCapita >= 40_000) up.push('Rich and well schooled people');
  if (!up.length) { const [k, what] = ([[r.people, 'largest people'], [r.army, 'strongest army'], [r.gdp, 'richest economy']] as const).filter((x) => x[0]).sort((a, b) => a[0] - b[0])[0] ?? [999, '']; up.push(k <= 40 ? `The ${nth(k)}${what}` : foe ? 'Too small for anyone to fear' : 'No old enemies'); }
  if (isDependency(n)) down.push(`${name(sovereignOf(n) ?? '')} rules it`);
  const close = foes.filter((x) => next.includes(x)).slice(0, 2);
  if (close.length === 2) down.push(`${name(close[0])} and ${name(close[1])}, next door, are old enemies`); else if (foe) down.push(`${name(foe)}${close.length ? ', next door,' : ''} is an old enemy`);
  if (giant && over >= START.giant && !close.includes(giant)) down.push(`${name(giant)}, next door, is ${over >= 100 ? 'over 100' : Math.round(over)} times as strong`);
  const lack = LIFE.filter((id) => own(id) < START.short).sort((a, b) => own(a) - own(b))[0];
  if (lack) down.push(own(lack) < 0.03 ? `Buys all its ${STOCKS[lack].label.toLowerCase()} abroad` : `Buys ${Math.round((1 - own(lack)) * 100)}% of its ${STOCKS[lack].label.toLowerCase()} abroad`);
  if (calm < START.restless) down.push('Its people are restless');
  if (s.gdpPerCapita < 3_000) down.push('Poor: every coin counts');
  if (!down.length) down.push('Everybody expects much of it');
  const weigh: [number, string][] = [
    [isDependency(n) ? 1.5 : 0, 'another country rules us'],
    [foe ? (next.includes(foe) ? 0.6 : 0.3) * Math.min(1.5, forcesOf(foe).total / Math.max(f.total, 1e-9)) : 0, `${foe ? name(foe) : ''} is an old enemy`],
    [over > 1 && friends < 3 ? Math.min(2, Math.log10(over) * 1.3) : over > 1 ? Math.min(1, Math.log10(over) * 0.6) : 0, `${giant ? name(giant) : ''}, next door, is far stronger`],
    [(1 - ground) * 1.2, 'much of what we live on comes from abroad'],
    [calm < 60 ? (60 - calm) / 25 : 0, 'the people are restless'],
    [(1 - scale(s.gdp, w.top.gdp, 4)) * 2.6, s.gdpPerCapita > 15_000 ? 'the country is small beside the great ones' : 'there is little money to begin with'],
  ];
  const points = weigh.reduce((t, [p]) => t + p, 0), hard = HARDNESS.find((h) => points <= h.upTo)!, heavy = weigh.filter(([p], i) => p >= (i === weigh.length - 1 ? START.poorAt : START.weighty)).sort((a, b) => b[0] - a[0]).slice(0, 2).map(([, t]) => t);
  const why = heavy.length ? `${heavy.join(', and ')}.`.replace(/^./, (x) => x.toUpperCase()) : hard.says;
  return {
    points, hard, why, strengths: up.slice(0, START.most), dangers: down.slice(0, START.most),
    bars: {
      wealth: { level: scale(s.gdp, w.top.gdp, 4), says: r.gdp ? `${r.gdp} of ${w.gdp.length} in the world` : '' }, people: { level: scale(s.population, w.top.people, 4), says: r.people ? `${r.people} of ${w.people.length} in the world` : '' },
      army: { level: scale(f.total, w.top.army, 4), says: r.army ? `${r.army} of ${w.army.length} in the world` : '' }, calm: { level: calm / 100, says: `Support at home ${calm} of 100` }, ground: { level: ground, says: `${Math.round(ground * 100)}% of what it uses` },
    },
  };
}
