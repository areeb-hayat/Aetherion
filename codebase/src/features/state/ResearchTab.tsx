/** Research as a tree of pictures: what we know, what is being studied, what can start and what must wait. One branch at a time; a click says what a step gives. */
import { yearsWord } from '@/lib/turnText';
import { useState } from 'react';
import { Button, Meter } from '@/ui/kit';
import { Tree } from '@/ui/kit/pictures';
import type { PaintedName } from '@/ui/icons/Painted';
import { useResearchStore, techTree, startResearch, researchRate, type TechView } from '@/store/research';
import { BUILDINGS } from '@/config/buildings';
import { purposeOf } from '@/config/purpose';
import { modelByCode } from '@/config/models';
import { isRetired } from '@/config/unitSpecs';
import { PLANTS } from '@/config/armsDictionary';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { studyInFactory, usePlants } from '@/store/plants';
import { useDay } from './common';

const ICON: Record<string, PaintedName> = {
  procurement: 'pay', prefab: 'build', framework: 'council', modular: 'p_homes', datacentres: 'hacking', verticalFarm: 'p_land', arcology: 'p_capital', hydrogen: 'POWER', carbonCapture: 'leak', fusion: 'spark', maglev: 'p_rail', satellites: 'world', spaceflight: 'p_space',
  reserves: 'recruit', massProduction: 'stocks', warEconomy: 'war', cyber: 'hacking', drones: 'drone', directedEnergy: 'spark', antiShip: 'aim', multirole: 'jet', bombers: 'jet', stealthFighter: 'jet', stealthBomber: 'jet', wingmen: 'drone', sixthGen: 'jet',
  mediumMissiles: 'strike', fastCruise: 'strike', longMissiles: 'strike', gliders: 'strike', frigates: 'ship', destroyers: 'ship', amphibious: 'land', navalReactors: 'URANIUM', submarines: 'sub', carriers: 'carrier', missileSubs: 'sub', battleTanks: 'armour', newTanks: 'armour', mobileGuns: 'gun', rocketGuns: 'shell', launchers: 'airdef',
  modernRifles: 'infantry', bodyArmour: 'forces', squadDrones: 'drone', smartRifles: 'aim',
};
type Side = 'home' | 'war' | 'arms';
const SIDES: Record<Side, { label: string; branches: readonly TechView['branch'][] }> = { home: { label: 'At home', branches: ['Cities', 'Power', 'Transport', 'Space'] }, war: { label: 'Security', branches: ['Security'] }, arms: { label: 'Arms', branches: ['Arms'] } };
/** building codes become names; unit codes have no name until those units exist */
const opens = (codes: readonly string[]) => codes.map((c) => Object.values(BUILDINGS).find((b) => b.code === c)?.name).filter(Boolean).join(', ');

export function ResearchTab({ nation }: { nation: string }) {
  useDay();
  useResearchStore((s) => s.current);
  usePlants((s) => s.lines); usePlants((s) => s.studies);
  const tree = techTree(nation), now = tree.find((t) => t.state === 'researching' && !t.at);
  const [side, setSide] = useState<Side>('home'), [at, setAt] = useState<string | null>(now?.id ?? null), [error, setError] = useState(''), [told, setTold] = useState('');
  const factory = (t: TechView) => BUILDING_BY_CODE.get(PLANTS[t.at!].code)!.name.toLowerCase();
  // a step whose groundwork lies in another branch stands here too, so that no line leads nowhere
  const mine = tree.filter((t) => SIDES[side].branches.includes(t.branch)), ids = new Set(mine.map((t) => t.id)), known = mine.filter((t) => t.state === 'known').length;
  const pick = tree.find((t) => t.id === at && ids.has(t.id)) ?? now ?? mine.find((t) => t.state === 'available');
  const wait = (t: TechView) => (t.state === 'known' ? 'known' : t.turns !== undefined && !t.why ? `${Math.max(1, Math.ceil(t.turns * (1 - t.progress)))} turns` : t.years !== undefined ? yearsWord(t.years) : /before (\d+)/.exec(t.why ?? '') ? `from ${/before (\d+)/.exec(t.why!)![1]}` : 'later');
  return (
    <>
      <p className="mb-3 text-th-row">{now ? <>Studying <b>{now.name}</b>, {yearsWord(now.years ?? 0)} to go.</> : <b className="text-th-war">Nothing is being studied.</b>} <span className="text-th-muted">{Math.round(researchRate(nation))} points a year; universities add more.</span></p>
      <div role="tablist" className="mb-3 grid grid-cols-3 gap-1">{(Object.keys(SIDES) as Side[]).map((s) => <button key={s} role="tab" data-noorder aria-selected={s === side} onClick={() => { setSide(s); setAt(null); }} className={`h-8 border-th border-th-line px-2 text-th-row font-semibold ${s === side ? 'bg-th-ink text-th-panel' : 'bg-th-panel hover:bg-th-header'}`}>{SIDES[s].label}</button>)}</div>
      {pick && ids.has(pick.id) && (
        <div data-testid="tech" className="mb-3 bg-th-header p-3">
          <p className="flex items-baseline justify-between gap-2"><b className="text-th-row">{pick.name}</b><span className="shrink-0 text-th-label text-th-muted">{wait(pick)}</span></p>
          <p className="text-th-row">{pick.says}</p>
          {opens(pick.unlocks) && <p className="text-th-label text-th-muted">Opens: {opens(pick.unlocks)}</p>}
          {pick.unlocks.map((c) => modelByCode.get(c)).filter((x) => x && !isRetired(x.code)).map((x) => <p key={x!.code} className="text-th-label"><b>{x!.name}.</b> {purposeOf(x!.code)}</p>)}
          {pick.at && pick.state !== 'known' && <p className="text-th-label text-th-muted">{pick.state === 'researching' ? `Our ${factory(pick)} works on it.` : `Worked out in ${/^[aeiou]/.test(factory(pick)) ? 'an' : 'a'} ${factory(pick)}, which makes nothing meanwhile.`}</p>}
          {pick.why && <p className="text-th-label text-th-muted">{pick.why}</p>}
          {pick.state === 'researching' && <Meter value={pick.progress} />}
          {pick.state === 'available' && <Button kind="primary" className="mt-2 w-full" data-order={`Study ${pick.name}`} onClick={() => { const r: { ok: boolean; reason?: string; where?: string } = pick.at ? studyInFactory(pick.id, nation) : startResearch(pick.id, nation); setError(r.ok ? '' : r.reason ?? ''); setTold(r.ok && r.where ? `The factory in ${r.where} starts on it.` : ''); }}>{pick.at ? 'Set a factory to work on it' : 'Study this'}</Button>}
          {told && !error && <p role="status" className="mt-1 text-th-label">{told}</p>}
          {error && <p role="status" className="mt-1 text-th-label text-th-war">{error}</p>}
        </div>
      )}
      <Tree nodes={mine.map((t) => ({ id: t.id, name: t.name, icon: ICON[t.id] ?? 'research', needs: t.needs, state: t.state, progress: t.progress, sub: wait(t) }))} picked={pick?.id ?? null} onPick={setAt} />
      <p className="mt-2 text-th-label text-th-muted">{known} of {mine.length} known.</p>
    </>
  );
}
