/** Tearing down what is ours (docs/SPEC_DOMINATION.md 14B.4): any development or base. Part of its goods comes back, its jobs are gone, and people there are angry for a while, most of all about
 *  what served them. `tearOf` says it before, `tearDown` does it; the others do it by the same rules. */
import { shownKind } from '@/config/buildings';
import { TEAR } from '@/config/census';
import { BASE_CODE } from '@/config/developments';
import { INSTALLATION_LABEL, type InstallationKind } from '@/config/installations';
import { STOCK_IDS, type Bag, type StockId } from '@/config/stockpiles';
import { homeless } from '@/sim/homeless';
import { stockToBuild } from '@/sim/developments';
import { standsAtBase } from '@/store/baseRoom';
import { destroyBase } from '@/store/baseHealth';
import { developmentsAt, lootWorth, previewAt, tearSite } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { spendBag } from '@/store/stockpiles';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

export interface Tear { ok: boolean; reason?: string; name: string; pid: number; zone?: number; code: string | null; base?: InstallationKind; /** Goods that come back. */ goods: Bag; /** Jobs gone. */ jobs: number; /** Points of unrest in the province at first. */ anger: number; /** Who lives in it because they have no home. */ driven?: number }
const half = (bag: Bag, share: number): Bag => { const out: Bag = {}; for (const id of STOCK_IDS) { const n = Math.floor((bag[id] ?? 0) * share * 10) / 10; if (n > 0) out[id as StockId] = n; } return out; };
/** `id`: a development's, or `base:province:kind`. */
export function tearOf(id: string, by = playerActor() ?? ''): Tear | null {
  const owner = (pid: number) => useWorldStore.getState().provinces.get(pid)?.nationId, not = (pid: number) => (owner(pid) !== by ? 'It is not ours' : controllerOf(pid) !== by ? 'The enemy holds it' : undefined);
  if (id.startsWith('base:')) {
    const [, p, k] = id.split(':'), pid = Number(p), kind = k as InstallationKind, s = useUnitStore.getState(), i = s.installations.find((x) => x.province === pid && x.kind === kind && x.nation === by); if (!i) return null;
    const full = s.units.some((u) => u.nation === by && u.strength > 0 && standsAtBase(u, i)), no = not(pid) ?? (i.lease ? 'It is on hired ground: hand it back under Bases abroad' : full ? 'First send away the units that stand there' : undefined);
    return { ok: !no, reason: no, name: INSTALLATION_LABEL[kind], pid, zone: i.zone, code: BASE_CODE[kind], base: kind, goods: half(stockToBuild(BASE_CODE[kind], i.level), TEAR.goods), jobs: Math.round(Math.max(0, previewAt(BASE_CODE[kind], pid).jobs)), anger: TEAR.anger.base };
  }
  const pid = Number(id.split(':')[0]), d = developmentsAt(pid).find((x) => x.id === id); if (!d || d.gone) return null;
  const no = not(pid) ?? (d.state === 'building' ? 'It is still being built: give it up instead' : undefined), change = d.code ? previewAt(d.code, pid) : null, serves = !!change && change.rows < -0.05;
  return { ok: !no, reason: no, name: shownKind(d.kind), pid, zone: d.zone ?? undefined, code: d.code, goods: half(lootWorth(id).bag, TEAR.goods * (d.health ?? 1)), jobs: Math.round(Math.max(0, change?.jobs ?? 0)), anger: (serves ? TEAR.anger.serves : TEAR.anger.works) + Math.min(20, homeless.livesIn(id) / 20_000), driven: Math.round(homeless.livesIn(id)) };
}
export function tearDown(id: string, by = playerActor() ?? ''): Tear | { ok: false; reason: string } {
  const t = tearOf(id, by); if (!t) return { ok: false, reason: 'It no longer stands there' }; if (!t.ok) return t;
  if (t.base) destroyBase(t.pid, t.base, true); else tearSite(id);
  if (t.driven) homeless.torn(id, by);
  const back: Bag = {}; for (const [k, v] of Object.entries(t.goods)) back[k as StockId] = -v!;
  spendBag(by, back, 'Torn down');
  usePoliticsStore.getState().addResentment(t.pid, t.anger);
  return t;
}
export const canTear = (id: string): boolean => !!tearOf(id)?.ok;
