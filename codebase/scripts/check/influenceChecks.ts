/** Influence (docs/SPEC_CLEAR_PLAY.md 9): what comes in is what the card says, every act costs what its tile says, and no country is without it for long or drowns in it. */
import { INFLUENCE, priceOf } from '@/config/influence';
import { ACTIONS } from '@/config/diplomacy';
import { influenceSteps, influenceIncome, influenceRows, speakers } from '@/store/influenceIncome';
import { influenceWays } from '@/store/influenceWays';
import { canPay, influenceOf, lacksInfluence, useInfluence } from '@/store/influence';
import { meetingTiles, MEET_GROUPS } from '@/store/meetingActs';
import { prestigeOf } from '@/store/prestige';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { dealInfluence, sendDeal } from '@/store/dealDesk';
import { mediateWar, sendUltimatum } from '@/store/statecraft';
import { useSimStore } from '@/store/simStore';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
export function influenceChecks({ run, ok, freshCampaign, play }: Kit) {
  const D = () => useDiplomacyStore.getState(), rich = () => useSimStore.setState({ treasury: 5e12 });
  const have = (n: string, v: number) => useInfluence.setState((s) => ({ points: { ...s.points, [n]: v } }));

  run('influence: 1. the lines add up to what a turn really brings, for every country', () => {
    freshCampaign('PAK'); const all = speakers(); let off = 0, low = 0;
    for (const _ of influenceSteps(0)); for (const _ of influenceSteps(169)); const s = useInfluence.getState();
    for (const n of all) { const sum = influenceRows(n).reduce((k, r) => k + r.sum, 0); if (Math.abs(sum - s.income[n]) > 0.01 || Math.abs(influenceOf(n) - Math.min(INFLUENCE.most, INFLUENCE.start + sum)) > 0.01) off++; if (sum < INFLUENCE.least - 1e-9) low++; }
    ok(off === 0 && low === 0 && all.length > 150, `${all.length} countries, ${off} off, ${low} under the least`);
    console.log('  a turn:', ['USA', 'CHN', 'PAK', 'IND', 'BTN', 'PRK', 'IRN', 'DEU'].map((n) => `${n} ${influenceIncome(n).toFixed(1)}`).join(', '));
  });

  run('influence: 2. every act costs what its tile says, and no ordinary act takes from our standing', () => {
    let done = 0;
    for (const them of ['CHN', 'IRN', 'IND', 'TUR']) for (const g of MEET_GROUPS) {
      freshCampaign('PAK'); rich(); const ids = [...meetingTiles(them, g.id).tiles, ...meetingTiles(them, g.id).more].filter((t) => t.act && !t.def?.effect.war).map((t) => ({ id: t.id, price: t.price ?? 0 }));
      for (const { id, price } of ids) {
        freshCampaign('PAK'); rich(); have('PAK', 60); const name = prestigeOf(), r = D().act(id, them); if (!r.ok) continue; done++;
        ok(price === priceOf(id) && Math.abs(60 - influenceOf('PAK') - price) < 1e-6, `${id} with ${them}: tile ${price}, table ${priceOf(id)}, paid ${60 - influenceOf('PAK')}`);
        ok(prestigeOf() >= name - 1e-6, `${id} with ${them} took ${(name - prestigeOf()).toFixed(1)} standing`);
      }
    }
    ok(done > 25, `${done} acts done`);
  });

  run('influence: 3. without Influence every tile with a price is shut, says what is missing and in how many turns, and nothing goes through', () => {
    freshCampaign('PAK'); rich(); have('PAK', 0); let shut = 0;
    for (const them of ['CHN', 'IND', 'IRN']) for (const g of MEET_GROUPS) { const t = meetingTiles(them, g.id); for (const x of [...t.tiles, ...t.more]) ok(!x.price, `${x.id} with ${them} is open and costs ${x.price}`); shut += t.shut.filter((x) => /Influence, we have 0: in .*turn/.test(x.why)).length; }
    ok(shut >= 10, `${shut} tiles say what is missing`);
    ok(!D().act('improve', 'CHN').ok && !sendUltimatum('AFG', [{ id: 'TRIBUTE' }], 4).ok && !mediateWar('RUS', 'UKR').ok, 'nothing goes through');
    ok(lacksInfluence('PAK', 6)!.startsWith('Needs 6 Influence, we have 0'), lacksInfluence('PAK', 6)!);
    ok(ACTIONS.filter((a) => /^lift|open_talk|reopen/.test(a.id)).every((a) => priceOf(a.id) === 0), 'what lifts a ban is free');
  });

  run('influence: 4. a treaty at the table is paid by whoever proposes it, and only if it is signed', () => {
    freshCampaign('PAK'); rich(); have('PAK', 40); const d = { partner: 'CHN', turns: 1, give: [], get: [{ kind: 'treaty' as const, treaty: 'NAP' as const }] };
    const price = dealInfluence(d), r = sendDeal(d); ok(price === priceOf('non_aggression') && (r.ok ? influenceOf('PAK') === 40 - price : influenceOf('PAK') === 40), `costs ${price}, ${r.ok ? 'signed' : r.reason}, left ${influenceOf('PAK')}`);
    have('PAK', 1); const again = sendDeal({ ...d, partner: 'TUR' }); ok(!again.ok && influenceOf('PAK') === 1, again.reason ?? 'went through');
  });

  run('influence: 5. what "How to earn more" promises is what it brings', () => {
    let seen = 0, signed = 0;
    for (const me of ['PAK', 'DEU', 'BRA', 'PRK', 'USA', 'KEN']) {
      freshCampaign(me); rich(); have(me, 100); const ways = influenceWays(); seen += ways.length; ok(ways.length <= 3 && (me === 'PRK' || ways.length > 0), `${me}: ${ways.map((w) => `${w.says} +${w.gain}`).join('; ')}`);
      const w = ways.find((x) => /^(ALLIANCE|DEFENCE|NAP|TRADE|TRANSIT|friend):/.test(x.id)); if (!w) continue;
      const [kind, them] = w.id.split(':'), was = influenceIncome(me), act = { ALLIANCE: 'alliance', DEFENCE: 'defence_pact', NAP: 'non_aggression', TRADE: 'trade_agreement', TRANSIT: 'transit' }[kind] ?? ['improve', 'exchange', 'envoy', 'summit'].find((a) => D().availability(a, them).ok && w.why.startsWith(ACTIONS.find((x) => x.id === a)!.label))!;
      const r = D().act(act, them); ok(r.ok, `${me} ${w.says}: ${r.ok ? '' : r.reason}`); signed++; const by = influenceIncome(me) - was; ok(by >= w.gain - 0.01, `${me} ${w.says}: said +${w.gain}, brought +${by.toFixed(2)}`);
    }
    ok(seen >= 8 && signed >= 4, `${seen} ways, ${signed} tried`);
  });

  run('influence: 6. a year: nobody is without it for long, and few sit on the most they can hold', () => {
    freshCampaign('PAK'); const some = ['USA', 'CHN', 'IND', 'RUS', 'DEU', 'BRA', 'IRN', 'SAU', 'KEN', 'BTN', 'PRK', 'VNM'], low: Record<string, number> = {}, run0: Record<string, number> = {}; let turns = 0, atTop = 0, asked = 0;
    play(1, (day) => { if (day % 7) return; turns++; for (const n of some) { run0[n] = canPay(n, 3) ? 0 : (run0[n] ?? 0) + 1; low[n] = Math.max(low[n] ?? 0, run0[n]); if (turns > 20) { asked++; if (influenceOf(n) >= INFLUENCE.most - 1) atTop++; } } });
    console.log('  after a year:', some.map((n) => `${n} ${influenceOf(n).toFixed(0)} (+${influenceIncome(n).toFixed(1)}, ${low[n]} turns under 3)`).join(', '));
    ok(some.every((n) => low[n] <= 4), 'nobody more than four turns without the smallest act'); ok(atTop / asked < 0.35, `${Math.round(100 * atTop / asked)}% of the time at the most`);
  });
}
