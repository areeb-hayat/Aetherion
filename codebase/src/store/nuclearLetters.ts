/** The questions a nuclear weapon brings (docs/SPEC_DOMINATION.md 6A.1, 6A.3): what to do with our own knowledge, what to do about another country that is found out, and about one that has used it. They come as decisions (store/dilemmas). */
import { NUCLEAR_TECHS, START_ARSENAL, STRIKE_LABEL, type NuclearStage } from '@/config/nuclear';
import { TECHS } from '@/config/research';
import { isRival, pairKey } from '@/sim/diplomacy';
import { forcesOf } from '@/sim/military';
import { isSovereign } from '@/sim/sovereignty';
import { nationLedger } from '@/sim/nationLedger';
import { addAsker, raise, type Fx, type Opt } from '@/store/dilemmas';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { canRaid, giveWord, goOpenly, letters, raidOdds, raidPlant, useNuclearStore } from '@/store/nuclearStore';
import { advance, knewAtStart, knows, learn } from '@/store/research';
import { useOrgStore } from '@/store/orgStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { warheadsOf } from '@/store/warheads';

const D = () => useDiplomacyStore.getState(), name = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, techBy = new Map(TECHS.map((t) => [t.id, t]));
const powers = () => [...useWorldStore.getState().nations.keys()].filter((n) => isSovereign(n) && forcesOf(n).warheads > 0);
/** The great nuclear power that would stand behind us if we gave it up: the strongest that does not hate us. */
export const guarantor = (us: string): string | null => powers().filter((n) => n !== us && !isRival(n, us) && !D().wars[pairKey(us, n)] && D().opinionOf(n, us) >= -20).sort((a, b) => forcesOf(b).deterrence - forcesOf(a).deterrence || D().opinionOf(b, us) - D().opinionOf(a, us))[0] ?? null;
/** The closest friend that does not know it yet. */
const friendFor = (us: string, tech: string): string | null => [...useWorldStore.getState().nations.keys()].filter((n) => n !== us && isSovereign(n) && !knows(n, tech) && D().opinionOf(n, us) >= 50 && !D().wars[pairKey(us, n)]).sort((a, b) => D().opinionOf(b, us) - D().opinionOf(a, us))[0] ?? null;
const aid = (n: string) => Math.round((nationLedger(n)?.gdp ?? 0) * 0.004), none = (): Fx => ({});

const OWN: Opt[] = [
  { id: 'secret', label: 'Go on in secret', says: 'Nobody hears of it from us. Spies find it out in time, and a secret angers more than an open word.', fx: none },
  { id: 'open', label: 'Go on openly', says: 'We say it to the world. Everyone knows at once, and they are angry, but less than about a lie.', fx: () => ({ support: 2 }) },
  { id: 'trade', label: 'Stop, for a guarantee', says: 'We take our nuclear works apart. A great nuclear power promises to defend us and pays for it. Beginning again would break our word.', fx: (n) => ({ treasury: -aid(n), rep: 6 }) },
  { id: 'share', label: 'Share it with a friend', says: 'Our closest friend gets a good part of what we know, and pays half of what it cost.', fx: (n, c) => ({ treasury: -Math.round(aid(n) / 2), opinion: c.other ? [[c.other, 25]] : [] }) },
];
const FOUND: Opt[] = [
  { id: 'halt', label: 'Demand that they stop', says: 'It takes Influence. They stop, freeze it, or refuse, and a refusal gives us grounds for war.', fx: none },
  { id: 'embargo', label: 'Stop trading with them', says: 'An embargo until we lift it.', fx: none },
  { id: 'shield', label: 'Offer to protect them', says: 'With our own nuclear weapons behind them they may no longer need any.', fx: none },
  { id: 'council', label: 'Take it to the United Nations', says: 'We ask the world to condemn it.', fx: none },
  { id: 'raid', label: 'Bomb their nuclear works', says: 'Our bombers fly without a war. It may fail, and it gives them every reason to begin one.', fx: none },
  { id: 'wait', label: 'Do nothing', says: 'We watch.', fx: none },
];
const USED: Opt[] = [
  { id: 'embargo', label: 'Stop trading with them', says: 'An embargo until we lift it.', fx: none },
  { id: 'words', label: 'Condemn it', says: 'We say what we think of it.', fx: (_n, c) => ({ opinion: c.other ? [[c.other, -15]] : [], fame: 1 }) },
  { id: 'quiet', label: 'Say nothing', says: 'It is not our war.', fx: () => ({ rep: -3 }) },
];
addAsker({
  options: (tpl) => (tpl.startsWith('atom:own:') ? OWN : tpl.startsWith('atom:found:') ? FOUND : tpl === 'atom:used' ? USED : null),
  answered: (d, option) => {
    if (!d.tpl.startsWith('atom:')) return;
    const me = d.nation, them = d.ctx.other;
    if (d.tpl.startsWith('atom:own:')) {
      const tech = d.tpl.split(':')[2];
      if (option === 'open') goOpenly(me);
      else if (option === 'trade') { const g = guarantor(me); giveWord(me, g ?? me); if (g) { D().aiAct(g, me, 'defence_pact', 'standing behind a country that gave up the bomb'); D().applyDelta(g, me, 20); } D().worldReaction(me, 6); }
      else if (option === 'share' && them) { if (tech === 'enrichment') learn(them, tech); else advance(them, tech, 0.6); }
      return;
    }
    if (!them) return;
    if (option === 'embargo') D().act('embargo', them);
    else if (option === 'halt') useNuclearStore.getState().demandHalt(them);
    else if (option === 'shield') { D().aiAct(them, me, 'defence_pact'); D().applyDelta(them, me, 15); }
    else if (option === 'council') useOrgStore.getState().propose('UN', 'UNGA', 'CONDEMN', { target: them });
    else if (option === 'raid') raidPlant(me, them);
  },
});
const ask = (tpl: string, nation: string, title: string, body: string, list: readonly Opt[], dflt: string, other?: string): void =>
  raise({ tpl, nation, slot: 'defence', title, body, options: list.map((o) => ({ id: o.id, label: o.label, says: o.says })), default: dflt, ctx: { ...(other ? { other } : {}) } }, useSimStore.getState().gameHours);

/** We have learnt one of the steps: how shall we go on? Asked once for each of the first two; the greater bombs change nothing in what the world thinks. */
letters.day = () => {
  const me = playerActor(); if (!me || me in START_ARSENAL) return;
  for (const id of NUCLEAR_TECHS.slice(0, 3)) {
    if (!knows(me, id) || knewAtStart(me, id) || useNuclearStore.getState().asked[`own>${id}`]) continue;
    useNuclearStore.setState((s) => ({ asked: { ...s.asked, [`own>${id}`]: true } }));
    const open = !!useNuclearStore.getState().programmes[me]?.open, big = guarantor(me), friend = friendFor(me, id), t = techBy.get(id)!;
    const list = OWN.filter((o) => (o.id === 'open' ? !open : o.id === 'trade' ? !!big && !warheadsOf(me) : o.id === 'share' ? !!friend : true)).map((o) => ({ ...o, label: o.id === 'secret' && open ? 'Go on' : o.label, says: o.id === 'trade' ? `${name(big!)} promises to defend us and pays for it. We take our nuclear works apart; beginning again would break our word.` : o.id === 'share' ? `${name(friend!)} gets a good part of what we know, and pays half of what it cost.` : o.says }));
    ask(`atom:own:${id}`, me, `We know it: ${t.name.toLowerCase()}`, `${t.says} Our scientists ask how we go on.`, list, 'secret', friend ?? undefined);
  }
};
const DOES: Partial<Record<NuclearStage, string>> = { 1: 'enriches uranium, far more than a power station needs', 2: 'works on a nuclear weapon', 3: 'builds nuclear warheads' };
letters.found = (nation, stage) => {
  const me = playerActor(); if (!me || useNuclearStore.getState().asked[`found>${nation}>${stage}`] || stage > 3) return;
  useNuclearStore.setState((s) => ({ asked: { ...s.asked, [`found>${nation}>${stage}`]: true } }));
  const can = useNuclearStore.getState().canDemand(nation).ok, odds = canRaid(me, nation) ? raidOdds(nation) : null, friend = D().opinionOf(nation, me) >= 40;
  const list = FOUND.filter((o) => (o.id === 'halt' ? can : o.id === 'embargo' ? !D().sanctions[`${me}>${nation}`]?.includes('EMBARGO') : o.id === 'shield' ? warheadsOf(me) > 0 && friend : o.id === 'raid' ? !!odds && !friend : true)).map((o) => (o.id === 'raid' ? { ...o, says: `${Math.round(odds!.chance * 100)}% that the bombs hit. It needs no war, and it gives them every reason to begin one.` } : o));
  ask(`atom:found:${stage}`, me, `${name(nation)} ${DOES[stage]}`, `Our services are sure of it. ${isRival(me, nation) ? 'It is our rival.' : D().opinionOf(nation, me) >= 40 ? 'It is a friend of ours.' : 'It has said nothing to anybody.'}`, list, 'wait', nation);
};
letters.used = (by, on, kind) => {
  const me = playerActor(); if (!me || D().wars[pairKey(me, by)]) return;
  ask('atom:used', me, `${name(by)} has used a nuclear weapon`, `${STRIKE_LABEL[kind]}, on ${name(on)}. The world waits to hear what we say.`, USED.filter((o) => o.id !== 'embargo' || !D().sanctions[`${me}>${by}`]?.includes('EMBARGO')), 'quiet', by);
};
