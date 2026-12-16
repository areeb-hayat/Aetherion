/**
 * I4 LEGACY and I5 NEWSPAPER. Both read the real state and the chronicle; the
 * only thing persisted is the baseline each reign starts from.
 * legacyView(nation): six components 0..100 with plain-words drivers, a total,
 * and an end-of-reign summary from the timeline.
 * newspaper(region): a monthly digest, headlines generated from real chronicle
 * entries and slanted by how the region's source nation sees the player.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { META } from '@/config/meta';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useTimeline, timeline, type TimelineEntry } from '@/store/timeline';
import { securityView } from '@/store/security';
import { reputationOf } from '@/store/reputation';
import { refugeesOf } from '@/store/refugees';
import { coupView } from '@/store/coups';
import { devIndex } from '@/config/economy';
import { perCapitaFor } from '@/sim/economy';
import { liveFoodShock } from '@/sim/trade';
import { unit } from '@/sim/people';

const L = META.legacy.weights;
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const c100 = (x: number) => Math.round(Math.max(0, Math.min(100, Number.isFinite(x) ? x : 0)));
interface Base { at: number; provinces: number }
interface LegacyState { base: Record<string, Base>; reset: () => void }
export const useLegacy = create<LegacyState>()(
  persist((set): LegacyState => ({ base: {}, reset: () => set({ base: {} }) }), { name: 'aetherion-legacy', version: 1, storage: deferredStorage(), partialize: (s) => ({ base: s.base }) as never }),
);

export interface LegacyComponent { id: keyof typeof L; label: string; score: number; says: string }
export interface LegacyView { nation: string; total: number; components: LegacyComponent[]; reignYears: number; summary: string[]; highlights: { id: string; name: string; date: string; importance: number }[]; wars: { won: number; lost: number } }

export function legacyView(nation: string): LegacyView {
  const h = useSimStore.getState().gameHours;
  let base = useLegacy.getState().base[nation];
  if (!base) { base = { at: h, provinces: provincesOf(nation).length }; useLegacy.setState((s) => ({ base: { ...s.base, [nation]: base! } })); }
  const dev = devIndex(perCapitaFor(nation));
  const food = liveFoodShock(nation), ref = refugeesOf(nation), sec = securityView(nation);
  const d = useDiplomacyStore.getState();
  const wars = Object.keys(d.wars).filter((k) => k.split('|').includes(nation)).length;
  const watchers = ['USA', 'CHN', 'RUS', 'GBR', 'FRA', 'DEU'].filter((x) => x !== nation);
  const opinion = watchers.reduce((t, x) => t + d.opinionOf(x, nation), 0) / Math.max(1, watchers.length);
  const rep = reputationOf(nation).global;
  const now = provincesOf(nation).length;
  const pressure = coupView(nation).pressure;
  const comps: LegacyComponent[] = [
    { id: 'prosperity', label: 'Prosperity', score: c100(dev * 100), says: `Development stands at ${Math.round(dev * 100)} on the index.` },
    { id: 'living', label: 'Living standard', score: c100(dev * 80 + 20 - food * 200 - ref.suffering * 0.4), says: food > 0.04 ? 'Hunger drags the standard of living down.' : ref.suffering > 20 ? 'War has made life hard for civilians.' : 'People are fed and civil life holds.' },
    { id: 'security', label: 'Security', score: c100(100 - sec.threat - wars * 15), says: wars ? `${wars} war${wars > 1 ? 's' : ''} on our hands.` : sec.threat > 20 ? 'Terror is a live danger.' : 'Borders and streets are quiet.' },
    { id: 'standing', label: 'Standing in the world', score: c100(50 + opinion * 0.4 + rep * 0.4), says: `Powers think ${opinion > 10 ? 'well' : opinion < -10 ? 'poorly' : 'little'} of us; our word is ${reputationOf(nation).word}.` },
    { id: 'expansion', label: 'Expansion', score: c100(50 + ((now / Math.max(1, base.provinces)) - 1) * 400), says: now > base.provinces ? `Gained ${now - base.provinces} districts.` : now < base.provinces ? `Lost ${base.provinces - now} districts.` : 'Borders unchanged.' },
    { id: 'stability', label: 'Stability', score: c100(100 - pressure * 100 - sec.threat * 0.3), says: pressure > 0.4 ? 'The regime is under pressure.' : 'The regime is steady.' },
  ];
  const total = c100(comps.reduce((t, c) => t + c.score * L[c.id], 0));
  const mine = timeline({ nation, limit: 400 }).entries;
  const big = mine.filter((e) => e.importance >= 2 && e.at >= base.at).slice(0, 6);
  const wRec = mine.filter((e) => e.record?.kind === 'war' && (e.record as { resolution?: string }).resolution);
  let won = 0, lost = 0;
  for (const e of wRec) { const r = e.record as { attacker: string; defender: string; front: number }; const winner = r.front >= 0 ? r.attacker : r.defender; if (Math.abs(r.front) >= 30) { if (winner === nation) won++; else lost++; } }
  const years = (h - base.at) / 8766;
  return { nation, total, components: comps, reignYears: years, wars: { won, lost }, highlights: big.map((e) => ({ id: e.id, name: e.name, date: e.date, importance: e.importance })),
    summary: [`${nm(nation)} ${years < 0.1 ? 'at the start of the reign' : years < 1 ? `after ${Math.max(1, Math.round(years * 12))} month${Math.round(years * 12) === 1 ? '' : 's'}` : `over ${years.toFixed(1)} years`}: legacy ${total}/100.`, `Strongest: ${[...comps].sort((a, b) => b.score - a.score)[0].label}. Weakest: ${[...comps].sort((a, b) => a.score - b.score)[0].label}.`, `${won} wars won, ${lost} lost; ${big.length} defining events.`] };
}

/* -- newspaper --------------------------------------------------------------- */
export interface Headline { headline: string; standfirst: string; source: string; sourceName: string; tone: 'friendly' | 'neutral' | 'hostile'; entryId: string; at: number }
export interface Issue { region: string; label: string; source: string; tone: Headline['tone']; month: number; headlines: Headline[] }
const toneOf = (source: string, player: string | null): Headline['tone'] => { if (!player || source === player) return 'friendly'; const o = useDiplomacyStore.getState().opinionOf(source, player); return o <= META.newspaper.hostileBelow ? 'hostile' : o >= META.newspaper.friendlyAbove ? 'friendly' : 'neutral'; };
function line(e: TimelineEntry, tone: Headline['tone'], player: string | null): [string, string] {
  const ours = !!player && e.nations.includes(player);
  const about = ours ? nm(player!) : nm(e.nations[0]);
  const r = e.record?.kind;
  if (r === 'battle') return tone === 'hostile' && ours ? [`${e.name}: ${about} bloodied`, e.summary] : [e.name, e.summary];
  if (r === 'war') return e.summary.includes('goes to war') ? [tone === 'hostile' && ours ? `${about} plunges region into war` : `${nm(e.nations[0])} and ${nm(e.nations[1])} at war`, e.summary] : [`${e.name} ends`, e.summary];
  if (r === 'treaty') return [tone === 'hostile' && ours ? `${about} signs a deal behind closed doors` : e.name, e.summary];
  if (e.category === 'politics') return [e.name, e.summary];
  return [e.name, e.summary];
}
export function newspaper(region?: string, opts: { limit?: number } = {}): Issue[] {
  const player = playerActor();
  const h = useSimStore.getState().gameHours;
  const recent = timeline({ from: h - META.newspaper.windowDays * 24, limit: 100 }).entries.filter((e) => e.importance >= 1).sort((a, b) => b.importance - a.importance || b.at - a.at);
  return META.newspaper.regions.filter((r) => !region || r.id === region).map((r) => {
    const tone = toneOf(r.source, player);
    const picks = recent.filter((e) => e.nations.length && (e.importance >= 2 || unit(r.id, e.id) < 0.5)).slice(0, opts.limit ?? META.newspaper.perIssue);
    return { region: r.id, label: r.label, source: r.source, tone, month: Math.floor(h / 720), headlines: picks.map((e) => { const [headline, standfirst] = line(e, tone, player); return { headline, standfirst, source: r.source, sourceName: nm(r.source), tone, entryId: e.id, at: e.at }; }) };
  });
}
void useTimeline; void useWorldStore;
