/** Politics at home (docs/SPEC_SHIP.md 10, slice 9): support is earned, wishes are met, promised or let lie, and a lost vote changes the rules but not the player. */
import { GROUPS, GROUP_IDS, HOME } from '@/config/home';
import { POP_CLASSES } from '@/config/pops';
import { homePolitics } from '@/sim/homeChannel';
import { popsFor } from '@/sim/popsView';
import { familyOf, legitimacyOf, legitimacyParts } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { dilemmas } from '@/store/dilemmas';
import * as H from '@/store/home';
import { holderOf } from '@/store/peopleStore';
import { usePolicyStore } from '@/store/policyStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useReign } from '@/store/reign';
import { useSimStore } from '@/store/simStore';
import { useTransition } from '@/store/transition';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (day: number) => void) => unknown };
const TURN = 168, WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object/;

export function homeChecks({ run, ok, freshCampaign, play }: Tools) {
  const hours = () => useSimStore.getState().gameHours, support = (n: string) => legitimacyOf(useRegimeStore.getState().factsFor(n, hours()));
  if (process.env.HOME_PROBE) for (const n of process.env.HOME_PROBE.split(',')) run(`home: probe ${n}`, () => {
    freshCampaign(n); const rows: string[] = []; let busy = 0, turns = 0;
    play(Number(process.env.HOME_YEARS ?? 5), (d) => {
      if (d % 7 === 0) { turns++; if (H.wishViews(n).some((w) => !w.promised) || dilemmas().length) busy++; }
      if (d % 90 === 0 || d === 7) { const p = H.poll(n), s = H.useHome.getState(); rows.push(`y${(d / 360).toFixed(2)} support ${support(n)} (earned ${s.credit.toFixed(1)}) poll ${p ? `${p.ours.toFixed(0)}% in ${p.turns}` : '-'} wishes ${s.wishes.map((w) => w.want).join(',')}${s.programme ? ` UNDER ${s.programme.party} ${s.programme.dials}` : ''}`); }
    });
    console.log(`${n} ${governmentFor(n)}\n  ${rows.join('\n  ')}\n  something to decide in ${busy} of ${turns} turns; governments ${useRegimeStore.getState().history.filter((c) => c.id === n).map((c) => `${(c.at / 8760).toFixed(1)} ${c.came}`).join('; ')}\n  parts ${legitimacyParts(useRegimeStore.getState().factsFor(n, hours())).map((x) => `${x.label} ${x.points.toFixed(1)}`).join('; ')}`);
  });

  const set = (h: number) => useSimStore.setState({ gameHours: h }), week = (n = 1) => { for (let i = 0; i < n; i++) { set((Math.floor(hours() / TURN) + 1) * TURN); H.homeWeek(hours()); } };
  /** A campaign with these wishes on the table and nothing else. */
  const table = (n: string, ...wants: H.WantId[]) => {
    freshCampaign(n); set(TURN * 10); H.homeWeek(hours());
    H.useHome.setState({ wishes: wants.map((want, i) => { const d = H.WANTS[want]; return { id: `W${i}`, group: d.group as never, want, at: hours(), until: hours() + HOME.stands * TURN, from: (d.count as (n: string, at: number) => number)(n, hours()), need: typeof d.need === 'number' ? d.need : 1 }; }), seq: 9, lastWish: 999, credit: 0, mood: {}, past: [] });
  };

  run('home: 1. a country without orders loses support, has something to decide in most turns, and never more than three things', () => {
    freshCampaign('EST'); let busy = 0, turns = 0, most = 0; const at0 = support('EST');
    const without = () => support('EST') - Math.round(H.useHome.getState().credit);
    play(1.6, (d) => { if (d % 7) return; turns++; const open = H.wishViews('EST').filter((w) => !w.promised).length + dilemmas().length; busy += Number(open > 0); most = Math.max(most, open); });
    ok(H.useHome.getState().credit < -8 && support('EST') < without() - 7, `after ${turns} turns with no orders what we did for people stands at ${H.useHome.getState().credit.toFixed(1)}: ${support('EST')} in 100 stand behind us (${at0} at the start, and ${without()} if nobody minded)`);
    ok(busy >= turns * 0.75, `something to decide in ${busy} of ${turns} turns`);
    ok(most <= HOME.atOnce, `and at most ${most} things at once`);
    ok(H.useHome.getState().past.some((x) => x.points < 0), 'what we let lie is on the list of what people remember');
  });

  run('home: 2. every wish says what it is in plain words, can be met, and is asked only where it makes sense', () => {
    let quiet = 0; const said: string[] = [], ids = Object.keys(H.WANTS) as H.WantId[], seen = new Set<string>();
    for (const g of GROUP_IDS) ok(ids.filter((id) => H.WANTS[id].group === g).length >= 2, `${GROUPS[g].label}: at least two different wishes`);
    ok(POP_CLASSES.every((c) => GROUP_IDS.filter((g) => GROUPS[g].classes.includes(c)).length === 1), 'every class belongs to one group');
    for (const n of ['IND', 'EST', 'BRA', 'CHN', 'NGA', 'USA', 'SAU', 'JPN']) {
      freshCampaign(n); set(TURN * 2); H.homeWeek(hours());
      for (let i = 0; i < 150; i++) { week(); for (const w of H.wishViews(n)) { seen.add(w.want); said.push(w.says, w.short, w.why); if (!w.why && !w.promised && w.done < w.need && H.WANTS[w.want].why(n) === null) quiet++; if (w.done >= w.need) ok(false, `${n} ${w.want} was met before it was asked`); } }
      for (const x of H.useHome.getState().past) said.push(x.says);
    }
    const bad = said.find((x) => WORDS.test(x) || x.length > 180);
    ok(!bad && said.length > 200, bad ?? `${said.length} wishes read clean`);
    ok(seen.size >= 6, `${seen.size} of ${ids.length} different wishes came up in peace (peace, lost land and rebels need a war or a revolt)`); ok(quiet === 0, `${quiet} were asked for without a reason`);
  });

  run('home: 3. a wish met, a promise kept, a promise broken and a wish let lie each count for what the card says', () => {
    const n = 'BRA', credit = () => H.useHome.getState().credit, mood = (g: 'business' | 'workers') => H.useHome.getState().mood[g] ?? 0;
    table(n, 'taxes', 'welfare', 'brigades');
    const s0 = support(n), anger = popsFor(n, hours()).find((p) => p.cls === 'CAPITALISTS')!.militancy;
    ok(H.promiseWish('W0').ok && H.promiseWish('W1').ok && Math.abs(credit() - 0.4 * (H.WANTS.taxes.points + H.WANTS.welfare.points)) < 0.01, 'a promise wins support at once');
    ok(support(n) > s0 && popsFor(n, hours()).find((p) => p.cls === 'CAPITALISTS')!.militancy < anger + 0.01, 'the country and the group both feel it');
    const third = H.promiseWish('W2'); ok(!third.ok && third.reason === 'We can carry 2 promises at a time', `a third is refused: ${third.reason}`);
    ok(!H.promiseWish('W0').ok, 'and none is given twice');
    const before = credit(); ok(usePolicyStore.getState().setLevel('TAX', -1).ok, 'taxes are lowered'); for (let i = 1; i <= 4; i++) usePolicyStore.getState().turn(i * 168); week();
    ok(credit() > before + H.WANTS.taxes.points && !H.wishViews(n).some((w) => w.want === 'taxes'), `the promise is kept: ${before.toFixed(1)} to ${credit().toFixed(1)}`);
    const c1 = credit(); week(H.WANTS.welfare.turns);
    ok(credit() < c1 - H.WANTS.welfare.points * 1.5 && mood('workers') > 5, `the other is broken: ${c1.toFixed(1)} to ${credit().toFixed(1)}, and the workers hold it against us (${mood('workers').toFixed(0)})`);
    ok(H.useHome.getState().past.some((x) => x.says === 'We broke our word: better welfare'), 'it is remembered by name');
    table(n, 'brigades'); week(HOME.stands); ok(!H.wishViews(n).some((w) => w.id === 'W0') && credit() < -HOME.fade * HOME.stands - 0.5, 'a wish let lie costs a little');
    const m = mood('business'); H.useHome.setState({ mood: { workers: 20 }, lastWish: 9999 }); week(60); ok(m <= 0 && mood('workers') < 5, 'and a grudge is forgotten in time');
  });

  run('home: 4. the vote is counted as the poll said; losing it hands us a programme with fewer choices, never the end of the game', () => {
    const n = 'EST'; freshCampaign(n);
    const due = useRegimeStore.getState().nextElection(n)!;
    H.useHome.setState({ credit: -28 }); set(due - 24);
    useRegimeStore.setState({ lastPass: due - 40 * 24 });
    H.useHome.setState({ mood: Object.fromEntries(GROUP_IDS.map((g) => [g, HOME.mood.most])) }); H.homeWeek(hours()); H.useHome.setState({ credit: -28, mood: Object.fromEntries(GROUP_IDS.map((g) => [g, HOME.mood.most])) });
    const p = H.poll(n)!, rival = holderOf(n, 'opp1').name; set(due);
    ok(p.kind === 'vote' && !p.ahead && p.ours < 50 && Math.abs(p.ours + p.rivals.reduce((x, r) => x + r.share, 0) - 100) < 0.01, `the day before, ${p.ours.toFixed(0)} in 100 are for us and ${p.rivals.map((r) => `${r.share.toFixed(0)} for the ${r.party}`).join(', ')}`);
    useRegimeStore.getState().tickRegimes(due);
    const s = H.useHome.getState(), pr = s.programme;
    ok(!!pr && useReign.getState().end === null && governmentFor(n) === 'Parliamentary Republic', `we lose, and govern on under ${pr?.party}`);
    ok(holderOf(n, 'head').name === rival, `${rival}, who led the opposition, now leads the country`);
    if (!pr) return;
    ok(pr.dials.length >= 2 && pr.dials.length <= 3 && pr.dials.every((d) => { const r = [usePolicyStore.getState().blocked(n, d, 1, hours()), usePolicyStore.getState().blocked(n, d, -1, hours()), usePolicyStore.getState().blocked(n, d, 0, hours())]; return r.some((x) => /^Set by the programme of /.test(x ?? '')) && !r.some((x) => WORDS.test(x ?? '')); }), `their programme sets ${pr.dials.length} laws, and says so`);
    ok(H.promisesAllowed() === 1 && s.wishes.filter((w) => w.promised).length === 1 && s.credit > 0, 'their promise is ours to keep, and we may give no other until it is');
    ok(useTransition.getState().list[0]?.came === 'election' && support(n) > 40, `a new government starts with some goodwill (${support(n)})`);
    H.useHome.setState({ wishes: [] }); set(pr.until - TURN); H.homeWeek(hours()); ok(!!H.useHome.getState().programme, 'it binds to its last week'); week(2);
    ok(H.useHome.getState().programme === null && usePolicyStore.getState().blocked(n, pr.dials[0], usePolicyStore.getState().levelsOf(n)[pr.dials[0]] === 1 ? 0 : 1, hours()) === null, 'and then the laws are ours again');
  });

  run('home: 5. where nobody votes there is a struggle at the top, won with support and with loyal officers', () => {
    const go = (credit: number, paid: number) => {
      freshCampaign('CHN'); week(2); const at = H.useHome.getState().struggleAt!;
      H.useHome.setState({ credit, week: Math.floor(at / TURN) - 1 }); useRegimeStore.setState({ loyalty: { CHN: paid } }); set(at + 24 * 0); const p = H.poll('CHN')!; H.homeWeek(Math.ceil(at / TURN) * TURN);
      return { p, s: H.useHome.getState(), came: useRegimeStore.getState().history.find((c) => c.id === 'CHN')?.came };
    };
    freshCampaign('CHN'); ok(familyOf(governmentFor('CHN')) === 'CLOSED' && H.poll('CHN') === null, 'a one-party state holds no vote');
    const lost = go(-28, 0), won = go(24, 60);
    ok(lost.p.kind === 'struggle' && !lost.p.ahead && lost.came === 'struggle' && !!lost.s.programme && useReign.getState().end === null, `without friends we are pushed out and govern on under ${lost.s.programme?.party} (${lost.p.ours.toFixed(0)} in 100)`);
    ok(won.p.ahead && won.came === undefined && !won.s.programme && won.s.struggleAt! > hours() + TURN * 100, `with support and paid officers we stay (${won.p.ours.toFixed(0)} in 100), and the next one is years off`);
    ok(won.p.rivals.every((r) => GROUP_IDS.some((g) => GROUPS[g].wing === r.party)), 'the rivals are wings of the ruling circle, not parties');
  });

  run('home: 6. only the country we play is judged this way', () => {
    freshCampaign('IND'); H.useHome.setState({ credit: -20, mood: { workers: 20 } });
    ok(homePolitics().credit('IND') === -20 && homePolitics().credit('FRA') === 0 && homePolitics().mood('FRA', 'LABOURERS') === 0 && homePolitics().lock('FRA', 'TAX') === null, 'nobody else pays for our deeds');
    ok(legitimacyParts(useRegimeStore.getState().factsFor('IND', hours())).some((x) => x.label === 'Little done for them' && x.points === -20) && !legitimacyParts(useRegimeStore.getState().factsFor('FRA', hours())).some((x) => /done for them/.test(x.label)), 'and the dial says why');
  });
}
