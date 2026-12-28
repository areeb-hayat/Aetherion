/** What stands in the way of a war, pair by pair, over a campaign: QTRACE=IND YEARS=4. For setting the figures of config/quarrel. */
import { GROUNDS } from '@/config/diplomacyDictionary';
import { ACTING_POWERS, seenOdds, wouldFight } from '@/sim/aiForeignPolicy';
import { temperOf } from '@/store/aiTemper';
import { groundOf, useDiplomacyStore } from '@/store/diplomacyStore';
import { reasonFor, stepOf, tradeAtStake, wants, warOpen } from '@/store/quarrel';
import { told } from '@/store/aiPlans';
import { wwpiNow } from '@/sim/wwpiChannel';
const tally: Record<string, number> = {};
import { useQuarrels } from '@/store/quarrelState';
type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
export function quarrelTrace({ run, ok, freshCampaign, play }: Kit) {
  run('quarrel trace (QTRACE=IND YEARS=4)', () => {
    if (!process.env.QTRACE) { ok(true, 'only with QTRACE=...'); return; }
    freshCampaign(process.env.QTRACE); const seen = new Set(Object.keys(useDiplomacyStore.getState().wars));
    const off = useQuarrels.subscribe((s, p) => { for (const k of new Set([...Object.keys(s.quarrels), ...Object.keys(p.quarrels)])) { const a = p.quarrels[k], b = s.quarrels[k]; if (a?.step !== b?.step) console.log(`  t${turn} ${k} ${a?.step ?? 0}>${b?.step ?? 0} by ${b?.by ?? a?.by}: ${b?.why ?? ''}`); } }); let turn = 0;
    play(Number(process.env.YEARS ?? 4), (day) => {
      turn = Math.floor(day / 7); for (const [k, w] of Object.entries(useDiplomacyStore.getState().wars)) if (!seen.has(k)) { seen.add(k); console.log(`  t${turn} WAR ${w.attacker}>${w.defender} ${w.ground}`); }
      if (day % 7 === 0) for (const [k, q] of Object.entries(useQuarrels.getState().quarrels)) if (q.aim) { const [x, y] = k.split('|'), other = q.by === x ? y : x, yes = told.wantsWar(q.by, other), r = reasonFor(q.by, other); tally[yes ? 'still wants' : 'wavers'] = (tally[yes ? 'still wants' : 'wavers'] ?? 0) + 1; if (q.step === 3 && !warOpen(q.by, other)) console.log(`  t${turn} ${q.by}>${other} in crisis, no war: reason ${r.id} ${r.good.toFixed(2)}, bold ${temperOf(q.by).bold.toFixed(2)}`); if (!yes) { const d = useDiplomacyStore.getState(); console.log(`  t${turn} ${q.by}>${other} wavers at ${q.step}: odds ${seenOdds(q.by, other).toFixed(2)} trade ${tradeAtStake(q.by, other).toFixed(2)} ground ${d.hasCasusBelli(q.by, other)} treaties ${d.pairMods(q.by, other).treaties} band ${wwpiNow().band}`); } }
      if (day % 182) return; const d = useDiplomacyStore.getState(), rows: string[] = [];
      for (const key of Object.keys(d.casusBelli)) { const [a, b] = key.split('>'); if (!ACTING_POWERS.includes(a) || !wouldFight(a, b, 0.5)) continue; const s = stepOf(a, b), w = wants(a, b, Math.min(3, Math.max(1, s)) as 1); rows.push(`${a}>${b} step ${s} odds ${seenOdds(a, b).toFixed(2)} trade ${tradeAtStake(a, b).toFixed(2)} reason ${groundOf(a, b).id}/${GROUNDS[reasonFor(a, b).id].good} bold ${temperOf(a).bold.toFixed(2)} regard ${d.opinionOf(a, b).toFixed(0)} wants ${w.score.toFixed(2)}/${w.need}`); }
      console.log(`  -- turn ${turn}: ${rows.length} could fight, quarrels: ${Object.entries(useQuarrels.getState().quarrels).map(([k, q]) => `${k} ${q.step}`).join(', ')}\n     ${rows.join('\n     ')}`);
    }); off(); console.log('  tally', JSON.stringify(tally)); ok(true, 'traced');
  });
}
