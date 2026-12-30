/** The orders of an army group (docs/SPEC_DOMINATION.md 5.2): a front drawn on the map, one order, and the odds under which it does not attack. On the table as small sheets, in the war's page as a block. */
import { useState } from 'react';
import { AIMS, STANDING, type GroupAim } from '@/config/govern';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { Button } from '@/ui/kit';
import { foesWeFace, freeName, generals, giveBack, groupOf, groupOnFront, keepGroup, orderGroup, setMark, useStanding, type Group } from '@/store/standing';
import { drawFront, frontWords } from '@/store/frontDraw';
import { frontierWith } from '@/store/landWar';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { order } from '@/store/undo';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { tell } from './orderMove';

const ICON: Record<GroupAim, PaintedName> = { hold: 'dig', push: 'move', back: 'expel' };
const say = (g: Group, aim: GroupAim) => order(`${g.name}: ${AIMS[aim].label.toLowerCase()}`, () => { const r = orderGroup(g.name, aim); if (!r.ok) tell(r.reason ?? 'Not possible', '', 'HIGH'); });
const atWar = () => foesWeFace(playerActor() ?? '').length > 0;
/** "Hold, from Lahore to Kasur, led by Asim Raza." */
export function groupSays(g: Group): string {
  const who = generals().find((x) => x.slot === g.slot)?.name;
  return g.aim && g.line ? `${AIMS[g.aim].label}, ${frontWords(g.line)}${who ? `, led by ${who}` : ''}.` : 'No front yet: draw one, and it takes its place along it by itself.';
}
const outOf = (g: Group) => { const apart = useStanding.getState().apart; return g.ids.filter((id) => apart[id]); };

/** On the table, while its units are picked together. */
export function GroupOrders({ ids }: { ids: string[] }) {
  const groups = useStanding((s) => s.groups); useStanding((s) => s.apart); useDiplomacyStore((s) => s.rev);
  const g = groups.find((x) => x.ids.length === ids.length && x.ids.every((id) => ids.includes(id))), tile = 'paper sheet-press verb';
  if (!g) return <div className="felt-run hud-run"><button data-plain data-testid="make-group" className={`${tile} verb-main`} onClick={() => { const name = freeName(); order(`Made the ${name.toLowerCase()}`, () => keepGroup(name, ids)); }}><Painted name="soldiers" size={32} /><b>Make them a group</b><span>One front and one order for all</span></button></div>;
  const out = outOf(g), mark = g.mark ?? STANDING.mark, next = STANDING.marks[(STANDING.marks.indexOf(mark) + 1) % STANDING.marks.length];
  return (
    <div data-testid="group-orders" className="felt-run hud-run">
      <button data-noorder data-plain data-testid="draw-front" className={`${tile} ${g.line ? '' : 'verb-main'}`} onClick={() => drawFront(g.name)}><Painted name="map" size={32} /><b>{g.line ? 'Another front' : 'Draw its front'}</b><span>Draw a line over the map</span></button>
      {(Object.keys(AIMS) as GroupAim[]).map((k) => { const why = !g.line ? 'Draw its front first' : k !== 'hold' && !atWar() ? 'We are at peace' : null; return <button key={k} data-plain data-testid={`aim-${k}`} aria-pressed={g.aim === k} aria-disabled={!!why} title={why ?? AIMS[k].says} onClick={why ? undefined : () => say(g, k)} className={`${tile} ${why ? 'tile-off' : ''} ${g.aim === k ? 'verb-main' : ''}`}><Painted name={ICON[k]} size={32} /><b>{AIMS[k].label}</b><span>{why ?? AIMS[k].says}</span></button>; })}
      <button data-plain data-testid="group-mark" className={tile} title="Click for the next step" onClick={() => order(`${g.name} attacks from ${Math.round(next * 10)} in 10`, () => setMark(g.name, next))}><Painted name="aim" size={32} /><b>{Math.round(mark * 10)} in 10</b><span>Attacks only with this chance to win</span></button>
      {out.length > 0 && <button data-plain data-testid="give-back" className={tile} onClick={() => order(`Gave ${out.length} back to the ${g.name.toLowerCase()}`, () => giveBack(out))}><Painted name="soldiers" size={32} /><b>Give {out.length} back</b><span>You ordered them by hand</span></button>}
    </div>
  );
}
/** On a unit's sheet: whose group it is in, and whether it follows its order. */
export function InGroup({ id }: { id: string }) {
  const apart = useStanding((s) => !!s.apart[id]), g = useStanding(() => groupOf(id)); if (!g) return null;
  return <button data-plain={apart ? undefined : true} data-noorder={apart ? undefined : true} data-testid="in-group" className="head-more" onClick={() => (apart ? order(`Gave it back to the ${g.name.toLowerCase()}`, () => giveBack([id])) : useUnitMarkerStore.getState().setGroup(g.ids))}>{apart ? `Give it back to ${g.name}` : `Of ${g.name}`}</button>;
}

/** Every group of ours, in the war's page. */
export function ArmyGroups({ me }: { me: string }) {
  const groups = useStanding((s) => s.groups), [msg, setMsg] = useState(''); useStanding((s) => s.apart); useDiplomacyStore((s) => s.rev); useUnitStore((s) => s.rev);
  const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, foes = foesWeFace(me).filter((f) => frontierWith(me, f.foe).length);
  return (
    <div className="space-y-3" data-testid="army-groups">
      {!groups.length && <p className="text-th-row text-th-muted">No army group yet. Draw a box round brigades on the map with the right mouse button and make them a group: it gets a front and one order, and does the rest every turn.</p>}
      {groups.map((g) => { const out = outOf(g), mark = g.mark ?? STANDING.mark; return (
        <div key={g.name} className="space-y-2 border-b border-th-hair pb-3 last:border-b-0">
          <button data-noorder data-plain className="flex w-full items-baseline justify-between gap-2 text-left" onClick={() => { useUIStore.setState({ topic: null, thing: null, selectedProvinceId: null }); useUnitMarkerStore.getState().setGroup(g.ids); }}><b className="text-th-row">{g.name}</b><span className="text-th-label text-th-muted">{g.ids.length} {g.ids.length === 1 ? 'unit' : 'units'}</span></button>
          <p className="text-th-label">{groupSays(g)}{out.length ? ` ${out.length} under your own hand.` : ''}</p>
          <div className="flex flex-wrap gap-2">
            <Button icon="map" onClick={() => drawFront(g.name)}>{g.line ? 'Another front' : 'Draw its front'}</Button>
            {g.line && (Object.keys(AIMS) as GroupAim[]).map((k) => <Button key={k} icon={ICON[k]} kind={g.aim === k ? 'primary' : 'secondary'} title={AIMS[k].says} onClick={() => say(g, k)}>{AIMS[k].label}</Button>)}
            {out.length > 0 && <Button onClick={() => giveBack(out)}>Give {out.length} back</Button>}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-th-label"><span className="mr-1">Attacks from</span>{STANDING.marks.map((m) => <button key={m} data-plain aria-pressed={m === mark} onClick={() => setMark(g.name, m)} className={`min-h-8 border border-th-hair px-2 font-semibold ${m === mark ? 'bg-th-action text-th-onAction' : 'hover:bg-th-header'}`}>{Math.round(m * 10)} in 10</button>)}</div>
        </div>
      ); })}
      {foes.map((f) => <Button key={f.foe} className="w-full" onClick={() => order(`Made a group against ${nm(f.foe)}`, () => { const r = groupOnFront(f.foe); setMsg(r.ok ? '' : r.reason ?? ''); })}>Make a group of the free brigades facing {nm(f.foe)}</Button>)}
      {msg && <p role="status" className="text-th-label text-th-war">{msg}.</p>}
    </div>
  );
}
