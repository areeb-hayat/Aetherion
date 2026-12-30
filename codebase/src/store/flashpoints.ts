/** Something happens between two countries that like each other little, and puts them in a crisis (config/flashpoints). What comes of it is decided by store/quarrel and sim/aiForeignPolicy. */
import { FLASH, FLASHES, type FlashKind } from '@/config/flashpoints';
import { resourceById } from '@/config/resources';
import { QUARREL } from '@/config/quarrel';
import { gameDate } from '@/lib/format';
import { devIndex } from '@/config/economy';
import { getNationStat } from '@/features/menu/nationStats';
import { perCapitaFor } from '@/sim/economy';
import { ACTING_POWERS, angryOdds, couldFight } from '@/sim/aiForeignPolicy';
import { provinceCoastal } from '@/sim/geography';
import { isRival, pairKey } from '@/sim/diplomacy';
import { flash } from '@/sim/flash';
import { neighbours } from '@/sim/graph';
import { unit } from '@/sim/people';
import { peopleName } from '@/sim/peoples';
import { isSovereign } from '@/sim/sovereignty';
import { useAiPlans } from '@/store/aiPlans';
import { temperOf } from '@/store/aiTemper';
import { depositsOf } from '@/store/deposits';
import { groundOf, playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useFlashpoints, type Flash } from '@/store/flashState';
import { useNotificationStore } from '@/store/notificationStore';
import { folkOf, isHarsh, mixOf } from '@/store/peoples';
import { peopleOf } from '@/store/provinceLife';
import { ease, stir } from '@/store/quarrel';
import { quarrelOf, setQuarrel } from '@/store/quarrelState';
import { borderingNations } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

const WEEK = 168;
const S = () => useFlashpoints.getState(), D = () => useDiplomacyStore.getState(), W = () => useWorldStore.getState(), nm = (n: string) => W().nations.get(n)?.name ?? n, place = (p: number) => W().provinces.get(p)?.name ?? '';
const luck = (...k: (string | number)[]) => unit('flash', useAiPlans.getState().seed, ...k);
/** The crisis that burns between two countries, whoever is wronged. */
export const flashOf = (a: string, b: string): Flash | undefined => S().list.find((f) => (f.by === a && f.them === b) || (f.by === b && f.them === a));
flash.hot = (a, b) => S().list.some((f) => f.by === a && f.them === b);

/** Provinces of `b` along the border with `a`, the most people first. */
const edge = (a: string, b: string): number[] => provincesOf(b).filter((p) => neighbours(p).some((q) => W().provinces.get(q)?.nationId === a)).sort((x, y) => peopleOf(y) - peopleOf(x) || x - y);
interface Could { kind: FlashKind; pid: number; w: number; people?: string; good?: string }
/** What could happen between the two, out of what there is between them. */
function between(a: string, b: string): Could[] {
  const near = edge(a, b), rim = near.length ? near : provincesOf(b).filter((p) => { const x = W().provinces.get(p); return !!x && provinceCoastal(x); }), out: Could[] = []; if (!rim.length) return out;
  const put = (kind: FlashKind, pid: number, w = 1, more: Partial<Could> = {}) => out.push({ kind, pid, w: FLASHES[kind].weight * w, ...more });
  const g = groundOf(a, b), lost = rim.find((p) => W().home.get(p) === a) ?? provincesOf(b).find((p) => W().home.get(p) === a); if (g.id === 'annexed' || lost !== undefined) put('revenge', lost ?? rim[0]);
  const own = folkOf(a)?.c, there = folkOf(b)?.c; if (own && own !== there) { const p = rim.find((x) => mixOf(x).filter((m) => m.c === own).reduce((t, m) => t + m.share, 0) > 0.15); if (p !== undefined) put('kin', p, 1, { people: peopleName(own) }); }
  for (const p of rim) { const d = depositsOf(p)[0]; if (d) { put('ground', p, 1, { good: (resourceById.get(d.res)?.name ?? d.res).toLowerCase() }); break; } }
  if (near.length) put('shots', rim[Math.floor(luck(a, b, 'rim', S().past) * Math.min(4, rim.length))]);
  const sea = rim.find((p) => { const x = W().provinces.get(p); return !!x && provinceCoastal(x); }); if (sea !== undefined) put('fishers', sea);
  put('fugitive', [...provincesOf(b)].sort((x, y) => peopleOf(y) - peopleOf(x))[0]);
  return out;
}
/** Two neighbours for whom it would come to a war if something happened now. */
function pairs(): { a: string; b: string; w: number }[] {
  const d = D(), me = playerActor(), out: { a: string; b: string; w: number }[] = [], settled = (n: string) => devIndex(perCapitaFor(n)) > FLASH.settled && !isHarsh(n);
  for (const a of W().nations.keys()) {
    if (a === me || !isSovereign(a) || Object.values(d.wars).some((w) => w.attacker === a || w.defender === a)) continue;
    if (temperOf(a).bold < QUARREL.bold) continue;
    // neighbours, and old enemies across the sea; rich free countries settle such things in court
    for (const b of new Set([...borderingNations(a), ...RIVALS_OF(a)])) {
      if (b === a || !isSovereign(b) || !(peopleIn(b) > FLASH.people)) continue;
      const op = d.opinionOf(a, b); if (op > FLASH.regard || (op > -25 && settled(a) && settled(b)) || !couldFight(a, b)) continue;
      const odds = angryOdds(a, b); if (odds < FLASH.odds + 0.05 || !Number.isFinite(odds) || (odds > FLASH.mouse && op > FLASH.hates)) continue;
      // the worse the feeling and the bolder the government the likelier; an even match rather than a walk-over
      out.push({ a, b, w: (0.4 + Math.max(0, FLASH.regard - op) / 40) * (0.3 + temperOf(a).bold) * (odds > FLASH.mouse ? 0.25 : odds > 3.5 ? 0.6 : 1) * (b === me ? FLASH.us : 1) * (useAiPlans.getState().plans[a]?.foe === b ? 2.5 : 1) / (1 + 2 * (S().had[pairKey(a, b)] ?? 0)) });
    }
  }
  return out;
}
const peopleIn = (n: string): number => getNationStat(n)?.population ?? 0;
const RIVALS_OF = (a: string): string[] => ACTING_POWERS.filter((b) => b !== a && isRival(a, b));
const draw = <T extends { w: number }>(l: readonly T[], k: number): T | undefined => { let x = k * l.reduce((t, y) => t + y.w, 0); for (const y of l) { x -= y.w; if (x <= 0) return y; } return l.at(-1); };
/** Something happens between `a` and `b` now. */
export function strikeSpark(a: string, b: string, h: number, only?: FlashKind): Flash | null {
  const c = draw(between(a, b).filter((x) => !only || x.kind === only), luck(a, b, 'what', S().past)); if (!c) return null;
  const def = FLASHES[c.kind], fill = (s: string) => s.replace(/\{a\}/g, nm(a)).replace(/\{b\}/g, nm(b)).replace(/\{place\}/g, place(c.pid)).replace(/\{people\}/g, `the ${c.people} people`).replace(/\{good\}/g, c.good ?? ''), me = playerActor(), why = fill(def.why);
  const f: Flash = { by: a, them: b, kind: c.kind, pid: c.pid, at: h, ...(luck(a, b, 'talks', S().past) < FLASH.talks ? { talks: h + 3 * WEEK } : {}) };
  useFlashpoints.setState((s) => ({ list: [...s.list, f], past: s.past + 1, had: { ...s.had, [pairKey(a, b)]: (s.had[pairKey(a, b)] ?? 0) + 1 } }));
  D().addCasusBelli(a, b, why, def.ground); D().applyDelta(a, b, FLASH.sours); D().applyDelta(b, a, FLASH.sours / 2);
  stir(a, b, 3, why, true); const q = quarrelOf(a, b); if (q) setQuarrel(a, b, { ...q, aim: true });
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DIPLOMATIC', severity: b === me ? 'CRITICAL' : borderingNations(me ?? '').has(a) || borderingNations(me ?? '').has(b) ? 'HIGH' : 'MEDIUM', headline: fill(def.title), detail: `${fill(def.says)} ${b === me ? 'It calls up its reserves. Talk to it now, or be ready.' : 'Both call up their reserves.'}`, pid: c.pid, about: [a, b] });
  return f;
}
/** They step back: by themselves, or because somebody sat between them. */
export function coolDown(a: string, b: string, h: number, by?: string): void {
  const f = flashOf(a, b); if (!f) return; useFlashpoints.setState((s) => ({ list: s.list.filter((x) => x !== f) }));
  if (D().wars[pairKey(a, b)]) return; D().dropCasusBelli(f.by, f.them); D().applyDelta(f.by, f.them, -FLASH.sours / 2); ease(a, b, true);
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DIPLOMATIC', severity: 'LOW', headline: `${nm(f.by)} and ${nm(f.them)} step back`, detail: `${by ? `${by} sat between them for two nights.` : 'Their foreign ministers met halfway.'} Both armies go home.`, pid: f.pid, about: [f.by, f.them] });
}
/** Once a turn. */
export function flashWeek(h: number): void {
  const s = S(), wk = Math.floor(h / WEEK + 1e-6), between2 = (r: readonly [number, number] | readonly number[], k: string) => Math.round(r[0] + luck(k, s.past) * (r[1] - r[0])) * WEEK; if (s.week >= wk) return;
  if (s.next < 0) { useFlashpoints.setState({ week: wk, next: h + between2(FLASH.first, 'first') }); return; }
  useFlashpoints.setState({ week: wk });
  for (const f of s.list) if (f.talks !== undefined && h >= f.talks && !D().wars[pairKey(f.by, f.them)]) coolDown(f.by, f.them, h); else if (h > f.at + FLASH.holds * WEEK) useFlashpoints.setState((x) => ({ list: x.list.filter((y) => y !== f) }));
  if (h < s.next || Object.keys(D().wars).length >= FLASH.wars) return;
  const p = draw(pairs(), luck('who', wk)); if (!p) { useFlashpoints.setState({ next: h + 4 * WEEK }); return; }
  strikeSpark(p.a, p.b, h); useFlashpoints.setState({ next: h + between2(FLASH.every, 'every') });
}
