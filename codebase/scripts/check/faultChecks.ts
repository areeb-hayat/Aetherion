/** Small faults and "why did that happen?" (docs/SPEC_REALISM.md 10 and 18.8). */
import { readFileSync, readdirSync } from 'node:fs';
import { placeTags, type Box } from '@/features/hud/tagPlace';
import { DIALOGUE } from '@/config/dialogue';
import { STORIES } from '@/config/stories';
import { asPersonality } from '@/features/theatre/people';
import { departmentOf } from '@/features/theatre/DepartmentRegistry';
import { noticeChoices } from '@/features/notifications/noticeChoices';
import { dialogueTick, makeProposal } from '@/sim/dialogueEngine';
import { officeHolder } from '@/store/peopleViews';
import { spendTreasury } from '@/engine/engineSingleton';
import { useAccount } from '@/store/accountState';
import { basesTitle } from '@/store/baseHealth';
import { useDialogueStore } from '@/store/dialogueStore';
import { TEMPLATES } from '@/store/dilemmas';
import { pairKey } from '@/sim/diplomacy';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { offers, tellOffer } from '@/store/dealDesk';
import { setDeals } from '@/store/dealState';
import { useNotificationStore } from '@/store/notificationStore';
import { losePrestige } from '@/store/prestige';
import { useSimStore } from '@/store/simStore';
import { spendBag, stockOf } from '@/store/stockpiles';
import { closeTurn, snapshot } from '@/store/turnAccount';
import { useUnitStore } from '@/store/unitStore';
import { useWeekCard } from '@/store/weekCard';
import { whyOf } from '@/store/whyMoved';

interface Kit { run: (name: string, fn: () => void) => void; ok: (cond: boolean, msg: string) => void; freshCampaign: (id: string) => void }
const cash = () => useSimStore.getState().treasury;

export function faultChecks({ run, ok, freshCampaign }: Kit) {
  run('real: letters 1: a letter left unanswered never spends our money, and a story neither', () => {
    freshCampaign('GBR');
    const paid = TEMPLATES.flatMap((t) => { const o = t.options.find((x) => x.id === t.default); if (!o) return [`${t.id}: no answer called ${t.default}`]; const fx = o.fx('GBR', { other: 'FRA' }, 0); return (fx.treasury ?? 0) > 0 ? [`${t.id}: ${o.label}`] : []; });
    ok(TEMPLATES.length >= 25 && paid.length === 0, `of ${TEMPLATES.length} questions ${paid.length} cost money when we say nothing ${paid.join(', ')}`);
    const steps = Object.entries(STORIES).flatMap(([id, s]) => Object.entries(s.steps).map(([k, x]) => ({ id: `${id}.${k}`, o: x.options.find((o) => o.id === x.quiet) }))), dear = steps.filter((x) => !x.o || (x.o.fx?.pay ?? 0) > 0);
    ok(steps.length > 50 && dear.length === 0, `of ${steps.length} steps of a story ${dear.length} do ${dear.map((x) => x.id).join(', ')}`);
  });

  run('real: letters 2: an offer to stop fighting stands two turns, and goes when the war is over', () => {
    freshCampaign('EGY'); const D = () => useDiplomacyStore.getState(), N = () => useNotificationStore.getState(), h = useSimStore.getState().gameHours;
    ok(DIALOGUE.expiryDays.CEASEFIRE === 14, 'two turns');
    D().aiAct('SDN', 'EGY', 'declare_war', 'testing'); const pk = pairKey('SDN', 'EGY'); ok(!!D().wars[pk], 'Sudan is at war with us');
    useDialogueStore.getState().open(makeProposal({ kind: 'CEASEFIRE', from: 'SDN', to: 'EGY', war: pk, at: h, headline: 'Sudan proposes a ceasefire', detail: 'x', consequence: 'x' }));
    dialogueTick(h + 24, []); ok(useDialogueStore.getState().pending.length === 1, 'their offer lies on the desk while the war goes on');
    useDiplomacyStore.setState((s) => { const wars = { ...s.wars }; delete wars[pk]; return { wars }; });
    const n = N().log.length; dialogueTick(h + 48, []);
    ok(useDialogueStore.getState().pending.length === 0 && !N().log.slice(0, N().log.length - n).some((e) => /rejected/.test(e.headline)), 'the war is over: it is gone, and nobody was refused');
  });

  run('real: letters 4: figures on the map keep off the names, and in a small crowded country the lit place and the best few still show', () => {
    const far = placeTags([{ pid: 1, x: 100, y: 100, w: 40 }, { pid: 2, x: 110, y: 100, w: 40 }, { pid: 3, x: 600, y: 100, w: 40 }], [[560, 90, 700, 110]]);
    ok(far.size === 3 && far.get(1) === 0 && far.get(2) !== 0 && far.get(3) !== 0, `with room every figure stands, off the others and off the name: ${[...far].join(' ')}`);
    const wall: Box[] = [[0, 0, 2000, 2000]], spots = [1, 2, 3, 4, 5].map((pid) => ({ pid, x: 900 + pid * 30, y: 450, w: 40 }));
    const tight = placeTags(spots, wall, 5); ok(tight.has(5) && tight.size >= 3, `names everywhere: ${tight.size} of 5 still show, the lit one among them`);
    const heap = placeTags(Array.from({ length: 30 }, (_, i) => ({ pid: i, x: 900, y: 450, w: 40 })), wall, 29); ok(heap.has(29) && heap.size <= 5, `thirty on one point: ${heap.size}, the lit one among them`);
  });

  run('real: letters 3: a letter comes from its own ministry, says a thing once, and a sheet of bases is called what stands there', () => {
    const stale = ['src/store', 'src/sim', 'src/config', 'src/features'].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).filter((f) => /['`][^'`\n]*\b(?:in|says|see) the \w+ drawer\b|The \w+ drawer says/.test(readFileSync(`${d}/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')))); ok(!stale.length, `no letter sends the player to a drawer that is gone: ${stale.join(', ') || 'none'}`);
    freshCampaign('EGY');
    const def = asPersonality(officeHolder('EGY', 'defence')), home = asPersonality(officeHolder('EGY', 'interior'));
    ok((def.office ?? departmentOf(def.department).name) === 'Ministry of Defence', `the minister of defence writes from the ${def.office}`);
    ok((home.office ?? departmentOf(home.department).name) === 'Interior Ministry', 'a flood is told by the one who looks after the country');
    const says = 'Bulgaria offers grain for oil, for 8 turns.'; setDeals({ offers: [{ id: 'Ock', partner: 'BGR', deal: { partner: 'BGR', give: [], get: [], turns: 8 }, turns: 8, expiresIn: 4, says }] as never });
    tellOffer(offers()[0]); const e = useNotificationStore.getState().log.find((x) => x.id === 'trade:Ock')!, again = noticeChoices(e).filter((c) => c.hint?.includes(says));
    ok(e.detail === says && again.length === 0, 'an offer of trade is written once, not again on its button');
    const at = new Map<number, Set<string>>(); for (const i of useUnitStore.getState().installations) if (i.nation === 'EGY') at.set(i.province, (at.get(i.province) ?? new Set()).add(i.kind));
    const both = [...at].find(([, k]) => k.has('AIR_BASE') && k.size > 1)!; ok(!!both && /^\w.* and .*$/.test(basesTitle(both[0], null)) && /air base/i.test(basesTitle(both[0], null)), `a click there opens "${both && basesTitle(both[0], null)}"`);
  });

  run('real: why 1: a figure that moves a lot says why, and one that does not says nothing', () => {
    freshCampaign('EGY'); const week = (n: number) => useSimStore.setState({ gameHours: useSimStore.getState().gameHours + n * 168 });
    let s = snapshot(); week(1); closeTurn(s, 1); ok(Object.keys(useAccount.getState().why ?? {}).length === 0, `a quiet week explains nothing (${JSON.stringify(useAccount.getState().why)})`);
    s = snapshot(); const had = cash(); spendTreasury(1.8e9, 'arms'); week(1); closeTurn(s, 2);
    ok(had - cash() === 1.8e9 && /^Arms bought from abroad: −\$1\.8/.test(whyOf('money') ?? ''), `1.8 billion gone: "${whyOf('money')}"`);
    ok(useWeekCard.getState().sheet?.lines.some((l) => l.icon === 'money' && l.why === whyOf('money')) === true, 'and the paper of the week says it on the line itself');
    s = snapshot(); losePrestige(12, 'Broke a promise to Sudan'); week(1); closeTurn(s, 3); ok(whyOf('prestige') === 'Broke a promise to Sudan', `our name: "${whyOf('prestige')}"`);
    s = snapshot(); const steel = stockOf('EGY', 'STEEL'); spendBag('EGY', { STEEL: steel * 0.6 }, 'Building'); week(1); closeTurn(s, 4); ok(/^Building: −/.test(whyOf('STEEL') ?? ''), `steel: "${whyOf('STEEL')}"`);
    ok(whyOf('money') === undefined, 'last week’s reason does not stay');
  });
}
