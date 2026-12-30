/** The other countries (docs/SPEC_DOMINATION.md 13, 12.4, 12.5): what they lack comes first, their research follows their plan, difficulty changes how well they play and never what it costs; their wars end in
 *  many ways; and help for one side of a war is paid for, helps, and may come out. */
import { BUILDING_BY_CODE } from '@/config/buildings';
import { PROXY } from '@/config/proxy';
import { TECHS } from '@/config/research';
import { needsOf, leansTo } from '@/sim/aiLeans';
import { pairKey } from '@/sim/diplomacy';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { publishControl } from '@/sim/controlChannel';
import { neighbours } from '@/sim/graph';
import { amongThem } from '@/sim/peaceTerms';
import { useAiPlans } from '@/store/aiPlans';
import { lacksOf } from '@/store/aiNeeds';
import { aiMoney } from '@/store/aiTreasury';
import { earningsOf } from '@/store/earnings';
import { hard, HARDNESS } from '@/store/hardness';
import { priceHere } from '@/store/buildings';
import { FLASHES, type FlashKind } from '@/config/flashpoints';
import { flash } from '@/sim/flash';
import { coolDown, flashOf, flashWeek, strikeSpark } from '@/store/flashpoints';
import { useFlashpoints } from '@/store/flashState';
import { useDiplomacyStore, votedDown } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { netScore } from '@/store/peaceTable';
import { helpCost, helpWhyNot, proxyWeek, startHelp, stopHelp } from '@/store/proxy';
import { useProxy } from '@/store/proxyState';
import { prestigeOf } from '@/store/prestige';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { stockOf } from '@/store/stockpiles';
import { aiTick, initAiScheduler } from '@/sim/aiScheduler';
import { useWarFriends } from '@/store/warCold';
import { COLD } from '@/sim/coldChannel';
import { useUnitStore } from '@/store/unitStore';
import { useWarLedger } from '@/store/warLedger';
import { provincesOf, useWorldStore } from '@/store/worldStore';

interface Kit { run(name: string, f: () => void): void; ok(c: boolean, what: string): void; freshCampaign(n: string): void }
const FLASH_KINDS = Object.keys(FLASHES) as FlashKind[], nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
const D = () => useDiplomacyStore.getState(), U = () => useUnitStore.getState(), week = (n: number) => useSimStore.setState({ gameHours: n * 168 + 1 });

export function rivalChecks({ run, ok, freshCampaign }: Kit): void {
  const level = (hardness: 'easy' | 'normal' | 'hard') => useSessionStore.setState((s) => ({ options: { ...s.options, hardness } }));
  const war = (a: string, b: string) => { for (const n of [a, b]) U().ensureOrbat(n); D().aiAct(a, b, 'declare_war', 'test'); return pairKey(a, b); };
  const take = (from: string, by: string, n: number) => { const l = provincesOf(from).filter((p) => neighbours(p).some((q) => provincesOf(by).includes(q))).slice(0, n); useUnitStore.setState((s) => ({ control: { ...s.control, ...Object.fromEntries(l.map((p) => [p, by])) }, rev: s.rev + 1 })); publishControl(new Map(), new Map([[`${by}>${from}`, l]])); return l; };

  run('rivals: 1. what a country buys most dearly abroad it wants to make itself, on its own ground', () => {
    freshCampaign('CHE'); useSimStore.setState({ gameHours: 25 }); let cured = 0, lacking = 0; const bad: string[] = [];
    for (const n of ACTING_POWERS) { const l = lacksOf(n); if (!l.length) continue; lacking++; if (l.some((x, i) => i > 0 && x.cost > l[i - 1].cost)) bad.push(n); const c = needsOf.cures(n); if (c.length) cured++; for (const x of c) if (!l.slice(0, 3).some((g) => earningsOf(x.code, x.pid, undefined, n).stock.some((s) => s.id === g.id && s.perTurn > 0))) bad.push(`${n} ${x.code}`); }
    ok(lacking > 20 && cured > lacking * 0.5, `${lacking} powers lack something, ${cured} have ground that could give it`); ok(!bad.length, `each of the works makes a thing it lacks (${bad.slice(0, 4).join(', ')})`);
  });

  run('rivals: 2. research leans the way of the plan, the more so the harder the game', () => {
    freshCampaign('CHE'); const land = TECHS.find((t) => t.branch === 'Land')!, state = TECHS.find((t) => t.branch === 'State')!, plan = (id: string) => useAiPlans.setState((s) => ({ plans: { ...s.plans, POL: { ...(s.plans.POL ?? Object.values(s.plans)[0] ?? { since: 0, until: 1e9 }), id } as never } }));
    level('normal'); plan('arm'); const arms = leansTo.of('POL', land), other = leansTo.of('POL', state); plan('quiet'); const calm = leansTo.of('POL', land);
    ok(arms > other && arms > calm, `arming, a tank is worth ${arms.toFixed(2)} and a law ${other.toFixed(2)}; at peace the tank ${calm.toFixed(2)}`);
    plan('arm'); level('hard'); const h = leansTo.of('POL', land); level('easy'); const e = leansTo.of('POL', land); level('normal'); ok(h > arms && arms > e, `easy ${e.toFixed(2)}, normal ${arms.toFixed(2)}, hard ${h.toFixed(2)}`);
  });

  run('rivals: 3. how hard it is changes how often and how well they act, and no price', () => {
    freshCampaign('CHE'); const pid = provincesOf('POL')[0], seen = (['easy', 'normal', 'hard'] as const).map((k) => { level(k); return { ...hard(), price: priceHere('PWR-03', pid), money: aiMoney('POL'), bag: stockOf('POL', 'STEEL') }; }); level('normal');
    ok(seen[0].builds < seen[1].builds && seen[1].builds < seen[2].builds && seen[0].errs > seen[1].errs && seen[1].errs > seen[2].errs && seen[0].gathers < seen[2].gathers && seen[0].round > seen[2].round, 'harder means more often, better judged, more together');
    ok(new Set(seen.map((s) => `${s.price}|${s.money}|${s.bag}`)).size === 1, 'the same price, money and stores at every level'); ok(Object.values(HARDNESS).every((h) => h.says.length > 20), 'each says what it means'); ok(!!BUILDING_BY_CODE.get('PWR-03'), 'a solar farm');
  });

  run('proxy: 1. help for one side is paid out of our own pocket and does what it says', () => {
    freshCampaign('IND'); useSimStore.setState({ gameHours: 169, treasury: 5e11 }); const pk = war('EGY', 'SDN');
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.nation === 'SDN' ? { ...u, strength: 0.5 } : u)), rev: s.rev + 1 }));
    ok(startHelp(pk, 'SDN', 'arms').ok && startHelp(pk, 'SDN', 'money').ok && startHelp(pk, 'SDN', 'advisers').ok, 'weapons, money and advisers for Sudan'); ok(/other side/.test(helpWhyNot(pk, 'EGY', 'arms') ?? ''), 'and then nothing for Egypt'); ok(!startHelp(pk, 'SDN', 'arms').ok, 'nothing goes twice');
    const c = helpCost('IND', 'SDN', 'arms'), m = helpCost('IND', 'SDN', 'money'), a0 = stockOf('IND', 'AMMO'), b0 = stockOf('SDN', 'AMMO'), t0 = useSimStore.getState().treasury, s0 = aiMoney('SDN'), str = () => U().units.filter((u) => u.nation === 'SDN').reduce((n, u) => n + u.strength, 0), str0 = str();
    proxyWeek(169); ok(Math.abs(a0 - stockOf('IND', 'AMMO') - c.shells) < 1 && stockOf('SDN', 'AMMO') > b0, `${c.shells} of ammunition went over`); ok(t0 - useSimStore.getState().treasury >= m.money && aiMoney('SDN') >= s0 + m.money * 0.99, 'so did the money'); ok(str() > str0 + PROXY.refit * 2, `brigades refitted: ${str0.toFixed(1)} to ${str().toFixed(1)}`);
    ok(U().units.some((u) => u.nation === 'SDN' && u.skills && Object.values(u.skills).some((v) => (v ?? 0) > 0)), 'and taught'); stopHelp(pk, 'SDN', 'arms'); ok(useProxy.getState().list.filter((h) => h.by === 'IND').length === 2, 'stopped when we say so');
  });

  run('proxy: 2. sooner or later it comes out: a reason for war, colder friends, a worse name; and it goes on in the open', () => {
    freshCampaign('IND'); useSimStore.setState({ gameHours: 169, treasury: 9e11 }); const pk = war('EGY', 'SDN'), p0 = prestigeOf(), like = D().opinionOf('EGY', 'IND'); startHelp(pk, 'SDN', 'arms'); startHelp(pk, 'SDN', 'advisers');
    let at = 0; for (let i = 1; i <= 120 && !at; i++) { week(i); proxyWeek(i * 168 + 1); if (useProxy.getState().list.some((h) => h.by === 'IND' && h.known !== undefined)) at = i; }
    ok(at > 0, `it comes out in turn ${at}`); ok(D().hasCasusBelli('EGY', 'IND') && D().opinionOf('EGY', 'IND') < like - 15 && prestigeOf() < p0, 'Egypt has a reason for war, and our name suffers'); ok([...useNotificationStore.getState().toasts, ...useNotificationStore.getState().log].some((n) => /has found out/.test(n.headline)), 'we are told'); ok(useProxy.getState().list.some((h) => h.by === 'IND'), 'and it goes on until we stop it');
  });

  run('proxy: 3. the others do it too, for the side they like, and pay for it', () => {
    freshCampaign('CHE'); useSimStore.setState({ gameHours: 169 }); const pk = war('IND', 'PAK'); useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [pk]: { ...s.wars[pk], since: -2000 } } }));
    const m = new Map<string, number>(); let seen = 0; for (let i = 1; i <= 60; i++) { week(i); proxyWeek(i * 168 + 1); for (const h of useProxy.getState().list) m.set(`${h.by}>${h.to}`, Math.max(m.get(`${h.by}>${h.to}`) ?? 0, h.turns)); seen = Math.max(seen, useProxy.getState().list.length); }
    ok(m.size > 0, `${m.size} countries took a side: ${[...m].slice(0, 5).map(([k, t]) => `${k} ${t}`).join(', ')}`); ok([...m.keys()].every((k) => { const [by, to] = k.split('>'); return D().opinionOf(by, to) > D().opinionOf(by, to === 'IND' ? 'PAK' : 'IND'); }), 'each the side it likes');
  });

  run('proxy: 4. what is done once a turn is done once a turn: help for a war, and friends turning cold', () => {
    freshCampaign('IND'); const tick = (h: number) => { useSimStore.setState({ gameHours: h }); aiTick(h); }; useSimStore.setState({ gameHours: 168, treasury: 9e11 }); initAiScheduler(168); const pk = war('EGY', 'SDN'); startHelp(pk, 'SDN', 'money'); const c = helpCost('IND', 'SDN', 'money').money;
    for (let d = 1; d <= 14; d++) tick(168 + d * 24); const h = useProxy.getState().list.find((x) => x.by === 'IND'), cold = Object.values(useWarFriends.getState().cold);
    ok(h?.turns === 2 && h.spent < c * 2.5, `two turns: sent ${h?.turns} times, for ${((h?.spent ?? 0) / 1e6).toFixed(0)} million (${(c / 1e6).toFixed(0)} a turn)`); ok(cold.length > 0 && Math.max(...cold) <= COLD.grow * 2 + 0.002, `${cold.length} friends cool by ${COLD.grow} a turn at most (${Math.max(0, ...cold)} after two)`);
  });

  run('others: 1. a war of two others ends on what it was about: land, a vassal, a trade or nothing at all, and some treaties bind nobody', () => {
    freshCampaign('CHE'); const kinds = new Set<string>(); let loose = 0, all = 0;
    for (const [a, b] of [['IND', 'PAK'], ['EGY', 'SDN'], ['ETH', 'SOM'], ['ARM', 'AZE'], ['VEN', 'COL'], ['THA', 'KHM'], ['RUS', 'POL'], ['IRN', 'IRQ']]) {
      const pk = war(a, b); if (!D().wars[pk]) continue;
      for (const lead of [0, 1, 2]) {
        useUnitStore.setState({ control: {} }); publishControl(new Map(), new Map()); useWarLedger.setState((s) => ({ wars: { ...s.wars, [pk]: { ...s.wars[pk], score: { attacker: {}, defender: {} } } as never } }));
        if (lead === 1) { take(b, a, 3); useWarLedger.getState().addScore(pk, 'attacker', 'battle', 60); } else if (lead === 2) { take(b, a, 2); take(a, b, 2); useUnitStore.setState((s) => ({ rev: s.rev + 1 })); }
        const t = amongThem.terms(pk, 1000); all++; if (!t) continue; if (!t.binding) loose++;
        const land = t.items.filter((x) => x.kind === 'province'); kinds.add(t.items.some((x) => x.kind === 'vassal') ? 'vassal' : new Set(land.map((x) => x.from)).size > 1 ? 'trade' : land.length ? 'land' : t.items.length ? 'money' : 'nothing');
        if (lead === 1) { const loser = netScore(pk, a) >= 0 ? b : a; ok(t.items.every((x) => x.from === loser), `${a} against ${b}: whoever lost gives (${t.items.length} terms)`); ok(votedDown(pk, t.items) === null || t.items.length > 0, 'and it goes to a vote'); }
      }
      D().dropCasusBelli(a, b); useDiplomacyStore.setState((s) => { const wars = { ...s.wars }; delete wars[pk]; return { wars }; });
    }
    ok(kinds.size >= 3, `ways to end: ${[...kinds].join(', ')}`); ok(loose > 0 && loose < all * 0.5, `${loose} of ${all} bind nobody`);
  });

  run('rivals: 4. something happens between two who cannot stand each other: a real place, a reason, reserves called up; then talks or a war, and one after another, not all at once', () => {
    freshCampaign('KEN'); const h = 40 * 168; useSimStore.setState({ gameHours: h }); const seen: string[] = [], F = () => useFlashpoints.getState().list;
    for (const k of FLASH_KINDS) for (const [a, b] of [['IND', 'PAK'], ['RUS', 'UKR'], ['IRN', 'SAU'], ['CMR', 'NGA'], ['THA', 'KHM'], ['AZE', 'ARM'], ['ETH', 'ERI'], ['CHN', 'TWN']]) {
      if (flashOf(a, b)) continue; const g = D().opinionOf(a, b), f = strikeSpark(a, b, h, k); if (!f) continue; seen.push(k);
      ok(flash.hot(a, b) && D().opinionOf(a, b) < g && !!D().casusBelli[`${a}>${b}`] && provincesOf(b).includes(f.pid), `${nm(a)} and ${nm(b)}: ${FLASHES[k].title.replace('{a}', nm(a)).replace('{b}', nm(b))}`); break;
    }
    ok(new Set(seen).size >= 5, `${new Set(seen).size} kinds of reasons`); const f = F()[0], was = D().opinionOf(f.by, f.them); coolDown(f.by, f.them, h, 'Kenya'); ok(!flashOf(f.by, f.them) && D().opinionOf(f.by, f.them) > was, 'they step back when somebody sits between them');
    freshCampaign('KEN'); let most = 0; const said = new Set<string>(); for (let w = 1; w <= 208; w++) { useSimStore.setState({ gameHours: w * 168 }); flashWeek(w * 168); most = Math.max(most, F().length); for (const x of F()) said.add(`${x.by}${x.them}${x.at}`); }
    ok(said.size >= 6 && said.size <= 16 && most <= 4, `${said.size} in four years, ${most} at once at most`); ok(![...said].some((x) => x.startsWith('KEN')), 'none is begun in our name');
  });
}
