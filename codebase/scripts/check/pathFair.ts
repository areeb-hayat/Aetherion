/** A player who only follows the buttons (docs/SPEC_WORKFLOWS.md 4): how many turns, how much money, and where it gets stuck. Run by hand: FAIR="EST:AIR-02,KEN:SRBM" node --expose-gc scripts/check.mjs --only "path: fair" */
import { isSovereign } from '@/sim/sovereignty';

import { useWorldStore } from '@/store/worldStore';
import { aiTick } from '@/sim/aiScheduler';
import { money } from '@/lib/format';
import { buy as buyNow, listingsFor } from '@/store/stockTrade';
import { stockOf } from '@/store/stockpiles';
import { sendDeal } from '@/store/dealDesk';
import { useEconomyStore } from '@/store/economyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { placeBest } from '@/store/placing';
import { useUIStore } from '@/store/uiStore';
import { useUnitStore } from '@/store/unitStore';
import { pathOf } from '@/store/weaponPath';
import { sellersOf, teachersOf } from '@/store/weaponSellers';

export interface Went { nation: string; id: string; turns: number | null; clicks: number; spent: number; planned: number; says: string[] }
export const oneDay = (): void => { const h = useSimStore.getState().gameHours + 24; useSimStore.setState({ gameHours: h }); aiTick(h); const s = useSimStore.getState(); s.setSnapshot(h, s.treasury + ((useEconomyStore.getState().financing?.treasuryDriftPerYear ?? 0) * 24) / 8760); };
/** Follows the way until one more of it stands (or, for missiles, lies ready). `how`: make it, or buy it as soon as somebody sells. */
export function followWay(nation: string, id: string, most: number, how: 'make' | 'buy' | 'learn' = 'make'): Went {
  const cash = () => useSimStore.getState().treasury, said: string[] = [], first = pathOf(id), goal = first.have + 1; let clicks = 0, last = '', spent = 0; const seen = new Set<string>();
  const from = cash();
  for (let turn = 0; turn <= most; turn++) {
    for (let press = 0; press < 6; press++) {
      const p = pathOf(id);
      if (p.have >= goal && id !== 'NUKE' || (id === 'NUKE' && p.have >= 1)) return { nation, id, turns: turn, clicks, spent: from - cash(), planned: first.turns, says: said };
      if (how === 'buy' && !press) { const s = sellersOf(id).find((x) => x.deal); if (s && !p.steps.some((x) => x.id === 'make' && x.state === 'going') && p.steps.some((x) => x.id === 'make' && x.state !== 'done')) { const r = sendDeal(s.deal!); if (r.ok) { clicks++; said.push(`${turn}: ordered from ${s.id}`); continue; } } }
      const know = p.steps.find((s) => s.tech && s.state !== 'done' && s.state !== 'going');
      if (how === 'learn' && know && !press) { const t = teachersOf(know.tech!).find((x) => x.deal); if (t && sendDeal(t.deal!).ok) { clicks++; said.push(`${turn}: ${t.id} teaches ${know.tech}`); continue; } }
      // short of goods: buy what is wanted, as the button beside the step says
      let bought = false;
      for (const r of press ? [] : p.steps.flatMap((s) => s.lacks ?? [])) { const l = listingsFor(nation, r).find((x) => x.ok); if (l) { let n = Math.min(l.units, Math.floor((cash() * 0.2) / Math.max(1, l.delivered))); while (n >= 1) { if (buyNow(l.id, n).ok) { clicks++; bought = true; break; } n = Math.floor(n / 2); } } }
      const a = p.next?.act;
      if (!a) { const why = p.next ? `${p.next.id}: ${p.next.says}` : ''; const now3 = p.steps.filter((s) => s.state !== 'done').map((s) => `${s.id} ${s.state}: ${s.says}`).join(' | '), plain = now3.replace(/[0-9.,]+/g, '#'); if (why && !seen.has(plain)) { seen.add(plain); said.push(`${turn}: ${now3}`); } if (!bought) break; continue; }
      const r = a.run(); if (useUIStore.getState().pick?.placing) { useUIStore.setState({ pick: null }); placeBest(id); clicks++; } const now = pathOf(id).next; clicks++;
      const line = `${turn}: [${a.label}] ${typeof r === 'string' ? r : ''}`;
      if (line.slice(line.indexOf('[')) !== last) said.push(line); last = line.slice(line.indexOf('['));
      if (now?.id === p.next?.id && now?.act?.label === a.label) break; // the same button again: it did nothing we can see
    }
    for (let d = 0; d < 7; d++) oneDay();
    useNotificationStore.getState().age();
  }
  spent = from - cash();
  return { nation, id, turns: null, clicks, spent, planned: first.turns, says: [...said, pathOf(id).line, ...pathOf(id).steps.map((s) => `   ${s.state} ${s.title}: ${s.says}`)] };
}
type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
export function pathFair({ run, ok, freshCampaign }: Kit) {
  if (!process.env.FAIR) return;
  run('path: fair', () => {
    for (const job of process.env.FAIR!.split(',')) {
      const [nation, id, how, most] = job.split(':'); freshCampaign(nation); useUnitStore.getState().ensureOrbat(nation); useSimStore.setState({ gameHours: 24 });
      const w = followWay(nation, id, Number(most ?? 130), (how || 'make') as 'make');
      console.log(`== ${nation} ${id} ${how ?? 'make'}: ${w.turns ?? 'NOT'} turns (the card said ${w.planned}), ${w.clicks} clicks, treasury ${money(-w.spent)}, uranium ${Math.round(stockOf(nation, 'URANIUM'))}`); for (const s of w.says.slice(-40)) console.log(`   ${s.slice(0, 260)}`);
    }
    ok(true, 'followed');
  });
}
/** SWEEP=AIR-02,NUKE … --only "path: sweep": every country, how long and dear each way is, and where it stands still. SELL=1 counts the sellers too. */
export function sweepProbe({ run, ok, freshCampaign }: Kit) {
  if (!process.env.SWEEP) return;
  run('path: sweep', () => {
    const ids = process.env.SWEEP!.split(','), stuck: Record<string, string[]> = {}, never: Record<string, string[]> = {}, turns: Record<string, number[]> = {}, cost: Record<string, number[]> = {}, sell: Record<string, number[]> = {}, none: Record<string, string[]> = {};
    for (const n of [...useWorldStore.getState().nations.keys()].filter((x) => isSovereign(x))) {
      freshCampaign(n); useUnitStore.getState().ensureOrbat(n); useSimStore.setState({ gameHours: 24 });
      for (const id of ids) {
        const p = pathOf(id); (turns[id] ??= []).push(p.turns); (cost[id] ??= []).push(p.cost / Math.max(1, useSimStore.getState().treasury));
        if (p.stands === 'buy') (never[id] ??= []).push(n); else if (!p.steps.some((s) => s.state === 'going' || (s.state === 'now' && (s.act || s.lacks || s.friends || s.tech)))) (stuck[id] ??= []).push(`${n}: ${p.next?.id} ${p.next?.says.slice(0, 110)}`);
        if (id !== 'NUKE' && process.env.SELL) { const s = sellersOf(id); (sell[id] ??= []).push(s.filter((x) => x.deal).length); if (!s.some((x) => x.deal)) (none[id] ??= []).push(n); }
      }
    }
    const mid = (l: number[], q: number) => [...l].sort((a, b) => a - b)[Math.floor((l.length - 1) * q)];
    for (const id of ids) console.log(`${id}: turns ${mid(turns[id], 0.1)}/${mid(turns[id], 0.5)}/${mid(turns[id], 0.9)}, of the treasury ${mid(cost[id], 0.1).toFixed(2)}/${mid(cost[id], 0.5).toFixed(2)}/${mid(cost[id], 0.9).toFixed(2)}, never ${never[id]?.length ?? 0} (${(never[id] ?? []).slice(0, 8).join(' ')})${sell[id] ? `, sellers ${mid(sell[id], 0.1)}/${mid(sell[id], 0.5)}/${mid(sell[id], 0.9)}, nobody sells to ${none[id]?.length ?? 0}` : ''}, STUCK ${stuck[id]?.length ?? 0}${(stuck[id] ?? []).slice(0, 6).map((x) => `\n      ${x}`).join('')}`);
    ok(true, 'swept');
  });
}
