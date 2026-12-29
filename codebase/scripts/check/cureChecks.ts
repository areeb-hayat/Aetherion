/** Slice 16 of docs/SPEC_CLEAR_PLAY.md (10.4): a refusal always holds the button that solves it. Every refusal that is written in the files that build, recruit, repair and attack is read, and those the game gives in play. */
import { readFileSync } from 'node:fs';
import { BUILDINGS } from '@/config/buildings';
import { cureOf } from '@/store/cure';
import { buildOptions, build, repairWhyNot, useBuildingStore, hitBuilding } from '@/store/buildings';
import { modelWhyNot, recruitOptions } from '@/store/recruit';
import { openAttack } from '@/store/attackFlow';
import { useAttack } from '@/store/attackOpen';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { useUIStore } from '@/store/uiStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
/** Never reached from the interface: a wrong name or number in the code itself, or the thing is not offered at all. */
const INNER = /^(No such (unit|stance|province|order|model)|Unknown|Nothing to (repair|speed up|cancel)|Not one of ours|Not ours|As (high|large|thick|far)|It is based there already|Another unit of ours has that name|Every brigade of ours has them|There is no such|No chance|Already conferred|Not earned|Needs 3$|That is what we say|Nobody would|Nobody can|Fighters guard)/;
export function cureChecks({ run, ok, freshCampaign }: Kit) {
  run('cure: 1. every refusal written in building, recruiting, repair and attack leads to a button', () => {
    freshCampaign('PAK'); const files = ['buildings', 'recruit', 'plants', 'attackFlow', 'assault', 'zoneStrike', 'unitStore', 'placing', 'works', 'manpower', 'damage', 'zoneHold', 'baseHealth', 'grid'], bare: string[] = []; let n = 0, inner = 0;
    for (const f of files) for (const m of readFileSync(`src/store/${f}.ts`, 'utf8').matchAll(/(?:reason: |why: |bad\(|return )(?:`([^`]{8,})`|'([^']{8,})')/g)) {
      const says = (m[1] ?? m[2]).replace(/\$\{[^}]*\}/g, '3'), head = m[0].startsWith('return '); if (!/^[A-Z3]/.test(says) || !/ /.test(says)) continue;
      if (head && !/not|n't|no |need|already|only|cannot|too|full|enemy|short|none|nobody|out of|at most/i.test(says)) continue; if (INNER.test(says)) { inner++; continue; }
      n++; if (!cureOf(says, { pid: 1 })) bare.push(`${f}: ${says}`);
    }
    ok(n > 90 && !bare.length, `${n} refusals read, ${inner} never reach the player${bare.length ? `; without a button (${bare.length}): ${bare.slice(0, 40).join(' | ')}` : ''}`);
  });
  run('cure: 2. in play: every greyed building, model, repair and attack of a whole country has its button, and the button does something', () => {
    freshCampaign('PAK'); const bare = new Set<string>(), seen = new Map<string, string>(), ask = (why: string | null | undefined, at: Parameters<typeof cureOf>[1]) => { if (!why) return; const c = cureOf(why, at); if (!c) bare.add(why); else if (!seen.has(c.label)) seen.set(c.label, why); };
    const look = () => { for (const pid of [...provincesOf('PAK').slice(0, 60), ...provincesOf('IND').slice(0, 5)]) for (const o of buildOptions(pid)) ask(o.ok ? null : o.reason, { pid, code: o.code }); for (const o of recruitOptions('PAK')) ask(o.ok ? null : o.reason, { code: o.code }); };
    look(); useSimStore.setState({ treasury: 1000 }); look(); useSimStore.setState({ treasury: -5 }); look();
    const site = Object.entries(useBuildingStore.getState().sites).flatMap(([p, l]) => l.map((s) => ({ p: Number(p), s }))).find((x) => useWorldStore.getState().provinces.get(x.p)?.nationId === 'PAK'); if (site) { hitBuilding(site.s.id, 'strike', 0); ask(repairWhyNot(site.s.id), { pid: site.p }); }
    useDiplomacyStore.getState().aiAct('IND', 'PAK', 'declare_war', 'test'); for (const pid of provincesOf('IND').slice(0, 80)) { openAttack(pid); for (const c of Object.values(useAttack.getState().now?.choices ?? {})) ask(c.goers.length ? null : c.why, { pid }); }
    ok(!bare.size, `${seen.size} kinds of button${bare.size ? `; none for: ${[...bare].slice(0, 20).join(' | ')}` : `: ${[...seen].map(([l, w]) => `${l} (${w.slice(0, 40)})`).join('; ')}`}`);
    const opened = (why: string, at = {}) => { useUIStore.setState({ topic: null, thing: null, subject: null, pick: null }); cureOf(why, at)!.run(); const u = useUIStore.getState(); return u.topic ?? (u.subject ? 'subject' : u.thing ? 'thing' : u.pick ? 'pick' : null); };
    ok(opened('Our treasury is below zero') === 'nation.debt', 'no money opens where money comes from'); ok(opened('Not enough steel: 3 t of 900 t') === 'subject', 'no steel opens steel'); ok(opened('No free zone', { code: 'IND-01' }) === 'pick', 'no room asks the map for a place'); ok(opened('Needs research: ') !== null, 'what we do not know leads to how');
    void BUILDINGS; void build; void modelWhyNot; void useUnitStore;
  });
}
