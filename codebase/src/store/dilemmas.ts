/**
 * I2: DILEMMAS. Timed choices raised by a named minister, general or spy chief
 * (the P-021 people) with 2-4 options, plain-words trade-offs, a deadline and a
 * default that applies if the player lets it lapse. AI nations draw and decide
 * their own by the same templates (a hash of the minister's temperament). The
 * consequences land in the real systems: treasury, unrest, opinion, security,
 * reputation, people, and the chronicle. Persisted: aetherion-dilemmas v1.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { META } from '@/config/meta';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useTimeline } from '@/store/timeline';
import { useNotificationStore } from '@/store/notificationStore';
import { usePeopleStore, holderOf } from '@/store/peopleStore';
import { useSecurity, securityView, crackdown } from '@/store/security';
import { refugeesOf } from '@/store/refugees';
import { adjust } from '@/store/reputation';
import { coupView } from '@/store/coups';
import { pushUnrest } from '@/store/emblemStore';
import { liveFoodShock } from '@/sim/trade';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { unit } from '@/sim/people';
import { spendTreasury } from '@/engine/engineSingleton';
import { getNationStat } from '@/features/menu/nationStats';
import { gameDate } from '@/lib/format';
import type { SlotId } from '@/config/people';

const D = META.dilemmas;
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const gdp = (n: string) => { const s = getNationStat(n); return s ? s.population * s.gdpPerCapita : 0; };

interface Fx { treasury?: number; unrest?: number; rep?: number; opinion?: [string, number][]; crack?: boolean; sack?: SlotId }
interface Opt { id: string; label: string; says: string; fx: (n: string, ctx: Ctx) => Fx }
interface Ctx { other?: string }
interface Tpl { id: string; slot: SlotId; title: (n: string, c: Ctx) => string; body: (n: string, c: Ctx) => string; when: (n: string, h: number) => Ctx | null; options: Opt[]; default: string; ai: (temper: number) => string }
const pct = (n: string, x: number) => gdp(n) * x;

const TEMPLATES: Tpl[] = [
  { id: 'coup-rumour', slot: 'interior', title: () => 'Whispers in the barracks', body: (n) => `Officers are meeting in secret. ${coupView(n).leader?.name ?? 'A general'} is named.`,
    when: (n) => (coupView(n).pressure > 0.35 ? {} : null), default: 'watch', ai: (t) => (t > 0.6 ? 'purge' : t > 0.3 ? 'pay' : 'watch'),
    options: [
      { id: 'purge', label: 'Purge the officer corps', says: 'Removes the plotters and scares the rest, but the army and the public resent it: unrest up, reputation down.', fx: () => ({ unrest: 3, rep: -3, sack: 'chief' }) },
      { id: 'pay', label: 'Raise army pay', says: 'Buys loyalty at a price in the budget; no political cost.', fx: (n) => ({ treasury: pct(n, 0.0015) }) },
      { id: 'watch', label: 'Watch and wait', says: 'Costs nothing now. If the plot ripens you may be warned too late.', fx: () => ({}) }] },
  { id: 'terror-cell', slot: 'intel', title: () => 'A cell is found', body: (n) => `The services have traced a terror cell in ${nm(n)} (threat ${Math.round(securityView(n).threat)}/100).`,
    when: (n) => (securityView(n).threat > 12 ? {} : null), default: 'watch', ai: (t) => (t > 0.5 ? 'raid' : 'watch'),
    options: [
      { id: 'raid', label: 'Raid it now', says: 'Cuts the group down at once. Mass arrests stir resentment in a free society.', fx: () => ({ crack: true, unrest: 1 }) },
      { id: 'watch', label: 'Keep watching', says: 'Learn more and catch the network, but an attack may land first.', fx: () => ({}) }] },
  { id: 'spy-offer', slot: 'spyChief', title: () => 'An operation is on offer', body: (_n, c) => `Our spy chief can hurt ${nm(c.other!)}: a quiet operation to sow unrest there.`,
    when: (n) => { const d = useDiplomacyStore.getState(); const x = ACTING_POWERS.find((o) => o !== n && d.opinionOf(n, o) < -35); return x ? { other: x } : null; }, default: 'decline', ai: (t) => (t > 0.5 ? 'go' : 'decline'),
    options: [
      { id: 'go', label: 'Authorise it', says: 'Hurts them and costs money. If it is traced, relations sour badly.', fx: (n, c) => ({ treasury: pct(n, 0.0004), opinion: [[c.other!, -8]], rep: -1 }) },
      { id: 'decline', label: 'Decline', says: 'No risk, no gain.', fx: () => ({}) }] },
  { id: 'refugees', slot: 'interior', title: () => 'Refugees at the border', body: (n) => `${Math.round(refugeesOf(n).hosted / 1000)}k people sheltering here are asking for more room.`,
    when: (n) => (refugeesOf(n).hosted > 100_000 ? {} : null), default: 'open', ai: (t) => (t > 0.55 ? 'close' : 'open'),
    options: [
      { id: 'open', label: 'Keep the border open', says: 'The world sees us as humane. Camps strain the budget and local patience.', fx: (n) => ({ treasury: pct(n, 0.0003), unrest: 1, rep: 3 }) },
      { id: 'close', label: 'Close the border', says: 'Saves money and calms the locals; the world calls it cruel.', fx: () => ({ rep: -4 }) }] },
  { id: 'hunger', slot: 'finance', title: () => 'Bread is short', body: (n) => `Food imports are down ${Math.round(liveFoodShock(n) * 100)}%. The finance minister wants a plan.`,
    when: (n) => (liveFoodShock(n) > 0.04 ? {} : null), default: 'ration', ai: (t) => (t > 0.5 ? 'ration' : 'subsidy'),
    options: [
      { id: 'subsidy', label: 'Subsidise imports', says: 'Keeps bellies full at a heavy price.', fx: (n) => ({ treasury: pct(n, 0.0012) }) },
      { id: 'ration', label: 'Ration food', says: 'Cheap, and angry queues build.', fx: () => ({ unrest: 2 }) }] },
  { id: 'scandal', slot: 'foreign', title: () => 'A minister is caught out', body: (n) => `${holderOf(n, 'foreign').name} is accused of taking bribes.`,
    when: (n, h) => (unit(n, Math.floor(h / 720), 'scandal') < 0.4 ? {} : null), default: 'shield', ai: (t) => (t > 0.5 ? 'sack' : 'shield'),
    options: [
      { id: 'sack', label: 'Dismiss them', says: 'Clean hands; a replacement takes time to settle in.', fx: () => ({ sack: 'foreign', rep: 1 }) },
      { id: 'shield', label: 'Shield them', says: 'Loyalty rewarded; the press and the street smell a cover-up.', fx: () => ({ unrest: 1.5, rep: -2 }) }] },
  { id: 'aid-strings', slot: 'foreign', title: () => 'Aid with strings', body: (_n, c) => `${nm(c.other!)} offers money, and wants us to lean its way.`,
    when: (n) => { const d = useDiplomacyStore.getState(); const x = ACTING_POWERS.find((o) => o !== n && d.opinionOf(n, o) > 25); return x ? { other: x } : null; }, default: 'refuse', ai: (t) => (t > 0.4 ? 'accept' : 'refuse'),
    options: [
      { id: 'accept', label: 'Accept', says: 'A windfall now and a patron who expects favours; rivals take note.', fx: (n, c) => ({ treasury: -pct(n, 0.0015), opinion: [[c.other!, 6]], rep: -1 }) },
      { id: 'refuse', label: 'Refuse politely', says: 'Independence kept; the donor is cooler.', fx: (_n, c) => ({ opinion: [[c.other!, -2]], rep: 1 }) }] },
];

export interface Dilemma { id: string; tpl: string; nation: string; slot: SlotId; raisedBy: string; raisedByRole: string; title: string; body: string; options: { id: string; label: string; says: string }[]; at: number; deadline: number; default: string; ctx: Ctx; state: 'open' | 'decided'; chosen?: string; byDefault?: boolean; result?: string }
interface State { list: Dilemma[]; seq: number; lastMonth: number; tick: (h: number) => void; reset: () => void }

function apply(n: string, o: Opt, ctx: Ctx, h: number, title = ''): string {
  const fx = o.fx(n, ctx), me = playerActor(), parts: string[] = [];
  if (fx.treasury && n === me) { spendTreasury(fx.treasury); parts.push(`${fx.treasury > 0 ? 'Paid' : 'Received'} $${Math.abs(fx.treasury / 1e6).toFixed(0)}m`); }
  if (fx.unrest) { pushUnrest(n, fx.unrest); parts.push('Unrest rose'); }
  if (fx.rep) { adjust(n, null, fx.rep, title ? `${title.replace(/[.?!]+$/, '')}: chose to ${o.label.charAt(0).toLowerCase()}${o.label.slice(1)}` : o.label, h); parts.push(`Reputation ${fx.rep > 0 ? '+' : ''}${fx.rep}`); }
  for (const [x, dl] of fx.opinion ?? []) { useDiplomacyStore.getState().applyDelta(x, n, dl); parts.push(`${nm(x)} ${dl > 0 ? 'warmer' : 'colder'}`); }
  if (fx.crack) { const g = useSecurity.getState().groups.find((x) => x.nation === n && !x.crushed); if (g) { if (n === me) crackdown(g.id); else useSecurity.setState((s) => ({ groups: s.groups.map((x) => (x.id === g.id ? { ...x, strength: Math.max(0, x.strength - 25) } : x)) })); parts.push(`${g.name} hit hard`); } }
  if (fx.sack) { usePeopleStore.getState().vacate(n, fx.sack, 'dismissed', h); parts.push('Official dismissed'); }
  return parts.join('; ') || 'Nothing changed';
}

export const useDilemmas = create<State>()(
  persist(
    (set, get) => ({
      list: [], seq: 0, lastMonth: 0,
      reset: () => set({ list: [], seq: 0, lastMonth: 0 }),
      tick: (h) => {
        const now = Math.floor(h / 720);
        const me = playerActor();
        let list = [...get().list]; let seq = get().seq;
        // lapse: the default applies
        list = list.map((d) => {
          if (d.state !== 'open' || h < d.deadline) return d;
          const o = TEMPLATES.find((t) => t.id === d.tpl)!.options.find((x) => x.id === d.default)!;
          return { ...d, state: 'decided', chosen: d.default, byDefault: true, result: apply(d.nation, o, d.ctx, h, d.title) };
        });
        if (now > get().lastMonth) {
          for (const n of [...new Set([...ACTING_POWERS, ...(me ? [me] : [])])].sort()) {
            if (n === me && list.filter((d) => d.state === 'open' && d.nation === me).length >= D.maxOpen) continue;
            if (unit(n, now, 'dilemma') > D.monthlyChance * (n === me ? 1 : 0.3)) continue;
            const tpl = TEMPLATES[Math.floor(unit(n, now, 'tpl') * TEMPLATES.length)];
            if (list.some((d) => d.nation === n && d.tpl === tpl.id && d.state === 'open')) continue;
            const ctx = tpl.when(n, h); if (!ctx) continue;
            const who = holderOf(n, tpl.slot);
            seq++;
            const d: Dilemma = { id: `D${seq}`, tpl: tpl.id, nation: n, slot: tpl.slot, raisedBy: who.name, raisedByRole: who.role.label, title: tpl.title(n, ctx), body: tpl.body(n, ctx), options: tpl.options.map((o) => ({ id: o.id, label: o.label, says: o.says })), at: h, deadline: h + D.deadlineDays * 24, default: tpl.default, ctx, state: 'open' };
            if (n === me) { list.push(d); useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DOMESTIC', severity: 'MEDIUM', headline: `${d.raisedByRole}: ${d.title}`, detail: d.body }); }
            else {
              const pick = tpl.options.find((o) => o.id === tpl.ai(who.stats.ruthlessness * 0.6 + (1 - who.stats.competence) * 0.4 + (unit(n, now, 'mood') - 0.5) * 0.3)) ?? tpl.options[0];
              list.push({ ...d, state: 'decided', chosen: pick.id, result: apply(n, pick, ctx, h, d.title) });
              useTimeline.getState().record({ at: h, name: `${nm(n)}: ${d.title}`, category: 'politics', nations: [n], importance: 1, summary: `${nm(n)} chooses: ${pick.label}.`, detail: `${d.body} ${d.raisedBy} advised. They chose "${pick.label}".`, links: [] });
            }
          }
        }
        list = [...list.filter((d) => d.state === 'open'), ...list.filter((d) => d.state === 'decided').slice(-D.keep)];
        set({ list, seq, lastMonth: Math.max(now, get().lastMonth) });
      },
    }),
    { name: 'aetherion-dilemmas', version: 1, storage: deferredStorage(), partialize: (s) => ({ list: s.list, seq: s.seq, lastMonth: s.lastMonth }) as never },
  ),
);

/** The player's open dilemmas, soonest deadline first. */
export function dilemmas(nation: string | null = playerActor()): (Dilemma & { daysLeft: number; defaultLabel: string })[] {
  const h = useSimStore.getState().gameHours;
  return useDilemmas.getState().list.filter((d) => d.nation === nation && d.state === 'open').sort((a, b) => a.deadline - b.deadline)
    .map((d) => ({ ...d, daysLeft: Math.max(0, Math.ceil((d.deadline - h) / 24)), defaultLabel: d.options.find((o) => o.id === d.default)?.label ?? d.default }));
}
export function choose(id: string, option: string): { ok: boolean; reason?: string; result?: string } {
  const me = playerActor(); const s = useDilemmas.getState();
  const d = s.list.find((x) => x.id === id);
  if (!d || d.nation !== me || d.state !== 'open') return { ok: false, reason: 'No such open dilemma' };
  const o = TEMPLATES.find((t) => t.id === d.tpl)!.options.find((x) => x.id === option);
  if (!o) return { ok: false, reason: 'No such option' };
  const h = useSimStore.getState().gameHours;
  const result = apply(d.nation, o, d.ctx, h, d.title);
  useDilemmas.setState({ list: s.list.map((x) => (x.id === id ? { ...x, state: 'decided', chosen: option, result } : x)) });
  useTimeline.getState().record({ at: h, name: `${d.title}`, category: 'politics', nations: [d.nation], importance: 1, summary: `We chose: ${o.label}.`, detail: `${d.body} ${d.raisedBy} advised. ${result}.`, links: [] });
  return { ok: true, result };
}
