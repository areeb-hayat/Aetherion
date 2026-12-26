/** Landmarks and natural wonders at work: who has them, what they bring in, and the standing they give and take (table: config/landmarks). */
import { tradeKeptOf } from '@/sim/tradeChannel';
import { LANDMARK_GIVES, LANDMARK_MOST, LANDMARK_PRESTIGE, LANDMARKS, WONDERS, WONDER_GIVES, isOurs, landmarksIn, type Landmark, type Wonder } from '@/config/landmarks';
import { hotTurns } from '@/sim/nuclearChannel';
import { stoppedBySiege } from '@/sim/siegeChannel';
import { provinceGdp } from '@/sim/economy';
import { zoneProvince } from '@/config/zones';
import { zonesOf } from '@/sim/zones';
import { gameDate } from '@/lib/format';
import { controllerOf } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { gainPrestige, losePrestige } from '@/store/prestige';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { takenShare, zoneHolder } from '@/store/zoneHold';

const world = () => useWorldStore.getState().provinces, hours = () => useSimStore.getState().gameHours;
/** The zone of the city a landmark belongs to. */
const cityOf = new Map<Landmark, number | null>();
export function landmarkZone(l: Landmark): number | null {
  let z = cityOf.get(l);
  if (z === undefined) { const all = zonesOf(l.pid); if (!all.length) return null; cityOf.set(l, (z = (all.find((q) => q.g.includes('urban') && q.n === l.city) ?? all.reduce((a, b) => (b.a < a.a ? b : a))).id)); }
  return z;
}

export interface Gives { /** Whoever has it. */ holder: string; /** $ a year: visitors and trade, and what it adds to output. */ trade: number; output: number; living: number; trust: number; /** Unrest it takes off its province. */ calm: number; /** Why it gives nothing today. */ shut: string | null; /** It is held as occupied ground, and gives less. */ taken: boolean }
const SHUT: Omit<Gives, 'holder' | 'shut' | 'taken'> = { trade: 0, output: 0, living: 0, trust: 0, calm: 0 };
const shutOn = (pid: number, zone: number | null): string | null => (zone !== null && hotTurns(pid, zone, hours()) > 0 ? 'A nuclear weapon fell here' : stoppedBySiege(pid, zone ?? undefined) ? 'Nobody visits a city under siege' : null);

/** Visitors come the way goods do: a blockade, sanctions or a war keep the same share of them away. */
const come = (g: Gives): Gives => ({ ...g, trade: g.trade * tradeKeptOf(g.holder) });
export const landmarkGives = (l: Landmark): Gives => come(allOf(l));
export const wonderGives = (w: Wonder): Gives => come(allOfWonder(w));
function allOf(l: Landmark): Gives {
  const p = world().get(l.pid), holder = controllerOf(l.pid), shut = shutOn(l.pid, landmarkZone(l)), taken = p?.nationId !== holder;
  if (!p || shut) return { ...SHUT, holder, shut, taken };
  const g = LANDMARK_GIVES[l.kind], share = takenShare(l.pid, holder), out = provinceGdp(p.nationId ?? holder, p.data.population, p.data.economy.resourceOutput, 1);
  return { holder, shut, taken, trade: out * g.trade * share, output: out * g.output * share, living: g.living * share, trust: g.trust * share, calm: g.calm };
}
function allOfWonder(w: Wonder): Gives {
  const pid = zoneProvince(w.zone), holder = zoneHolder(w.zone), shut = shutOn(pid, w.zone), taken = world().get(pid)?.nationId !== holder;
  if (shut) return { ...SHUT, holder, shut, taken };
  const share = takenShare(pid, holder);
  return { holder, shut, taken, trade: w.pays * share, output: 0, living: WONDER_GIVES.living * share, trust: WONDER_GIVES.trust * share, calm: 0 };
}

/** Everything they give today, by the country that has them; `visitors` as if all of them could come (the books take off what a blockade keeps away). */
export function landmarkEffects(each?: (holder: string, pid: number, visitors: number, output: number) => void): Map<string, { visitors: number; output: number; living: number; legitimacy: number }> {
  const by = new Map<string, { visitors: number; output: number; living: number; legitimacy: number }>();
  const add = (g: Gives, pid: number) => { if (g.shut || !g.holder) return; each?.(g.holder, pid, g.trade, g.output); let e = by.get(g.holder); if (!e) by.set(g.holder, (e = { visitors: 0, output: 0, living: 0, legitimacy: 0 })); e.visitors += g.trade; e.output += g.output; e.living += g.living; e.legitimacy += g.trust; };
  for (const l of LANDMARKS) add(allOf(l), l.pid);
  for (const w of WONDERS) add(allOfWonder(w), zoneProvince(w.zone));
  for (const e of by.values()) { e.living = Math.min(LANDMARK_MOST.living, e.living); e.legitimacy = Math.min(LANDMARK_MOST.trust, e.legitimacy); }
  return by;
}
/** Unrest the landmarks of a province take off it: people are quieter beside what they are proud of, whoever governs. */
export function landmarkCalm(pid: number): number { let n = 0; for (const l of landmarksIn(pid)) if (!shutOn(pid, landmarkZone(l))) n += LANDMARK_GIVES[l.kind].calm; return n; }
/** The landmarks and wonders a country has now. */
export const heldBy = (nation: string): { landmarks: Landmark[]; wonders: Wonder[] } => ({ landmarks: LANDMARKS.filter((l) => controllerOf(l.pid) === nation), wonders: WONDERS.filter((w) => zoneHolder(w.zone) === nation) });

/** What the player had when last looked at: nothing is won or lost by loading a game. */
let had: { nation: string; at: number; names: Map<string, number> } | null = null;
const lostOnce = new Set<string>();
export const forgetLandmarks = () => { had = null; lostOnce.clear(); };
/** Once a day: one that changed hands is news, and moves our standing. */
export function watchLandmarks(): void {
  const me = playerActor(), t = hours();
  if (!me) { had = null; return; }
  const mine = heldBy(me), names = new Map<string, number>([...mine.landmarks.map((l): [string, number] => [l.name, l.pid]), ...mine.wonders.map((w): [string, number] => [w.name, zoneProvince(w.zone)])]), old = had;
  had = { nation: me, at: t, names };
  if (!old || old.nation !== me || t < old.at || t - old.at > 24 * 15) return;
  const say = (severity: 'INFO' | 'HIGH', headline: string, detail: string, pid: number) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(t), category: 'MILITARY', severity, headline, detail, pid });
  const built = new Set(mine.landmarks.filter(isOurs).map((l) => l.name)); // what we built ourselves is no prize, and has its own news
  for (const [n, pid] of names) if (!old.names.has(n) && !(built.has(n) && !lostOnce.has(n))) { gainPrestige(LANDMARK_PRESTIGE.take, `hold ${n}`); say('INFO', `${n} is in our hands`, 'What its visitors spend comes to us now, and the world has noticed.', pid); }
  for (const [n, pid] of old.names) if (!names.has(n)) { lostOnce.add(n); losePrestige(LANDMARK_PRESTIGE.lose, `lost ${n}`); say('HIGH', `We have lost ${n}`, 'What it brought in goes to whoever holds it now.', pid); }
}
