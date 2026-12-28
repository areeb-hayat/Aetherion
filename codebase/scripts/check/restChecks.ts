/** Slice 16 of docs/SPEC_CLEAR_PLAY.md (10): notes gathered, the credit note, names, growth in one list. */
import { tell } from '@/store/zoneStrike';
import { BUILDINGS, shownKind, tabOf } from '@/config/buildings';
import { DEV_SLOTS } from '@/config/infrastructure';
import { addBoost } from '@/store/boosts';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { growthNow, growthParts } from '@/store/growthWhy';
import { struckLine } from '@/store/noticeRules';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import type { GameEvent } from '@/types';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
export function restChecks({ run, ok, freshCampaign }: Kit) {
  run('rest: 1. all the strikes of a turn are one line, and it opens the strike report', () => {
    freshCampaign('PAK'); const N = useNotificationStore, hit = (k: number, x: Partial<NonNullable<GameEvent['struck']>>, place = `the air base in Place ${k}`) => tell('HIGH', `India struck ${place}`, 'A hit.', true, { by: 'IND', bases: 0, works: 0, units: 0, ...x });
    N.setState({ toasts: [], log: [] }); hit(1, { bases: 1 }); hit(2, { bases: 1 }); hit(3, { units: 1 }); hit(4, {}); hit(5, {}); hit(6, {}, 'the air base in Place 1'); hit(7, {});
    const cards = N.getState().toasts.filter((t) => t.kind === 'strikes'); ok(cards.length === 1 && cards[0].headline === 'India struck 7 times: 2 bases and 1 unit damaged', `one card: ${cards[0]?.headline}`); ok(cards[0].items.every((x) => x.topic === 'army.strikes'), 'a click opens the strike report');
    N.getState().age(); hit(8, { works: 1 }); const next = N.getState().toasts.find((t) => t.kind === 'strikes')!; ok(next.items.length === 1, 'the next turn begins a line of its own'); ok(struckLine(next.items) === 'India struck once: 1 building damaged', struckLine(next.items));
  });
  run('rest: 2. the credit note speaks only of a rating that has held for four turns', () => {
    freshCampaign('PAK'); const E = useEconomyStore, says = () => useNotificationStore.getState().log.filter((e) => /^Lenders trust us/.test(e.headline)).length, turn = (n: number) => { for (let k = 0; k < n * 7; k++) { useSimStore.setState((s) => ({ gameHours: s.gameHours + 24 })); E.getState().recompute(); } };
    E.getState().recompute(); const real = E.getState().ledger!.creditRating, other = real === 'CCC' ? 'B' : 'CCC'; useNotificationStore.setState({ log: [] });
    const was = (r: string) => E.setState((s) => ({ finance: { ...s.finance, toldRating: r as never, lastRating: r as never, newRating: undefined } }));
    was(other); turn(3); ok(says() === 0, 'three turns: not a word'); turn(2); ok(says() === 1, 'after four it is told, once'); turn(6); ok(says() === 1, 'and not again');
    was(real); E.setState((s) => ({ finance: { ...s.finance, newRating: { is: other as never, since: 0 } } })); turn(1); ok(says() === 1 && !E.getState().finance.newRating, 'a swing that is over is forgotten');
  });
  run('rest: 3. names: what earns is not called like what carries units, and everything stands under its own tab', () => {
    ok(DEV_SLOTS.airfield.name === 'Civil airfield' && DEV_SLOTS.port.name === 'Trading port' && shownKind('Airfield') === 'Civil airfield' && shownKind('Port') === 'Trading port' && shownKind('Oil field') === 'Oil field', 'civil airfield, trading port');
    const tab = (n: string) => tabOf(BUILDINGS.find((b) => b.name === n)!); ok(tab('Sea fishery') === 'Resources' && tab('Refinery') === 'Power' && tab('Offshore rig') === 'Power', 'the fishery feeds, the refinery and the rig are Energy');
    const names = BUILDINGS.map((b) => b.name); ok(new Set(names).size === names.length, 'no two buildings of one name');
  });
  run('rest: 4. growth in one list: the lines add up to the figure, a war is a line with the enemy\'s name', () => {
    freshCampaign('PAK'); const h = () => useSimStore.getState().gameHours, sum = () => growthParts('PAK').reduce((n, p) => n + p.by, 0), day = () => { useSimStore.setState((s) => ({ gameHours: s.gameHours + 24 })); useEconomyStore.getState().tickGrowth(h()); };
    day(); ok(Math.abs(sum() - growthNow('PAK')) < 1e-9, `in peace: ${growthParts('PAK').map((p) => `${p.says} ${(p.by * 100).toFixed(1)}`).join(', ')}`);
    for (let k = 0; k < 6; k++) addBoost('PAK', 'Industrial belt', 0.004, 3, h()); addBoost('PAK', 'Export boom', 0.025, 2, h()); for (let k = 0; k < 70; k++) day(); const boom = growthNow('PAK');
    const belts = growthParts('PAK').filter((p) => p.says === 'Industrial belt'); ok(belts.length === 1 && Math.abs(belts[0].by - 0.024) < 1e-9, 'six belts are one line');
    useDiplomacyStore.getState().aiAct('IND', 'PAK', 'declare_war', 'test'); day(); const war = growthParts('PAK').find((p) => p.says === 'The war with India'); ok(!!war && war.by < -0.05, `a war with India takes ${((war?.by ?? 0) * 100).toFixed(1)}`); ok(Math.abs(sum() - growthNow('PAK')) < 1e-9 && growthNow('PAK') < boom, `from ${(boom * 100).toFixed(1)}% to ${(growthNow('PAK') * 100).toFixed(1)}%, and the lines still add up`);
  });
}
