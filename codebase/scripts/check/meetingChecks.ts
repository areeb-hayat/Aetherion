/** The meeting (docs/SPEC_CLEAR_PLAY.md 9): the only place where something is done to a country; every act is answered at once, and what it promised is what it does. */
import { readdirSync, readFileSync } from 'node:fs';
import { isSovereign } from '@/sim/sovereignty';
import { answerAcross, sendUltimatum, useStatecraft } from '@/store/statecraft';
import { foresee, useDiplomacyStore } from '@/store/diplomacyStore';
import { giftWarms, giveGift, wantFor, quoteDeal } from '@/store/dealDesk';
import { closeMeeting, noteDone, openMeeting, openTable, undoDeal, useMeeting, writeDeal } from '@/store/meeting';
import { meetingTiles, MEET_GROUPS, MOST_TILES } from '@/store/meetingActs';
import { characterOf, whyRegard } from '@/store/regard';
import { useSimStore } from '@/store/simStore';
import { lastOrder, order, undoLast } from '@/store/undo';
import { useWorldStore } from '@/store/worldStore';
import { answers, greets, reacts } from '@/features/meeting/words';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
export function meetingChecks({ run, ok, freshCampaign }: Kit) {
  const D = () => useDiplomacyStore.getState(), rich = () => useSimStore.setState({ treasury: 5e12 }), all = () => [...useWorldStore.getState().nations.keys()].filter((n) => isSovereign(n));
  const like = (n: string, me: string, at: number) => useDiplomacyStore.setState((d) => ({ deltas: { ...d.deltas, [`${n}>${me}`]: (d.deltas[`${n}>${me}`] ?? 0) + at - d.opinionOf(n, me) }, rev: d.rev + 1 }));

  run('meeting: 1. why they feel as they do adds up to the figure, for every pair of twenty countries', () => {
    freshCampaign('PAK'); rich(); const some = all().filter((_, i) => i % 9 === 0).concat('IND', 'CHN', 'USA', 'RUS'); let pairs = 0, off = 0, worst = '';
    for (const a of some) for (const b of some) { if (a === b) continue; pairs++; const sum = whyRegard(a, b).reduce((n, w) => n + w.v, 0), at = D().opinionOf(a, b); if (Math.abs(Math.max(-100, Math.min(100, sum)) - at) > 2.5) { off++; worst = `${a} of ${b}: ${sum.toFixed(1)} against ${at.toFixed(1)}`; } }
    ok(off === 0, `${pairs} pairs, ${off} do not add up ${worst}`);
    ok(whyRegard('IND', 'PAK')[0].v < -20 && characterOf('IND').includes(','), `India: ${whyRegard('IND', 'PAK')[0].says}; ${characterOf('IND')}`);
  });

  run('meeting: 2. at most nine tiles a group, none twice, none without its reason, and each act is in exactly one group', () => {
    freshCampaign('PAK'); rich(); let most = 0;
    for (const n of all().filter((x, i) => i % 5 === 0 || ['IND', 'CHN', 'AFG', 'IRN'].includes(x))) {
      if (n === 'PAK') continue; const seen = new Map<string, string>();
      for (const g of MEET_GROUPS) { const t = meetingTiles(n, g.id); most = Math.max(most, t.tiles.length); for (const x of [...t.tiles, ...t.more, ...t.shut]) { if (seen.has(x.id)) ok(false, `${n}: ${x.id} in ${seen.get(x.id)} and ${g.id}`); seen.set(x.id, g.id); } for (const x of t.shut) if (!x.why) ok(false, `${n}: ${x.id} has no reason`); }
    }
    ok(most > 0 && most <= MOST_TILES, `the fullest group shows ${most}`);
  });

  run('meeting: 3. what the paper says an act will do is what it does, for every act that is open with six countries', () => {
    let done = 0, off = 0, worst = '';
    for (const them of ['CHN', 'IRN', 'SAU', 'USA', 'IND', 'TUR']) for (const g of MEET_GROUPS) {
      freshCampaign('PAK'); rich(); const ids = [...meetingTiles(them, g.id).tiles, ...meetingTiles(them, g.id).more].filter((t) => t.paper === 'act' && !t.act?.signs && !t.def?.effect.war).map((t) => t.id);
      for (const id of ids) {
        freshCampaign('PAK'); rich(); const f = foresee(id, them); if (!f) continue; const r = D().act(id, them); if (!r.ok) { ok(false, `${id} with ${them} was open and is refused: ${r.reason}`); continue; }
        done++; const at = D().opinionOf(them, 'PAK'), us = D().opinionOf('PAK', them); if (Math.abs(at - f.theirs[1]) > 2 || Math.abs(us - f.ours[1]) > 2) { off++; worst += ` ${id}/${them}: ${f.theirs[1].toFixed(0)}/${f.ours[1].toFixed(0)} said, ${at.toFixed(0)}/${us.toFixed(0)} came;`; }
      }
    }
    ok(done > 30 && off === 0, `${done} acts, ${off} came out otherwise${worst}`);
  });

  run('meeting: 4. a treaty is answered on the spot, as the tile said', () => {
    freshCampaign('PAK'); rich(); let asked = 0;
    for (const them of ['CHN', 'SAU', 'TUR', 'IRN']) for (const at of [70, -10]) {
      freshCampaign('PAK'); rich(); like(them, 'PAK', at); like('PAK', them, at);
      const t = meetingTiles(them, 'friendship'), x = [...t.tiles, ...t.more].find((y) => y.act?.signs); if (!x) continue;
      const want = x.act!.signs!.yes, r = D().act(x.id, them); asked++; ok(r.ok === want, `${them} at ${at}: ${x.id} said ${want ? 'yes' : 'no'}, was ${r.ok ? 'signed' : r.reason}`);
    }
    ok(asked >= 5, `${asked} treaties asked`);
  });

  run('meeting: 5. an ultimatum is answered across the table, one of three ways', () => {
    const got: Record<string, number> = {};
    for (const them of ['BTN', 'NPL', 'LKA', 'AFG', 'IND', 'IRN', 'BGD', 'MMR']) { freshCampaign('PAK'); rich(); const r = sendUltimatum(them, [{ id: 'TRIBUTE' }], 4); if (!r.ok) continue; const a = answerAcross(them); got[a ?? 'none'] = (got[a ?? 'none'] ?? 0) + 1; ok(!useStatecraft.getState().ultimatums.some((u) => u.to === them && u.state === 'sent'), `${them} does not keep us waiting`); }
    ok(!got.none && Object.keys(got).length > 0, JSON.stringify(got));
  });

  run('meeting: 6. a gift warms by what it is worth to them, and never more than twice a usual one', () => {
    freshCampaign('PAK'); rich(); const g = (m: number) => giftWarms({ partner: 'IRN', turns: 1, give: [{ kind: 'money', amount: m }], get: [] }), usual = D().availability('gift', 'IRN').cost;
    ok(g(usual) > g(usual / 4) && g(usual * 50) <= g(usual) * 2 + 0.01, `a quarter ${g(usual / 4).toFixed(1)}, usual ${g(usual).toFixed(1)}, fifty times ${g(usual * 50).toFixed(1)}`);
    const before = D().opinionOf('IRN', 'PAK'), said = g(usual), r = giveGift({ partner: 'IRN', turns: 1, give: [{ kind: 'money', amount: usual }], get: [] }); ok(r.ok && Math.abs(D().opinionOf('IRN', 'PAK') - before - said) < 2, `said +${said.toFixed(1)}, came +${(D().opinionOf('IRN', 'PAK') - before).toFixed(1)}`);
  });

  run('meeting: 7. oil from whoever does not dislike us, at a price they name; ask for the price of too much money and it is not taken', () => {
    freshCampaign('PAK'); rich(); like('SAU', 'PAK', 10); const get = [{ kind: 'goods' as const, res: 'OIL' as const, units: 200, each: true as const, turns: 13 }];
    const w = wantFor({ partner: 'SAU', turns: 13, give: [{ kind: 'money', amount: 50e9 }], get }); ok(!!w && quoteDeal(w.deal).ok, `${w?.says}`);
    const pay = (w?.deal.give ?? []).reduce((n, i) => n + (i.kind === 'money' ? i.amount * (i.each ? 13 : 1) : 0), 0); ok(pay < 1e9, `${Math.round(pay / 1e6)}M and not the 50,000M we held out`);
  });

  run('meeting: 8. the face and the words follow how they see us and what was just done', () => {
    ok(greets(70, false, false).face === 'happy' && greets(-80, false, false).face === 'angry' && greets(0, true, false).face === 'angry', 'coming in');
    ok(reacts(10).face === 'happy' && reacts(-20).face === 'angry' && reacts(0).face === 'neutral', 'after an act');
    const d = { partner: 'CHN', turns: 1, give: [], get: [] }; ok(answers(d, null, { why: 'no', warms: 0 }).text.length > 5, 'over an empty paper');
  });

  run('meeting: 9. the paper keeps its earlier states, another country starts a clean one, and taking an order back takes it off what was done here', () => {
    freshCampaign('PAK'); rich(); openTable('CHN'); writeDeal({ give: [{ kind: 'money', amount: 1e8 }] }); writeDeal({ give: [] }); undoDeal(); ok(useMeeting.getState().deal.give.length === 1, 'one step back');
    openMeeting('IRN'); openTable('IRN'); ok(useMeeting.getState().deal.partner === 'IRN' && !useMeeting.getState().deal.give.length, 'a clean paper for Iran');
    const r = order('Envoy', () => D().act('envoy', 'IRN')); noteDone({ them: 'IRN', says: 'Envoy', by: 1, turn: 0, at: lastOrder() }); ok(r.ok && useMeeting.getState().done.length === 1, 'done'); undoLast(); ok(useMeeting.getState().done.length === 0, 'and undone'); closeMeeting();
  });

  run('meeting: 10. nothing is done to a country outside the meeting', () => {
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : /\.tsx?$/.test(d.name) ? [`${dir}/${d.name}`] : [])), bad: string[] = [];
    for (const f of walk('src/features')) { if (f.includes('/meeting/') || f.endsWith('/SanctionsPage.tsx')) continue; /* (that page lifts what the meeting began) */ const s = readFileSync(f, 'utf8'); for (const m of s.matchAll(/getState\(\)\.act\(|sendUltimatum\(|privateDemand\(|giveGift\(|breakPact\(|giveNotice\(|startPretext\(|mediateWar\(|releasePrisoners\(|demandHalt\(/g)) bad.push(`${f.replace('src/features/', '')}: ${m[0]}`); }
    ok(!bad.length, `${bad.length} left outside ${bad.join('; ')}`);
    const drawer = readFileSync('src/features/diplomacy/DiplomacyCard.tsx', 'utf8'); ok(drawer.includes('openMeeting(') && (drawer.match(/<Button/g) ?? []).length === 1, 'the drawer has one button: Interact');
  });
}
