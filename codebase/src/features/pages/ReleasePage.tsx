/** Letting land go as a country of its own (docs/SPEC_DOMINATION.md 14A.6, SPEC_REALISM 7.3): its land, chosen on the map, who it is to be, and what we give up and keep. */
import { useMemo, useState } from 'react';
import type { FlagDesign } from '@/config/flagParts';
import { FlagSvg } from '@/features/flags/FlagSvg';
import { drawFlag } from '@/features/flags/flagStore';
import { compact, money } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { peopleName } from '@/sim/peoples';
import { neighbours } from '@/sim/graph';
import { playerActor } from '@/store/diplomacyStore';
import { closePage, openPage } from '@/store/pages';
import { mixOf, topOf } from '@/store/peoples';
import { startPick, type PickGroup } from '@/store/pickLand';
import { peopleOf } from '@/store/provinceLife';
import { candidates, landAround, ownCost, release, releaseWhyNot } from '@/store/release';
import { outputOfProvince } from '@/store/townLife';
import { order } from '@/store/undo';
import { controllerOf } from '@/store/unitStore';
import { useUIStore } from '@/store/uiStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';
import { LandSketch } from './LandSketch';
import { Sheet } from './PageHost';

const sum = (pids: readonly number[], f: (p: number) => number): number => pids.reduce((n, p) => n + f(p), 0);
/** The land around a province where the same people is the greater part, as far as it hangs together and is ours. */
function kinLand(pid: number): PickGroup | null {
  const t = topOf(pid), own = playerActor(), P = useWorldStore.getState().provinces; if (!t) return null;
  const seen = new Set([pid]), todo = [pid]; while (todo.length) for (const q of neighbours(todo.pop()!)) if (!seen.has(q) && P.get(q)?.nationId === own && !P.get(q)!.isSea && topOf(q)?.c === t.c) { seen.add(q); todo.push(q); }
  return { label: `All of the ${peopleName(t.c)} land`, pids: [...seen] };
}
function pickOnMap(pids: readonly number[]): void {
  const own = playerActor() ?? '', w = useWorldStore.getState().provinces, all = provincesOf(own), whole = sum(all, peopleOf), first = pids[0], kin = first === undefined ? null : kinLand(first), taken = first === undefined ? [] : landAround(first);
  const back = (l: readonly number[]) => openPage({ kind: 'release', pids: l });
  startPick({
    title: 'Which land goes', says: 'Click provinces to take them in or leave them out. They must hang together, without our capital.', had: pids, can: new Set(all.filter((p) => !w.get(p)?.isSea && controllerOf(p) === own)),
    why: (l) => releaseWhyNot(l), groups: [...(taken.length > 1 ? [{ label: 'All we conquered here', pids: taken }] : []), ...(kin && kin.pids.length > 1 ? [kin] : [])],
    facts: (l) => [{ label: 'Provinces', value: String(l.length) }, { label: 'People', value: `${compact(sum(l, peopleOf))}, ${Math.round((100 * sum(l, peopleOf)) / Math.max(1, whole))}%` }, { label: 'They make in a year', value: money(sum(l, outputOfProvince)) }, { label: 'Prestige', value: ownCost(l) ? `−${ownCost(l)}` : '0', bad: ownCost(l) > 0 }],
    done: back, cancel: () => back(pids),
  });
}

export function ReleasePage({ pids }: { pids: readonly number[] }) {
  const cands = useMemo(() => candidates(pids), [pids]), [key, setKey] = useState<string | null>(null), pick = cands.find((c) => c.key === key) ?? cands[0], [own, setOwn] = useState<string | null>(null), [drawn, setDrawn] = useState<FlagDesign | null>(null), [msg, setMsg] = useState<string | null>(null);
  const name = own ?? pick?.name ?? '', design = drawn ?? pick?.design ?? null, why = releaseWhyNot(pids), cost = ownCost(pids), w = useWorldStore.getState(), us = playerActor() ?? '', all = provincesOf(us), people = sum(pids, peopleOf), makes = sum(pids, outputOfProvince);
  const folk = new Map<string, number>(); for (const p of pids) for (const m of mixOf(p)) folk.set(m.c, (folk.get(m.c) ?? 0) + m.share * peopleOf(p)); const top = [...folk].sort((a, b) => b[1] - a[1]).slice(0, 4), drawing = useUIStore((s) => s.flagMakerOpen);
  const go = () => { let r: ReturnType<typeof release> = { ok: false }; order(`Release ${name}`, () => (r = release(pids, { name, design, real: pick?.real }))); if (r.ok) closePage(); else setMsg(r.reason ?? null); };
  return (
    <div hidden={drawing} className="contents"><Sheet title="Release as a country" sub={`${pids.length} ${pids.length === 1 ? 'province' : 'provinces'}`} foot={<><p role="status" className={why || msg ? 'text-th-war' : ''}>{why ?? msg ?? (cost ? `It was always ours: ${cost} points of prestige` : 'Its anger at us ends today')}</p><button data-plain type="button" className="page-two" onClick={closePage}>Keep it</button><button data-plain type="button" className="page-go" data-testid="release-go" disabled={!!why || !name.trim()} onClick={go}>Release {name}</button></>}>
      <div className="deed" data-testid="release-sheet">
        <section><h2>Its land</h2>{pids.length > 0 && <LandSketch pids={pids} label={`The land of ${name}`} />}<button data-plain data-noorder type="button" data-testid="release-map" className="page-two mt-4 w-full" onClick={() => pickOnMap(pids)}>Choose on the map</button></section>
        <section><h2>What we let go</h2><ul className="raise-list">
          <li><span>People</span><b>{compact(people)}, {Math.round((100 * people) / Math.max(1, sum(all, peopleOf)))}% of ours</b></li>
          <li><span>They make in a year</span><b>{money(makes)}, {Math.round((100 * makes) / Math.max(1, sum(all, outputOfProvince)))}% of ours</b></li>
          {top.map(([c, n]) => <li key={c}><span>{peopleName(c)}</span><b>{Math.round((100 * n) / Math.max(1, people))}%</b></li>)}
          <li><span>Prestige</span><b className={cost ? 'text-th-war' : ''}>{cost ? `−${cost}` : 'None'}</b></li>
        </ul><p className="raise-says mt-4">It starts as our vassal: it pays us tribute, starts no wars and joins ours. We may set it free later, or take it back in after {turnWord(182)}.</p></section>
        <section><h2>Which country</h2><div className="deed-fates">{cands.map((c) => <button key={c.key} data-plain type="button" aria-pressed={pick?.key === c.key} className="deed-fate" onClick={() => { setKey(c.key); setOwn(null); setDrawn(null); }}><span className="w-9 shrink-0">{c.real ? <Flag iso2={w.nations.get(c.real)?.flag ?? null} className="h-6" /> : c.design && <FlagSvg design={c.design} className="h-6" />}</span><span><b>{c.name}</b><small>{c.says}</small></span></button>)}</div>
          {pick && !pick.real && <><input aria-label="Its name" className="deed-name" value={name} maxLength={28} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => setOwn(e.target.value)} /><div className="mt-4 flex items-center gap-4">{design && <FlagSvg design={design} className="h-14" />}<button data-plain data-noorder type="button" className="page-two" onClick={() => drawFlag({ start: design ?? undefined, label: `Give it to ${name || 'the new country'}`, note: 'The flag of the country we let go.', use: setDrawn })}>Draw its flag</button></div></>}</section>
      </div>
    </Sheet></div>
  );
}
