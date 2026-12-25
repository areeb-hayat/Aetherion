/**
 * Trade and economy VIEWS (queue G1): read-only, plain words. They compose the
 * existing gravity model (sim/trade), diplomacy sanctions, blockades, damaged
 * ports and river routes into the three things the UI asks for. No game maths
 * lives here that the model does not already own, except the route-mode and
 * status labels.
 */
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { riverRoutesOf, riverPortView } from '@/store/riverPorts';
import { tradeView } from '@/sim/tradeView';
import { tradeOf, suppliersOf, customersOf, liveShortfall, liveFoodShock, liveGoodsShock, TRADE_CATEGORIES, type TradeCategory } from '@/sim/trade';
import { dirKey, pairKey } from '@/sim/diplomacy';
import { blockadeCut, isBlockaded, isKnockedOut, seaCutOf } from '@/sim/damageChannel';
import { borderNations } from '@/store/borders';
import { provinceCoastal } from '@/sim/geography';
import { getNationStat } from '@/features/menu/nationStats';
import { SANCTION_LABEL } from '@/config/diplomacy';
import { PRESSURE, SECTOR_ORDER, SECTORS } from '@/config/tradeRules';
import { sanctionedSectors, sectorOfCategory, T } from '@/store/tradeState';
import { arriving, GATES, usualVoyage, ways } from '@/store/tradeLanes';
import { armsHeldBy } from '@/store/armsStore';

const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export { borderNations };

export type RouteMode = 'land' | 'river' | 'sea';
export type RouteStatus = 'closed' | 'open' | 'tariffed' | 'sanctioned' | 'embargoed' | 'severed' | 'war' | 'blockaded';

export interface TradeRoute {
  partner: string; name: string; mode: RouteMode; status: RouteStatus;
  exports: number; imports: number; share: number; dependency: number;
  /** Plain-words reasons, worst first. */
  why: string[];
}

/** Our ports that a blockade or a strike is shutting right now. */
export function portsShut(nation: string): { pid: number; name: string; why: 'blockaded' | 'knocked out' }[] {
  const out: { pid: number; name: string; why: 'blockaded' | 'knocked out' }[] = [];
  const prov = useWorldStore.getState().provinces;
  for (const pid of provincesOf(nation)) {
    const p = prov.get(pid)!;
    if (!provinceCoastal(p)) continue;
    if (isBlockaded(pid)) out.push({ pid, name: p.name, why: 'blockaded' });
    else if (isKnockedOut(pid, 'PORT')) out.push({ pid, name: p.name, why: 'knocked out' });
  }
  return out;
}

function statusOf(a: string, b: string, why: string[]): RouteStatus {
  const d = useDiplomacyStore.getState();
  let s: RouteStatus = 'open';
  const worse = (x: RouteStatus, line: string) => { s = x; why.push(line); };
  if (d.wars[pairKey(a, b)]) worse('war', `At war with ${nm(b)}: trade has all but stopped.`);
  if (d.severed[pairKey(a, b)]) worse('severed', `Ties with ${nm(b)} are cut.`);
  for (const [from, to] of [[a, b], [b, a]] as const) {
    for (const k of d.sanctions[dirKey(from, to)] ?? []) {
      const aimed = k === 'SANCTIONS' ? sanctionedSectors(from, to) : SECTOR_ORDER;
      const line = `${from === a ? 'We impose' : `${nm(b)} imposes`} ${SANCTION_LABEL[k].toLowerCase()}${aimed.length < SECTOR_ORDER.length ? ` on ${aimed.map((x) => SECTORS[x].label.toLowerCase()).join(', ')}` : ''}.`;
      if (k === 'EMBARGO') worse('embargoed', line); else if (s === 'open' || s === 'tariffed') worse('sanctioned', line);
      else why.push(line);
    }
  }
  for (const [from, to] of [[a, b], [b, a]] as const) {
    const t = d.tariffs[dirKey(from, to)] ?? 0;
    if (t > 0) { why.push(`${from === a ? 'Our' : `${nm(b)}'s`} tariff is ${pct(t)}.`); if (s === 'open') s = 'tariffed'; }
  }
  return s;
}

export function tradeRoutes(nation: string): TradeRoute[] {
  const prof = tradeOf(nation, tradeView());
  const borders = borderNations(nation);
  const river = new Map(riverRoutesOf(nation).map((r) => [r.partner, r]));
  const today = ways();
  return prof.partners.map((p) => {
    const why: string[] = [];
    const mode: RouteMode = borders.has(p.id) ? 'land' : river.has(p.id) ? 'river' : 'sea';
    let status = statusOf(nation, p.id, why);
    const w = today.way(nation, p.id), moves = arriving(w.legal, w);
    if (mode !== 'river' && (w.legal < 1 || w.longer > 1.005)) {
      if (w.legal < 1 && (status === 'open' || status === 'tariffed')) status = w.mode === 'land' ? status : borders.has(p.id) ? 'closed' : 'blockaded';
      why.push(...w.why.map((x) => `${x}.`), `${pct(moves)} of it still moves${w.legal < 1 && w.leak > 0 ? ', part of it smuggled' : ''}.`);
    }
    if (mode === 'river') why.push('Moves by river.');
    if (mode === 'land' && w.mode === 'land') why.push('Moves by road and rail across the border.');
    // the narrow places on the way: whoever holds one of those can stop it
    const through = w.mode === 'sea' ? (w.through.length ? w.through : (usualVoyage(nation, p.id)?.gates ?? []).map((g) => GATES[g].name)) : [];
    if (w.mode === 'sea' && mode !== 'river') why.push(through.length ? `Moves by sea, through ${through.join(' and ')}.` : 'Moves by sea, through our ports and theirs.');
    if (w.mode === 'overland' && w.legal >= 1) why.push(...w.why.map((x) => `${x}.`));
    if (p.dependency > 0.25) why.push(`We buy ${pct(p.dependency)} of our imports from ${nm(p.id)}; they hold leverage.`);
    return { partner: p.id, name: nm(p.id), mode, status, exports: p.exports, imports: p.imports, share: p.share, dependency: p.dependency, why };
  });
}

export interface Leaning { partner: string; name: string; what: string; share: number; says: string }
/** Who we could not easily do without, and who could not do without us, worst first: goods by the share of all that is used, and weapons (S8). */
export function dependence(nation: string): { weNeed: Leaning[]; theyNeed: Leaning[] } {
  const view = tradeView(), weNeed: Leaning[] = [], theyNeed: Leaning[] = [];
  const sort = (l: Leaning[]) => l.sort((x, y) => y.share - x.share || (x.partner < y.partner ? -1 : 1)).slice(0, 8);
  for (const c of TRADE_CATEGORIES) {
    const what = SECTORS[sectorOfCategory(c)].label.toLowerCase();
    for (const s of suppliersOf(nation, c, view)) if (s.share >= PRESSURE.depends) weNeed.push({ partner: s.id, name: nm(s.id), what, share: s.share, says: `${nm(s.id)} sends ${pct(s.share)} of the ${what} we use` });
    for (const s of customersOf(nation, c, view)) if (s.share >= PRESSURE.depends) theyNeed.push({ partner: s.id, name: nm(s.id), what, share: s.share, says: `${nm(s.id)} gets ${pct(s.share)} of the ${what} it uses from us` });
  }
  for (const n of view.powers) if (n !== nation) {
    const we = armsHeldBy(nation, n), they = armsHeldBy(n, nation), what = 'weapons and parts';
    if (we >= PRESSURE.depends) weNeed.push({ partner: n, name: nm(n), what, share: we, says: `${pct(we)} of our forces run on parts from ${nm(n)} and its friends` });
    if (they >= PRESSURE.depends) theyNeed.push({ partner: n, name: nm(n), what, share: they, says: `${pct(they)} of the forces of ${nm(n)} run on parts from us and our friends` });
  }
  return { weNeed: sort(weNeed), theyNeed: sort(theyNeed) };
}

export interface PortView {
  pid: number; name: string; coastal: boolean; tier: number; capacity: number;
  status: 'open' | 'blockaded' | 'knocked out' | 'none';
  river: ReturnType<typeof riverPortView>; says: string;
}
export function portView(pid: number): PortView | null {
  const p = useWorldStore.getState().provinces.get(pid);
  if (!p || p.isSea) return null;
  const coastal = provinceCoastal(p);
  const lv = useEconomyStore.getState().levels(pid);
  const nominalOpen = !isBlockaded(pid) && !isKnockedOut(pid, 'PORT');
  const status = !coastal ? 'none' : isBlockaded(pid) ? 'blockaded' : isKnockedOut(pid, 'PORT') ? 'knocked out' : 'open';
  const river = riverPortView(pid);
  const says = !coastal && !river ? 'Landlocked and off any river: no port.'
    : status === 'blockaded' ? (blockadeCut(pid) >= 0.995 ? 'Enemy ships have closed this harbour: it handles nothing.' : `Enemy ships hold back ${pct(blockadeCut(pid))} of what passes through this harbour.`)
    : status === 'knocked out' ? 'Strikes have wrecked the quays; no trade until repaired.'
    : coastal ? `A ${lv.port > 0 ? `tier ${Math.round(lv.port)} harbour` : 'coast with no harbour built'}; each tier lifts trade ${pct(0.12)}.`
    : river!.says;
  return { pid, name: p.name, coastal, tier: nominalOpen ? lv.port : lv.port, capacity: lv.port * 100 + (river?.capacity ?? 0) * 10, status, river, says };
}

export interface EconomyView {
  nation: string; gdp: number; tradeVolume: number; exports: number; imports: number; concentration: number;
  shortfall: number; foodShock: number; goodsShock: number;
  portsShut: number; sanctionsOnUs: number; sanctionsByUs: number; atWar: number;
  categories: { category: TradeCategory; label: string }[];
  /** Plain-words drivers, biggest first. */
  drivers: string[];
}
export function economyView(nation: string): EconomyView {
  const d = useDiplomacyStore.getState();
  const prof = tradeOf(nation, tradeView());
  const stat = getNationStat(nation);
  const shut = portsShut(nation).length;
  let on = 0, by = 0, wars = 0;
  for (const [k, l] of Object.entries(d.sanctions)) { const [f, t] = k.split('>'); if (t === nation) on += l.length; if (f === nation) by += l.length; }
  for (const k of Object.keys(d.wars)) if (k.split('|').includes(nation)) wars++;
  const food = liveFoodShock(nation), goods = liveGoodsShock(nation), short = liveShortfall(nation);
  const drivers: string[] = [];
  if (food > 0.05) drivers.push(`Food imports are short by ${pct(food)}: bread gets dearer.`);
  if (goods > 0.05) drivers.push(`Goods imports are short by ${pct(goods)}: living standards slip.`);
  const p = T().picture, cut = seaCutOf(nation), open = p.open[nation] ?? 1;
  if (cut) drivers.push(`${nm(cut.by)} blockades us and stops ${pct(cut.share)} of our sea trade.`);
  if (p.raid[nation]) drivers.push(`Enemy ships sink ${pct(p.raid[nation])} of our sea trade on the open sea. Warships of ours at sea keep them off.`);
  if (open < 1 && p.leak[nation]) drivers.push(`Smugglers bring in ${pct(p.leak[nation])} of what is stopped.`);
  if ((p.kept[nation] ?? 1) < 0.99) drivers.push(`${pct(p.kept[nation])} of our trade still moves.`);
  if (on) drivers.push(`${on} sanction${on > 1 ? 's' : ''} on us cut our trade.`);
  if (shut) drivers.push(`${shut} port${shut > 1 ? 's' : ''} shut by blockade or strikes.`);
  if (wars) drivers.push(`At war with ${wars}: trade with them is almost nil.`);
  if (prof.concentration > 0.4) drivers.push(`${pct(prof.concentration)} of our imports come from one partner: exposed.`);
  if (!drivers.length) drivers.push('Trade flows are normal.');
  return {
    nation, gdp: stat ? stat.population * stat.gdpPerCapita : 0, tradeVolume: prof.volume, exports: prof.exports, imports: prof.imports,
    concentration: prof.concentration, shortfall: short, foodShock: food, goodsShock: goods, portsShut: shut,
    sanctionsOnUs: on, sanctionsByUs: by, atWar: wars,
    categories: TRADE_CATEGORIES.map((c) => ({ category: c, label: c.charAt(0) + c.slice(1).toLowerCase() })), drivers,
  };
}
