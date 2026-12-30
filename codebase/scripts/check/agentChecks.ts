/** Slice 15 of docs/SPEC_CLEAR_PLAY.md: agents abroad, our Guard, and what a level tells. */
import { readFileSync } from 'node:fs';
import { AGENTS, LEVEL_OF_US, LEVEL_SHOWS } from '@/config/agents';
import { SECURITY } from '@/config/security';
import { coverage } from '@/sim/intelligence';
import { liveTies } from '@/sim/intelView';
import { whole } from '@/sim/bits';
import { agentBill, costOfLevel } from '@/store/agentCost';
import { cellsOf, cellsTurn, agentsTurn, caught, dangerOf, dangerWords, dossier, knownAt, lacksKnown, openLevel, paceOf, paceParts, payFor, sendOff, turnsUp, watchers } from '@/store/agents';
import { agentsSee, heldBy, levelOf, netOf, setNet, useAgents, wellAimed } from '@/store/agentState';
import { planSeen, useAiPlans } from '@/store/aiPlans';
import { useCovertStore } from '@/store/covertStore';
import { quoteDeal, sendDeal, thingsWith } from '@/store/dealDesk';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { prestigeOf } from '@/store/prestige';
import { stepOf, stir } from '@/store/quarrel';
import { setDial, useSecurity } from '@/store/security';
import { useSimStore } from '@/store/simStore';
import { eventMessage } from '@/features/theatre/gameMessages';
import { noticeChoices } from '@/features/notifications/noticeChoices';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
export function agentChecks({ run, ok, freshCampaign }: Kit) {
  const D = () => useDiplomacyStore.getState(), T = 168, on = (n: number, f?: () => void) => { for (let k = 0; k < n; k++) { useSimStore.setState((s) => ({ gameHours: s.gameHours + T })); whole(agentsTurn(useSimStore.getState().gameHours)); f?.(); } };
  const open = (n: string) => { freshCampaign(n); useSimStore.setState({ treasury: 1e12 }); };
  /** Nobody is caught by chance while something else is measured. */
  const quiet = (f: () => void) => { const was = [...AGENTS.danger]; (AGENTS.danger as unknown as number[]).fill(0); try { f(); } finally { was.forEach((v, i) => { (AGENTS.danger as unknown as number[])[i] = v; }); } };

  run('agents: 1. a level climbs with money and slips without it, as fast as the card says', () => quiet(() => {
    open('PAK'); ok(levelOf('PAK', 'IND') === AGENTS.start.rival, `a rival is watched from the start (level ${levelOf('PAK', 'IND')})`);
    ok(LEVEL_SHOWS.length === 6 && LEVEL_OF_US.length === 6, 'every level says what it tells');
    const was = levelOf('PAK', 'IND'); ok(turnsUp('PAK', 'IND') === null, 'paid for what it is, it holds'); on(6); ok(levelOf('PAK', 'IND') === was, '...and does');
    ok(payFor('IND', was + 1).ok, 'we pay for more'); const said = turnsUp('PAK', 'IND')!; let took = 0; while (levelOf('PAK', 'IND') === was && took < 80) { on(1); took++; } ok(took === said, `level ${was + 1} came in ${took} turns, as the card said (${said})`);
    const slow = turnsUp('PAK', 'IND', was + 2)!, fast = turnsUp('PAK', 'IND', AGENTS.most)!; ok(fast < slow, `more money is faster (${fast} turns against ${slow})`);
    payFor('IND', 0); on(AGENTS.slips + 1); ok(levelOf('PAK', 'IND') < was + 1, 'without money it slips');
    payFor('IND', 2); useSimStore.setState({ treasury: -1 }); const at = netOf('PAK', 'IND')!.at; on(2); ok(netOf('PAK', 'IND')!.at < at || at === 0, 'an empty treasury pays no agents'); ok(useNotificationStore.getState().log.some((e) => e.headline === 'Our agents are not paid'), '...and we are told');
  }));
  run('agents: 2. what helps and hinders is shown, and is what is reckoned', () => {
    open('PAK'); for (const x of ['IND', 'CHN', 'IRN', 'USA', 'PRK']) ok(Math.abs(paceParts('PAK', x).reduce((n, p) => n * p.times, 1) - paceOf('PAK', x)) < 1e-9, `${x}: the parts make the pace (${paceParts('PAK', x).map((p) => p.says).join(', ')})`);
    ok(paceParts('PAK', 'PRK').some((p) => p.says === 'A closed country' && p.times < 1), 'a closed country is slower'); ok(paceParts('PAK', 'IND').some((p) => p.says === 'We share a border' && p.times > 1), 'a border is faster');
    const before = paceOf('IND', 'PAK'), risk = dangerOf('IND', 'PAK'); ok(setDial('intel', 3).ok, 'we pay more for our Guard'); ok(paceOf('IND', 'PAK') < before && dangerOf('IND', 'PAK') > risk, 'their agents here are slower and in more danger');
    ok(SECURITY.cost.intel[3] > SECURITY.cost.intel[1], '...and it costs more'); ok(/^about 1 in \d+ a turn$/.test(dangerWords(1 / 30)), dangerWords(1 / 30));
    ok(dangerOf('PAK', 'IND', 5) > dangerOf('PAK', 'IND', 4) && dangerOf('PAK', 'IND', 4) > dangerOf('PAK', 'IND', 2), `a hurry is more dangerous (${dangerWords(dangerOf('PAK', 'IND', 2))}, then ${dangerWords(dangerOf('PAK', 'IND', 5))})`);
    const bill = agentBill('PAK'); payFor('IND', 5); ok(agentBill('PAK') - bill === costOfLevel('IND', 5) - costOfLevel('IND', 2), 'the bill is the sum of what each costs');
  });
  run('agents: 3. each level tells its own thing, and old news says how old it is', () => quiet(() => {
    open('PAK'); setNet('PAK', 'IND', null); ok(knownAt('IND') === openLevel('IND') && dossier('IND').every((p) => p.level <= openLevel('IND') || p.state === 'none'), 'without agents we know nothing of India'); ok(lacksKnown('IND') === null, '...nor what it is short of');
    useAiPlans.setState((s) => ({ plans: { ...s.plans, IND: { id: 'arm', foe: 'PAK', since: 0, until: 1e9, nth: 1 } as never } }));
    for (let l = 1; l <= 5; l++) { setNet('PAK', 'IND', { at: l, pay: l }); const d = dossier('IND'); ok(d.filter((p) => p.state === 'now').length === l && d[l - 1].lines.length > 0 && d[l - 1].lines.every((x) => x.length > 5 && !/undefined|NaN/.test(x)), `level ${l}: ${d[l - 1].lines.join('. ')}`); }
    ok(lacksKnown('IND') !== null && planSeen('IND').sure === 'known', 'level 5 knows its plan'); ok(agentsSee('PAK', 'IND') === AGENTS.see.share && wellAimed('PAK', 'IND') === AGENTS.aim, 'level 4 places its brigades, and strikes land harder');
    ok(coverage('PAK', 'IND', 'HUMINT', 0, liveTies()) === AGENTS.hears[5], 'what the services hear is what the level says');
    on(1); const seen = dossier('IND')[1].lines.join(); setNet('PAK', 'IND', { at: 1, pay: 1 }); on(3); const p = dossier('IND')[1]; ok(p.state === 'old' && p.old === 3 && p.lines.join() === seen, `what we once saw stays as it was, ${p.old} turns old`); ok(planSeen('IND').sure !== 'known' && wellAimed('PAK', 'IND') === 1, 'at level 1 its plans are dark again');
  }));
  run('agents: 4. one report a turn, never the same twice', () => quiet(() => {
    open('PAK'); setNet('PAK', 'IND', { at: 5, pay: 5 }); let most = 0; const said: string[] = [];
    on(12, () => { const t = Math.floor(useSimStore.getState().gameHours / T), n = useAgents.getState().reports.filter((r) => r.turn === t); most = Math.max(most, n.length); said.push(...n.map((r) => `${r.about} ${r.says}`)); });
    ok(most === 1 && said.length >= 3, `${said.length} reports in 12 turns, at most one a turn: ${said.slice(0, 4).join('; ')}`); ok(new Set(said).size === said.length, 'none twice');
  }));
  run('agents: 5. caught abroad: regard, standing, two levels, and an open quarrel climbs', () => {
    open('PAK'); setNet('PAK', 'IND', { at: 4, pay: 4 }); stir('IND', 'PAK', 1, 'words'); useSimStore.setState((s) => ({ gameHours: s.gameHours + 5 * T })); const op = D().opinionOf('IND', 'PAK'), st = prestigeOf(), step = stepOf('IND', 'PAK');
    caught('PAK', 'IND'); ok(D().opinionOf('IND', 'PAK') < op, `they think less of us (${Math.round(op)} to ${Math.round(D().opinionOf('IND', 'PAK'))})`); ok(st - prestigeOf() >= AGENTS.caught.standing - 1e-6, 'we lose standing'); ok(levelOf('PAK', 'IND') === 2, 'two levels are gone'); ok(stepOf('IND', 'PAK') === step + 1, 'the quarrel climbed a step');
    ok(useNotificationStore.getState().log.some((e) => /^Our agent was caught in India/.test(e.headline)), 'and we are told');
  });
  run('agents: 6. caught here: a letter, and what each choice does; the prisoner is a row at the table', () => {
    open('PAK'); setNet('IND', 'PAK', { at: 3, pay: 3 }); caught('IND', 'PAK'); const e = useNotificationStore.getState().log.find((x) => x.id.startsWith('agent:'))!; ok(!!e && e.severity === 'CRITICAL', `the letter: ${e?.headline}. ${e?.detail}`);
    const ways = noticeChoices(e), letter = eventMessage(e).actions.map((a) => a.id); ok(letter.length === 4, `the letter offers all of them: ${letter.join(', ')}`); ok(['agent-public', 'agent-hold', 'agent-table', 'agent-expel'].every((id) => ways.some((w) => w.id === id)), 'make public, hold, trade, expel'); ok(!!heldBy('PAK', 'IND') && watchers().some((w) => w.who === 'IND' && w.sure), 'he is in our prison, and India on our list');
    ok(thingsWith('IND', 'us').some((t) => t.item.kind === 'agent'), 'he can be laid on the table');
    const deal = { partner: 'IND', turns: 1, give: [{ kind: 'agent' as const }], get: [{ kind: 'money' as const, amount: 1e6 }] }, q = quoteDeal(deal); ok(q.ok, `they pay to have him back (${q.says})`); const r = sendDeal(deal); ok(r.ok && !heldBy('PAK', 'IND'), 'signed, he goes home');
    caught('IND', 'PAK'); const h = heldBy('PAK', 'IND')!, w = D().opinionOf('FRA', 'IND'); ok(sendOff(h.id, 'public').ok && D().opinionOf('FRA', 'IND') < w && !heldBy('PAK', 'IND'), 'made public, the world thinks less of India');
    useSimStore.setState((s) => ({ gameHours: s.gameHours + T })); caught('IND', 'PAK'); ok(sendOff(heldBy('PAK', 'IND')!.id, 'expel').ok && !heldBy('PAK', 'IND'), 'or expelled');
    useAgents.setState({ held: [] }); const t0 = Math.floor(useSimStore.getState().gameHours / T); useAgents.setState({ held: Array.from({ length: cellsOf('PAK') + 2 }, (_, i) => ({ id: `IND:PAK:c${i}`, by: 'PAK', from: 'IND', turn: t0 })) }); cellsTurn(t0 + 5); ok(useAgents.getState().held.length === cellsOf('PAK') + 2, 'five turns on all sit where they sat'); cellsTurn(t0 + 6); ok(useAgents.getState().held.length === cellsOf('PAK'), `on the sixth those without a cell are gone: ${cellsOf('PAK')} stay`);
  });
  run('agents: 7. secret operations need a level, and the deeper the safer', () => {
    open('PAK'); const C = useCovertStore.getState; setNet('PAK', 'IND', { at: 1, pay: 1 }); ok(/level 4/.test(C().preview('SABOTAGE', 'IND').reason ?? ''), `sabotage: ${C().preview('SABOTAGE', 'IND').reason}`);
    ok(!/level/.test(C().preview('DISINFORMATION', 'IND').reason ?? ''), 'level 1 can spread lies'); const a = C().preview('DISINFORMATION', 'IND').sight; setNet('PAK', 'IND', { at: 5, pay: 5 }); ok(C().preview('DISINFORMATION', 'IND').sight < a, 'and at level 5 they see less of it'); ok(!/level/.test(C().preview('SABOTAGE', 'IND').reason ?? ''), 'nor does sabotage wait for a level any more');
  });
  run('agents: 8. the others watch us and each other by the same rules', () => {
    open('PAK'); on(1); const nets = Object.keys(useAgents.getState().nets), on1 = nets.filter((k) => k.endsWith('>PAK')); ok(on1.length >= 1 && on1.some((k) => k.startsWith('IND')), `on us: ${on1.join(', ')}`); ok(nets.length > 40, `${nets.length} networks in the world`);
    const per = new Map<string, number>(); for (const k of nets) per.set(k.split('>')[0], (per.get(k.split('>')[0]) ?? 0) + 1); ok([...per].every(([n, c]) => n === 'PAK' || c <= AGENTS.ai.most), 'nobody runs more than it may'); useAgents.setState({ held: [] });
    let t = 0; const t0 = performance.now(); on(104); t = (performance.now() - t0) / 104; ok(t < 60, `a turn of all of them takes ${t.toFixed(1)} ms`); const size = JSON.stringify(useAgents.getState()).length / 1024; ok(size < 60, `saved in ${size.toFixed(0)} kB`);
    const c = useNotificationStore.getState().log.filter((e) => e.id.startsWith('agent:')).length; ok(c <= 12, `${c} caught here in two years`);
  });
  run('agents: 9. the screens: the ladder in the meeting, the level in the drawer, the Guard at home', () => {
    const acts = readFileSync('src/features/intel/IntelCard.tsx', 'utf8'), drawer = readFileSync('src/features/diplomacy/DiplomacyCard.tsx', 'utf8'), home = readFileSync('src/features/state/SecurityTab.tsx', 'utf8');
    ok(/<AgentsPanel/.test(acts) && /<KnownStrip/.test(drawer) && /'Guard'/.test(home) && /<WhatTheyKnow/.test(home), 'all three are laid out'); void useSecurity;
  });
}
