/**
 * What a country can do with its trade (slice S8; war spec 7 and 20.3): aim sanctions, stop selling arms and technology, shut a border, make a neighbour
 * stop the smugglers, and send its own. Each says what it would cost before it is done, and why it cannot be. The acts between countries go through the
 * diplomacy store like every other (statecraft hands them on here); what they are allowed to do is decided here and nowhere else.
 */
import { VERBS } from '@/config/diplomacyDictionary';
import { TRADE_MODEL } from '@/config/trade';
import { LANES, PRESSURE, SECTOR_ORDER, SECTORS, SMUGGLE, type Sector } from '@/config/tradeRules';
import { TURN_DAYS } from '@/config/stockpiles';
import { turnWord } from '@/lib/turnText';
import { gameDate } from '@/lib/format';
import { dirKey, pairKey, SANCTION_OPINION } from '@/sim/diplomacy';
import { fearOf } from '@/sim/fearChannel';
import { dependencyOn, flowShare, TRADE_CATEGORIES } from '@/sim/trade';
import { tradeView } from '@/sim/tradeView';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { borderNations } from '@/store/borders';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { doorsOf, hunterOf, leakNow, tradeBooks } from '@/store/tradeTurn';
import { coastOf } from '@/store/tradeLanes';
import { borderClosed, sanctionedSectors, setTrade, T, weightOfSectors } from '@/store/tradeState';
import { useWorldStore } from '@/store/worldStore';
import type { Severity } from '@/types';

export type Said = { ok: true; says: string } | { ok: false; reason: string };
const D = () => useDiplomacyStore.getState();
const hours = () => useSimStore.getState().gameHours;
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const TURN_H = TURN_DAYS * 24;
const turns = (n: number) => turnWord(n * TURN_DAYS);
const G = TRADE_MODEL.gravity;
/** A share in words: small ones are small, not nothing. */
export const shareWord = (x: number): string => (x <= 0 ? 'nothing' : x < 0.01 ? 'under 1%' : `${Math.round(x * 100)}%`);
const news = (severity: Severity, headline: string, detail: string) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(hours()), category: 'DIPLOMATIC', severity, headline, detail });

/* ---- what it would do, before it is done ------------------------------------------------------------------------------------- */

const agreement = (a: string, b: string) => (D().treaties[pairKey(a, b)] ?? []).includes('TRADE');
/** Share of each side's trade that stops if `barrier` of it is left in these goods. */
export function wouldLose(actor: string, them: string, sectors: readonly Sector[], barrier: number): { them: number; us: number } {
  const view = tradeView(), goods = sectors.map((s) => SECTORS[s].category).filter((c) => c !== undefined);
  return { them: flowShare(them, actor, goods, view) * (1 - barrier), us: flowShare(actor, them, goods, view) * (1 - barrier) };
}
const losses = (l: { them: number; us: number }) => `They lose ${shareWord(l.them)} of all their trade, we lose ${shareWord(l.us)} of ours`;
/** What an act of trade costs and risks, in words, or null for any other act. */
export function tradeVerbNote(actor: string, them: string, verb: string): string | null {
  switch (verb) {
    case 'sanctions': return `${losses(wouldLose(actor, them, SECTOR_ORDER, G.sanctionBarrier))}. Loans and holdings between us freeze.`;
    case 'embargo': return `${losses(wouldLose(actor, them, SECTOR_ORDER, G.embargoBarrier))}.${agreement(actor, them) ? ' It ends our trade agreement.' : ''}${dependencyOn(them, actor, tradeView()) >= PRESSURE.embargoGround ? ' They cannot do without us: it gives them a reason for war.' : ''}`;
    case 'export_controls': return `We sell them no arms, no parts and no technology. They are likely to put a duty of ${Math.round(PRESSURE.controlsAnswer * 100)}% on our goods.`;
    case 'close_border': return `No goods and no refugees cross. ${losses(wouldLose(actor, them, SECTOR_ORDER, actorCoast(actor, them)))}. It gives them a weak reason for war.`;
    case 'close_sky': return 'Their aircraft must fly round us. Trade by land and sea goes on.';
    case 'press_smugglers': { const l = helped(actor, them); return l.length ? `They let goods through to ${l.map(nm).join(' and ')}. If they give way, that stops for ${turns(SMUGGLE.press.turns)}.` : null; }
    default: return null;
  }
}
const actorCoast = (a: string, b: string): number => (tradeWaysOpen(a) && tradeWaysOpen(b) ? LANES.closed.bySea : LANES.closed.none);
const tradeWaysOpen = (n: string) => coastOf(n).length > 0;

/* ---- the acts between countries ------------------------------------------------------------------------------------------------- */

/** The countries whose trade `actor` stops, and which `door` lets goods through to all the same. */
export function helped(actor: string, door: string): string[] {
  const d = D(), h = hours(), out: string[] = [];
  const mine = new Set([...Object.entries(d.sanctions).filter(([k, l]) => l.length && k.startsWith(`${actor}>`)).map(([k]) => k.slice(actor.length + 1)), ...Object.keys(T().picture.open)]);
  for (const n of [...mine].sort()) if (n !== door && hunterOf(n)?.id === actor && doorsOf(n, actor, h).some((x) => x.id === door)) out.push(n);
  return out;
}
/** Would `door` give way to `actor` about `needy`? It listens to whoever it likes and fears more. */
const givesWay = (actor: string, door: string, needy: string): boolean => D().opinionOf(door, actor) + fearOf(door, actor) >= D().opinionOf(door, needy) + SMUGGLE.press.need;

export function tradeVerbBlock(actor: string, them: string, verb: string): string | null {
  const k = dirKey(actor, them), s = T();
  switch (verb) {
    case 'export_controls': return s.controls[k] ? 'We sell them no arms or technology already' : null;
    case 'lift_controls': return s.controls[k] ? null : 'We have no such ban on them';
    case 'close_border': return !borderNations(actor).has(them) ? 'We share no border' : s.borders[k] ? 'The border is closed already' : null;
    case 'open_border': return s.borders[k] ? null : s.borders[dirKey(them, actor)] ? 'It is they who closed it' : 'We have not closed it';
    case 'close_sky': return s.skies[k] ? 'Our sky is closed to them already' : null;
    case 'open_sky': return s.skies[k] ? null : 'We have not closed it';
    case 'press_smugglers': return helped(actor, them).length ? null : 'They help nobody round our sanctions or our blockades';
    default: return null;
  }
}
const drop = <V,>(r: Record<string, V>, k: string): Record<string, V> => { const o = { ...r }; delete o[k]; return o; };
/** What an act of trade does beyond regard, trust and fear. */
export function tradeVerbDone(actor: string, them: string, verb: string): void {
  const k = dirKey(actor, them);
  switch (verb) {
    case 'export_controls': {
      setTrade((s) => ({ controls: { ...s.controls, [k]: true } }));
      // a country that loses this answers with a duty, where it buys enough from us for one to be felt; the player answers for itself
      if (them !== playerActor() && D().tariffOn(them, actor) < PRESSURE.controlsAnswer && flowShare(them, actor, TRADE_CATEGORIES, tradeView()) >= TRADE_MODEL.tariff.retaliationFloor) D().setTariff(them, actor, PRESSURE.controlsAnswer);
      break;
    }
    case 'lift_controls': setTrade((s) => ({ controls: drop(s.controls, k) })); break;
    case 'close_border': setTrade((s) => ({ borders: { ...s.borders, [k]: true } })); break;
    case 'open_border': setTrade((s) => ({ borders: drop(s.borders, k) })); break;
    case 'close_sky': setTrade((s) => ({ skies: { ...s.skies, [k]: true } })); break;
    case 'open_sky': setTrade((s) => ({ skies: drop(s.skies, k) })); break;
    case 'lift_sanctions': if (T().sectors[k]) setTrade((s) => ({ sectors: drop(s.sectors, k) })); break;
    case 'press_smugglers': press(actor, them); break;
    default: return;
  }
}
function press(actor: string, door: string): void {
  const all = helped(actor, door), yes = all.filter((n) => givesWay(actor, door, n)), no = all.filter((n) => !yes.includes(n));
  if (yes.length) setTrade((s) => ({ doors: { ...s.doors, ...Object.fromEntries(yes.map((n) => [dirKey(n, door), hours() + SMUGGLE.press.turns * TURN_H])) } }));
  for (const n of yes) D().applyDelta(n, door, SMUGGLE.regard.door);
  if (actor === playerActor()) {
    if (yes.length) news('MEDIUM', `${nm(door)} stops the smugglers`, `Nothing goes through it to ${yes.map(nm).join(' and ')} for ${turns(SMUGGLE.press.turns)}.`);
    if (no.length) news('MEDIUM', `${nm(door)} will not stop the smugglers`, `It likes ${no.map(nm).join(' and ')} too well, and does not fear us enough.`);
  } else for (const n of yes) if (n === playerActor()) news('HIGH', `${nm(door)} shuts its door to our smugglers`, `${nm(actor)} asked it to. Nothing comes to us that way for ${turns(SMUGGLE.press.turns)}.`);
}

/** Why `a` may not put a duty on `b`, or raise the one it has. */
export function dutyBlock(a: string, b: string): string | null {
  if (agreement(a, b)) return `Our trade agreement with ${nm(b)} allows no duties`;
  const p = T().pledges[dirKey(a, b)];
  return p !== undefined && p > hours() ? `We promised ${nm(b)} no duties for another ${turnWord((p - hours()) / 24)}` : null;
}
/** A promise, made in a deal, to levy no duty for a while. */
export function pledgeDuty(a: string, b: string): void {
  D().setTariff(a, b, 0);
  setTrade((s) => ({ pledges: { ...s.pledges, [dirKey(a, b)]: hours() + PRESSURE.dutyTurns * TURN_H } }));
}

/* ---- sanctions with an aim -------------------------------------------------------------------------------------------------------- */

export interface AimView { sectors: { id: Sector; label: string; on: boolean; them: number; us: number }[]; regard: number; block: string | null; says: string }
/** Our sanctions on a country, sector by sector: what is on, what each would take from both sides, and what `want` would cost us in their eyes. */
export function aimView(them: string, want: readonly Sector[]): AimView {
  const us = playerActor()!, on = sanctionedSectors(us, them), w = weightOfSectors(want), was = weightOfSectors(on);
  // what the act itself does, and what sanctions do for as long as they stand
  const regard = Math.round(actRegard(was, w) + SANCTION_OPINION.SANCTIONS * (w - was));
  const l = wouldLose(us, them, want, G.sanctionBarrier), rest = (D().cooldowns[`${dirKey(us, them)}:sanctions`] ?? 0) - hours();
  const same = want.length === on.length && want.every((s) => on.includes(s));
  const block = same ? (on.length ? 'That is what our sanctions do now' : 'Pick what to aim at') : rest > 0 ? `We changed them lately: again in ${turnWord(rest / 24)}` : on.length ? null : (() => { const a = D().availability('sanctions', them); return a.ok ? null : a.reason ?? 'Not possible now'; })();
  return {
    sectors: SECTOR_ORDER.map((id) => { const x = wouldLose(us, them, [id], G.sanctionBarrier); return { id, label: SECTORS[id].label, on: on.includes(id), ...x }; }),
    regard, block,
    says: want.length ? `${losses(l)}.${want.includes('MONEY') ? ' Loans and holdings between us freeze.' : ''} They think ${Math.abs(regard)} points ${regard < 0 ? 'worse' : 'better'} of us.` : `Our sanctions on ${nm(them)} end. They think ${Math.abs(regard)} points better of us.`,
  };
}
const actRegard = (was: number, w: number): number => (w > was ? (VERBS.sanctions.regard ?? 0) * (w - was) : (VERBS.lift_sanctions.regard ?? 0) * (was - w));
/** Put sanctions on some goods, widen them, narrow them, or (nothing picked) lift them. */
export function aimSanctions(them: string, want: readonly Sector[]): Said {
  const us = playerActor();
  if (!us) return { ok: false, reason: 'No country' };
  const v = aimView(them, want), k = dirKey(us, them), on = sanctionedSectors(us, them), list = SECTOR_ORDER.filter((s) => want.includes(s));
  if (v.block) return { ok: false, reason: v.block };
  if (!list.length) { const r = D().act('lift_sanctions', them); return r.ok ? { ok: true, says: v.says } : { ok: false, reason: r.reason ?? 'Not possible now' }; }
  if (!on.length) {
    const r = D().act('sanctions', them, weightOfSectors(list));
    if (!r.ok) return { ok: false, reason: r.reason ?? 'Not possible now' };
  } else {
    D().applyDelta(them, us, actRegard(weightOfSectors(on), weightOfSectors(list)));
    useDiplomacyStore.setState((s) => ({ cooldowns: { ...s.cooldowns, [`${k}:sanctions`]: hours() + VERBS.sanctions.turns * TURN_H }, rev: s.rev + 1 }));
  }
  setTrade((s) => ({ sectors: list.length === SECTOR_ORDER.length ? drop(s.sectors, k) : { ...s.sectors, [k]: list } }));
  return { ok: true, says: v.says };
}

/** Another country puts sanctions on something: on what hurts them more than it hurts itself, or on everything if it is bold enough (S11). */
export function aimAs(actor: string, them: string, bold: boolean, worth: number): Sector[] {
  const hit = bold ? [...SECTOR_ORDER] : SECTOR_ORDER.filter((x) => { const l = wouldLose(actor, them, [x], G.sanctionBarrier); return l.them > worth * l.us; });
  const list = hit.length ? hit : [...SECTOR_ORDER];
  setTrade((s) => ({ sectors: list.length === SECTOR_ORDER.length ? drop(s.sectors, dirKey(actor, them)) : { ...s.sectors, [dirKey(actor, them)]: list } }));
  return list;
}

/* ---- our own smugglers -------------------------------------------------------------------------------------------------------------- */

export interface SmuggleView { needed: boolean; on: boolean; share: number; by: string | null; doors: { id: string; name: string; willing: number }[]; price: number; risk: string }
/** What gets round whatever stops our trade: how much, through whom, at what price and risk. */
export function smuggleView(n: string): SmuggleView {
  const by = hunterOf(n), h = hours();
  return {
    needed: !!by, on: !T().honest[n], share: leakNow(n, h), by: by?.id ?? null, price: SMUGGLE.price,
    doors: by ? doorsOf(n, by.id, h).map((d) => ({ id: d.id, name: nm(d.id), willing: d.willing })) : [],
    risk: `Smuggled goods cost ${Math.round(SMUGGLE.price * 100)}% more. A route that is found shuts for ${turns(SMUGGLE.shut)}, and the countries on both sides of it think less of us.`,
  };
}
export function letSmuggle(on: boolean): Said {
  const us = playerActor();
  if (!us) return { ok: false, reason: 'No country' };
  setTrade((s) => ({ honest: on ? (drop(s.honest, us) as Record<string, true>) : { ...s.honest, [us]: true } }));
  tradeBooks();
  return { ok: true, says: on ? 'Our traders may go round whatever stops them.' : 'We stop our smugglers from next turn: less gets in, and nobody can blame us.' };
}
export { borderClosed };
/** Does `a` buy so much from `b`, or did it before `b` stopped selling, that being cut off is a reason for war? */
export function dependsOn(a: string, b: string): boolean {
  const kept = (D().sanctions[dirKey(b, a)] ?? []).includes('EMBARGO') ? G.embargoBarrier : 1, now = dependencyOn(a, b, tradeView()), whole = now / kept;
  return whole / (whole + 1 - now) >= PRESSURE.embargoGround;
}
