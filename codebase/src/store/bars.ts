/** Recruit bar (R) and Connect (C), SPEC 3.5. Pure logic; the strips are in features/ring/Bars.tsx. */
import { turnWord } from '@/store/turns';
import { create } from 'zustand';
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { useRoadStore, linkAt } from '@/store/roadStore';
import { useWorldStore } from '@/store/worldStore';
import { useUIStore } from '@/store/uiStore';
import { playerActor } from '@/store/diplomacyStore';
import { recruitOptions, bestModel, type RecruitOption } from '@/store/recruit';
import { RAISED_AT } from '@/config/installations';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { LINKS, type LinkTier } from '@/config/roads';
import { neighbours } from '@/sim/graph';
import { tell } from '@/features/units/orderMove';
import { shiftHeld } from '@/store/queue';

export const useBars = create<{ recruit: boolean; connect: { tier: LinkTier; a: number | null; b: number | null } | null }>(() => ({ recruit: false, connect: null }));
export const toggleRecruit = () => useBars.setState((s) => ({ recruit: !s.recruit, connect: null }));

export interface RecruitIcon { type: UnitType; code: string; glyph: string; label: string; cost: number; bag: RecruitOption['bag']; made: RecruitOption['made']; months: number; ok: boolean; reason?: string }

/** One icon per unit type the bases of this province can raise: the best model we may field, with its price. */
export function recruitIcons(pid: number): RecruitIcon[] {
  const me = playerActor();
  if (!me) return [];
  const st = useUnitStore.getState();
  const kinds = new Set(st.installations.filter((i) => i.nation === me && i.province === pid).map((i) => i.kind));
  const all = recruitOptions(me).filter((o) => kinds.has(RAISED_AT[o.domain as keyof typeof RAISED_AT] as never));
  const types = [...new Set(all.map((o) => o.type))];
  return types.map((type) => {
    const best = all.find((x) => x.type === type && x.made && x.ok) ?? (() => { const x = bestModel(me, type), o = all.find((y) => y.code === x?.code); return o?.made && !o.ok ? all.find((y) => y.type === type && y.ok) ?? x : x; })(); // none made yet: the plain one that needs no plant, if there is one
    const o = all.find((x) => x.code === best?.code) ?? all.find((x) => x.type === type)!;
    return { type, code: o.code, glyph: UNIT_TYPES[type].icon, label: UNIT_TYPES[type].label, cost: o.cost, bag: o.bag, made: o.made, months: o.months, ok: o.ok, reason: o.reason };
  });
}

/** Click = begin forming one; Shift = five. Returns how many started. */
export function recruitClick(pid: number, icon: RecruitIcon): number {
  const n = shiftHeld ? 5 : 1;
  let done = 0, why = '';
  for (let i = 0; i < n; i++) { const r = useUnitStore.getState().raise(icon.type, pid, icon.code); if (!r.ok) { why = r.reason ?? 'Not possible'; break; } done++; }
  if (why) tell(why, '', 'HIGH'); else if (done) tell(`${done} ${icon.label}${done > 1 ? 's' : ''} forming`, '');
  return done;
}

export const connectTiers: LinkTier[] = [1, 2, 3, 4];
export function startConnect(tier: LinkTier) {
  useBars.setState({ recruit: false, connect: { tier, a: null, b: null } });
  askNext();
}
export const endConnect = () => { useBars.setState({ connect: null }); useUIStore.getState().setPick(null); };

/** What laying this tier between a and b would cost, for the ghost line. */
export function connectQuote(a: number, b: number, tier: LinkTier) {
  const q = useRoadStore.getState().quote(a, b, tier, playerActor() ?? '');
  const have = linkAt(a, b);
  return have && have.tier >= tier && tier !== 4 ? { ...q, ok: false, reason: 'Already there' } : q;
}

/** Province A, then B (a neighbour), then B again confirms. */
export function connectClick(pid: number): void {
  const c = useBars.getState().connect;
  if (!c) return;
  const me = playerActor();
  if (c.a === null) {
    if (controllerOf(pid) !== me) { tell('Start from one of our provinces', '', 'HIGH'); return askNext(); }
    useBars.setState({ connect: { ...c, a: pid } }); return askNext();
  }
  if (c.b === pid) {
    const r = useRoadStore.getState().lay(c.a, pid, c.tier, me ?? '');
    tell(r.ok ? `${LINKS[c.tier].label} laid` : (r.reason ?? 'Not possible'), r.ok ? `${turnWord(r.days ?? 0)}.` : '', r.ok ? 'INFO' : 'HIGH');
    if (r.ok && !shiftHeld) return endConnect();
    useBars.setState({ connect: { ...c, a: null, b: null } }); return askNext();
  }
  if (pid === c.a) { useBars.setState({ connect: { ...c, a: null, b: null } }); return askNext(); }
  if (!neighbours(c.a).includes(pid)) { tell('It must be the next province along', '', 'HIGH'); return askNext(); }
  const q = connectQuote(c.a, pid, c.tier);
  if (!q.ok) { tell(q.reason ?? 'Not possible', '', 'HIGH'); return askNext(); }
  useBars.setState({ connect: { ...c, b: pid } });
  askNext();
}

function askNext() {
  const c = useBars.getState().connect;
  if (!c) return;
  const label = c.a === null ? 'Click where the link starts' : c.b === null ? 'Click the next province along' : 'Click it again to build';
  useUIStore.getState().setPick({ label, go: connectClick });
  void useWorldStore;
}
