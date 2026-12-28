/** What would bring us more Influence, for our country as it stands today: at most three, the best first, each with its button (docs/SPEC_CLEAR_PLAY.md 9). What a line promises is what the next count gives. */
import { ACTION_BY_ID, bindsToFight, type TreatyType } from '@/config/diplomacy';
import { INFLUENCE, priceOf, SOURCES } from '@/config/influence';
import type { PaintedName } from '@/ui/icons/Painted';
import { laidOn } from '@/sim/pairIndex';
import { treatyVerdict } from '@/sim/dialogue';
import { diplomacyView } from '@/sim/dialogueEngine';
import { TREATY_ACT } from '@/store/dealItems';
import { foresee, playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { lacksInfluence } from '@/store/influence';
import { influenceRows, speakers } from '@/store/influenceIncome';
import { openMeeting } from '@/store/meeting';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';

export interface Way { id: string; icon: PaintedName; says: string; why: string; /** Points a turn it adds. */ gain: number; button: string; go: () => void }
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const TREATIES: readonly TreatyType[] = ['ALLIANCE', 'DEFENCE', 'NAP', 'TRADE', 'TRANSIT'];

export function influenceWays(most = 3): Way[] {
  const me = playerActor(); if (!me) return [];
  const D = useDiplomacyStore.getState(), rows = new Map(influenceRows(me).map((r) => [r.id, r.sum])), room = (id: 'friends' | 'allies' | 'treaties', by: number) => Math.max(0, Math.min(by, SOURCES[id].most - (rows.get(id) ?? 0)));
  const out: Way[] = [], free = (act: string, them: string) => { const a = D.availability(act, them); return a.ok || a.reason === lacksInfluence(me, priceOf(act)); };
  // a floor under a country the world shuns: what lifts one line lifts nothing until the sum is above it
  const under = rows.has('least');
  if (rows.has('badWar')) { const foe = Object.values(D.wars).find((w) => w.attacker === me)?.defender; if (foe) out.push({ id: 'war', icon: 'talk', says: `End the war with ${nm(foe)}`, why: 'The world sees no good reason for it.', gain: -SOURCES.badWar.each, button: 'Talk', go: () => openMeeting(foe, 'war') }); }
  if (rows.has('debt')) out.push({ id: 'debt', icon: 'money', says: 'Pay what we owe', why: 'We missed a payment on a debt.', gain: -SOURCES.debt.each, button: 'Our money', go: () => useUIStore.getState().openTopic('nation.budget') });
  const bans = laidOn(D.sanctions, me);
  if (bans.length && bans.length * SOURCES.sanctioned.each > SOURCES.sanctioned.most + SOURCES.sanctioned.each) { const them = bans.map(([x]) => x).sort((a, b) => D.opinionOf(b, me) - D.opinionOf(a, me))[0]; if (!D.pairMods(me, them).atWar) out.push({ id: `ban:${them}`, icon: 'sanctionOff', says: `Win ${nm(them)} over`, why: 'It has sanctions on us.', gain: -SOURCES.sanctioned.each, button: 'Meet', go: () => openMeeting(them) }); }
  const view = diplomacyView(), friends = room('friends', SOURCES.friends.each), near: Way[] = [], signs: Way[] = [];
  for (const x of speakers()) {
    if (x === me) continue;
    const theirs = D.opinionOf(x, me), m = D.pairMods(me, x);
    if (m.atWar || m.severed) continue;
    if (friends > 0 && theirs <= INFLUENCE.friendOver && theirs > INFLUENCE.friendOver - 16) {
      const act = ['improve', 'exchange', 'envoy', 'summit'].find((a) => free(a, x) && (foresee(a, x)?.theirs[1] ?? -100) > INFLUENCE.friendOver + 1);
      if (act) near.push({ id: `friend:${x}`, icon: ACTION_BY_ID.get(act)!.icon, says: `Make a friend of ${nm(x)}`, why: `${ACTION_BY_ID.get(act)!.label}, and it counts as one.`, gain: friends, button: 'Meet', go: () => openMeeting(x, 'friendship', act) });
    }
    for (const t of TREATIES) {
      const act = TREATY_ACT[t]!, sworn = bindsToFight([t]), first = sworn && !m.treaties.some((y) => bindsToFight([y])), gain = room('treaties', SOURCES.treaties.each) + (first ? room('allies', SOURCES.allies.each) : 0);
      if (gain <= 0 || m.treaties.includes(t) || !free(act, x) || !treatyVerdict(me, x, t, view).accept) continue;
      signs.push({ id: `${t}:${x}`, icon: ACTION_BY_ID.get(act)!.icon, says: `${ACTION_BY_ID.get(act)!.label}: ${nm(x)}`, why: 'They would sign it today.', gain, button: 'Meet', go: () => openMeeting(x, t === 'TRADE' ? 'trade' : 'friendship', act) });
      break; // the closest one they would sign
    }
  }
  const order = (l: Way[]) => l.sort((a, b) => b.gain - a.gain || (a.id < b.id ? -1 : 1));
  out.push(...order(signs).slice(0, 2), ...order(near).slice(0, 2));
  return order(under ? out.filter((w) => w.gain >= 0.25) : out).slice(0, most);
}
