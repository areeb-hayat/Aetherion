/**
 * HELP IN SOMEBODY ELSE'S WAR (docs/SPEC_DOMINATION.md 12.5): weapons out of our own store, money or advisers for one side, turn after turn. It costs little and helps really. Each turn it may be found out:
 * then the other side has a reason for war, its friends think less of us, and our name suffers. The other countries do the same, to each other and to us, and pay for it as we do.
 */
import { HELP, PROXY, type HelpKind } from '@/config/proxy';
import { gameDate, money } from '@/lib/format';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { learn, skillsFor } from '@/sim/competence';
import { isSovereign } from '@/sim/sovereignty';
import { unit } from '@/sim/people';
import { domainOfType } from '@/sim/units';
import { nationLedger } from '@/sim/nationLedger';
import { sideOf, type War } from '@/sim/war';
import { aiPay, aiReceive } from '@/store/aiTreasury';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { losePrestige } from '@/store/prestige';
import { useProxy, type Help } from '@/store/proxyState';
import { counterIntel } from '@/store/shadow';
import { useSimStore } from '@/store/simStore';
import { spendBag, stockOf } from '@/store/stockpiles';
import { spendTreasury } from '@/engine/engineSingleton';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

const D = () => useDiplomacyStore.getState(), nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id, now = () => useSimStore.getState().gameHours, me = () => playerActor() ?? '';
const tell = (severity: 'HIGH' | 'MEDIUM' | 'INFO', headline: string, detail: string) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'DIPLOMATIC', severity, headline, detail });
const put = (list: Help[]) => useProxy.setState((s) => ({ list, rev: s.rev + 1 }));

/** What a turn of it takes from the giver. */
export function helpCost(by: string, to: string, kind: HelpKind): { money: number; shells: number } {
  if (kind === 'money') return { money: Math.round(Math.min(PROXY.most, (nationLedger(to)?.gdp ?? 0) * PROXY.share) / 1e5) * 1e5, shells: 0 };
  return kind === 'advisers' ? { money: PROXY.officers, shells: 0 } : { money: 0, shells: Math.round(stockOf(by, 'AMMO') * PROXY.shells) };
}
/** The chance a turn that the other side finds out. */
export const helpRisk = (kind: HelpKind, foe: string): number => HELP[kind].risk * (0.5 + counterIntel(foe));
/** Why this country cannot help that side of that war. */
export function helpWhyNot(pk: string, to: string, kind: HelpKind, by = me()): string | null {
  const w = D().wars[pk]; if (!w) return 'That war is over'; if (to !== w.attacker && to !== w.defender) return 'They do not fight this war'; if (sideOf(w, by)) return 'We fight in this war ourselves';
  if (useProxy.getState().list.some((h) => h.by === by && h.pk === pk && h.to === to && h.kind === kind)) return 'It is on its way already';
  const foe = to === w.attacker ? w.defender : w.attacker; if (useProxy.getState().list.some((h) => h.by === by && h.pk === pk && h.to === foe)) return 'We help the other side';
  const c = helpCost(by, to, kind); if (kind === 'arms' && c.shells < 1) return 'We have no shells to spare'; if (by === me() && c.money > useSimStore.getState().treasury) return `It costs ${money(c.money)} a turn, more than we have`;
  if (D().opinionOf(to, by) < -40) return 'They take nothing from us: they trust us too little'; return null;
}
export function startHelp(pk: string, to: string, kind: HelpKind, by = me()): { ok: boolean; reason?: string } {
  const why = helpWhyNot(pk, to, kind, by), w = D().wars[pk]; if (why || !w) return { ok: false, reason: why ?? 'That war is over' };
  put([...useProxy.getState().list, { by, pk, to, foe: to === w.attacker ? w.defender : w.attacker, kind, since: now(), turns: 0, spent: 0 }]); return { ok: true };
}
export const stopHelp = (pk: string, to: string, kind: HelpKind, by = me()): void => put(useProxy.getState().list.filter((h) => !(h.by === by && h.pk === pk && h.to === to && h.kind === kind)));

/** One turn of it arrives: what it does for them, and what it costs. False: the giver could not pay. */
function arrive(h: Help, turn: number): number | null {
  const us = me(), c = helpCost(h.by, h.to, h.kind);
  if (h.kind === 'arms' ? c.shells < 1 : h.by === us ? useSimStore.getState().treasury < c.money : !aiPay(h.by, c.money)) return null;
  if (h.by === us && c.money) spendTreasury(c.money, 'secret');
  if (h.kind === 'money') { if (h.to === us) spendTreasury(-c.money, 'diplomacy'); else aiReceive(h.to, c.money); return c.money; }
  if (h.kind === 'arms') { spendBag(h.by, { AMMO: c.shells }, `Shells for ${nm(h.to)}`); spendBag(h.to, { AMMO: -c.shells }, `Shells from ${nm(h.by)}`); }
  useUnitStore.setState((s) => {
    const land = s.units.filter((u) => u.nation === h.to && u.strength > 0.05 && domainOfType(u.type) === 'land'), pick = new Set((h.kind === 'arms' ? land.filter((u) => u.strength < 0.98).sort((a, b) => a.strength - b.strength || (a.id < b.id ? -1 : 1)) : land.sort((a, b) => unit(a.id, 'taught', turn) - unit(b.id, 'taught', turn))).slice(0, PROXY.brigades).map((u) => u.id)); if (!pick.size) return {};
    return { units: s.units.map((u) => (!pick.has(u.id) ? u : h.kind === 'arms' ? { ...u, strength: Math.min(1, u.strength + PROXY.refit) } : { ...u, ...learn(u, skillsFor(u.type), PROXY.teach, now(), PROXY.taughtTo) })), rev: s.rev + 1 };
  });
  return c.money;
}
/** The other side finds out. */
function found(h: Help): void {
  const us = me(), what = { arms: 'weapons', money: 'money', advisers: 'officers' }[h.kind], d = D();
  d.applyDelta(h.foe, h.by, PROXY.anger); d.addCasusBelli(h.foe, h.by, `They send ${what} to ${nm(h.to)}, our enemy`, 'arming');
  for (const n of ACTING_POWERS) if (n !== h.by && n !== h.foe && n !== h.to && d.opinionOf(n, h.foe) > 30) d.applyDelta(n, h.by, PROXY.friends);
  if (h.by === us) { losePrestige(PROXY.prestige, `Caught sending ${what} to ${nm(h.to)}`); tell('HIGH', `${nm(h.foe)} has found out that we help ${nm(h.to)}`, `It shows our ${what} to the world. It thinks far less of us now, so do its friends, and it has a reason for war. The help goes on in the open unless we stop it.`); }
  else if (h.foe === us) tell('HIGH', `${nm(h.by)} secretly helps ${nm(h.to)} against us`, `Our agents have proof: ${what}, for ${Math.max(1, h.turns)} turns now. It gives us a reason to act against ${nm(h.by)}: sanctions, a demand, or war.`);
  else if (h.to !== us) tell('INFO', `${nm(h.by)} is caught helping ${nm(h.to)}`, `${nm(h.foe)} shows the ${what} to the world.`);
}
/** Other countries take a side: the one they like, against the one they do not. */
function others(w: War, pk: string, turn: number): void {
  const us = me(), d = D(); if (now() - w.since < 3 * 168) return;
  for (const n of ACTING_POWERS) {
    if (n === us || !isSovereign(n) || sideOf(w, n) || unit('proxy', n, pk, turn) >= PROXY.starts) continue;
    const a = d.opinionOf(n, w.attacker), b = d.opinionOf(n, w.defender), to = a > b ? w.attacker : w.defender, mine = useProxy.getState().list.filter((h) => h.by === n);
    if (Math.abs(a - b) < PROXY.prefers || Math.min(a, b) > 0 || Object.values(d.wars).some((x) => sideOf(x, n)) || mine.length >= PROXY.atOnce) continue;
    const kinds: HelpKind[] = unit('proxy-what', n, pk) < 0.5 ? ['arms', 'money', 'advisers'] : ['money', 'advisers', 'arms'], kind = kinds.find((k) => !helpWhyNot(pk, to, k, n)); if (!kind) continue;
    if (startHelp(pk, to, kind, n).ok && to === us) tell('MEDIUM', `${nm(n)} sends us ${{ arms: 'weapons and shells', money: 'money', advisers: 'officers' }[kind]}`, 'It does so quietly, as a friend, for as long as it likes us and the war goes on.');
  }
}
/** Once a turn. */
export function proxyWeek(h: number): void {
  const turn = Math.floor(h / 168), us = me(), wars = D().wars;
  for (const [pk, w] of Object.entries(wars)) others(w, pk, turn);
  const next: Help[] = [];
  for (const x of useProxy.getState().list) {
    if (!wars[x.pk]) { if (x.by === us) tell('INFO', `Our help for ${nm(x.to)} ends`, `Their war is over. It cost us ${money(x.spent)} in ${x.turns} turns.`); continue; }
    if (x.by !== us && (x.turns >= PROXY.turns || D().opinionOf(x.by, x.to) < 0)) continue;
    const paid = arrive(x, turn); if (paid === null) { if (x.by === us) tell('MEDIUM', `Our help for ${nm(x.to)} stops`, x.kind === 'arms' ? 'There are no shells left to send.' : 'We cannot pay for it.'); continue; }
    const y: Help = { ...x, turns: x.turns + 1, spent: x.spent + paid };
    if (y.known !== undefined) D().applyDelta(y.foe, y.by, PROXY.open);
    else if (unit('found', y.by, y.pk, y.kind, turn) < helpRisk(y.kind, y.foe)) { y.known = turn; found(y); }
    if (y.by !== us) D().applyDelta(y.to, y.by, 0.4); else D().applyDelta(y.to, us, 1.2);
    next.push(y);
  }
  put(next);
}
/** What is known to us of help in a war: ours, what comes to us, and what has been found out. */
export const helpKnown = (pk: string): Help[] => useProxy.getState().list.filter((h) => h.pk === pk && (h.by === me() || h.to === me() || h.known !== undefined));
