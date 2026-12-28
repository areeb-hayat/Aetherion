/** Wars counted over whole campaigns (docs/SPEC_CLEAR_PLAY.md 9b): WARCOUNT=PAK,IND,... YEARS=6. The player refuses every demand and starts nothing. Prints one line a campaign; the same file runs on older versions. */
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useDialogueStore } from '@/store/dialogueStore';
import { useWarLedger } from '@/store/warLedger';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
export function warCount({ run, ok, freshCampaign, play }: Kit) {
  run('war count: wars over whole campaigns (WARCOUNT=PAK,IND,... YEARS=6)', () => {
    if (!process.env.WARCOUNT) { ok(true, 'only with WARCOUNT=...'); return; }
    const years = Number(process.env.YEARS ?? 6);
    for (const me of process.env.WARCOUNT.split(',')) {
      freshCampaign(me); const seen = new Map<string, { a: string; d: string; from: number; to: number; why: string }>(); let demands = 0; const asked = new Set<string>();
      for (const [k, w] of Object.entries(useDiplomacyStore.getState().wars)) seen.set(`${k}@${w.since}`, { a: w.attacker, d: w.defender, from: -1, to: -1, why: 'from the start' });
      play(years, (day) => {
        const wars = useDiplomacyStore.getState().wars;
        for (const [k, w] of Object.entries(wars)) { const id = `${k}@${w.since}`; if (!seen.has(id)) seen.set(id, { a: w.attacker, d: w.defender, from: day, to: -1, why: useWarLedger.getState().wars[k]?.reason ?? '' }); }
        for (const [id, r] of seen) if (r.to < 0 && !wars[id.split('@')[0]]) r.to = day;
        for (const p of useDialogueStore.getState().pending) if (p.kind === 'ULTIMATUM' && !asked.has(p.id)) { asked.add(p.id); demands++; }
      });
      const all = [...seen.values()], fresh = all.filter((r) => r.from >= 0), on = fresh.filter((r) => r.d === me), pairs = new Map<string, number>(); for (const r of fresh) { const k = [r.a, r.d].sort().join('-'); pairs.set(k, (pairs.get(k) ?? 0) + 1); }
      console.log('WARCOUNT', JSON.stringify({ me, years, begun: fresh.length, onUs: on.length, demands, onUsBy: on.map((r) => `${r.a}@turn${Math.round(r.from / 7)}`), still: all.filter((r) => r.to < 0).length, meanTurns: Math.round(fresh.filter((r) => r.to > 0).reduce((n, r) => n + (r.to - r.from) / 7, 0) / Math.max(1, fresh.filter((r) => r.to > 0).length)), again: [...pairs.values()].filter((n) => n > 1).length, list: fresh.map((r) => `${r.a}>${r.d}@${Math.round(r.from / 7)}`) }));
    }
    ok(true, 'counted');
  });
}
