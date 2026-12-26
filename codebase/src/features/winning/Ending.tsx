/** The end of a campaign (docs/SPEC_SHIP.md 10): who won and how, the map then and now, our story, the records and a rank. Then the menu, or play on. */
import { useEffect, useRef, useState } from 'react';
import { PROJECTS, type ProjectId } from '@/config/projects';
import { VICTORIES } from '@/config/victories';
import { MAP_LIGHT } from '@/config/mapLook';
import { useSettingsStore } from '@/store/settingsStore';
import { compact, gameDate, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { mapControl } from '@/map/mapControl';
import { CharacterRenderer } from '@/features/theatre/CharacterRenderer';
import { asPersonality } from '@/features/theatre/people';
import { playerActor } from '@/store/diplomacyStore';
import { legacyView } from '@/store/legacy';
import { aimsNow, gloryOf, gloryTable } from '@/store/aims';
import { officeHolder } from '@/store/peopleViews';
import { doneBy } from '@/store/projects';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useTurns } from '@/store/turns';
import { timeline } from '@/store/timeline';
import { ownersThen, playOn, table, useVictories } from '@/store/victories';
import { useWorldStore } from '@/store/worldStore';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { Button, Modal } from '@/ui/kit';
import { Line } from '@/ui/kit/pictures';
import { FlagOf, Lane, nameOf } from './Winning';

const W = 460, H = 236, RES = 2, STEP = 2500;
/** The world in its owners' colours. */
function World({ owner, label }: { owner: (pid: number) => string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d'); if (!g) return;
    const { provinces, nations } = useWorldStore.getState(), all = [...provinces.values()].filter((p) => !p.isSea && p.centroid);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, timer = 0;
    for (const { centroid: [x, y] } of all) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const k = Math.min((W - 12) / (x1 - x0), (H - 12) / (y1 - y0)), ox = (W - (x1 - x0) * k) / 2, oy = (H - (y1 - y0) * k) / 2;
    g.setTransform(RES, 0, 0, RES, 0, 0); g.fillStyle = MAP_LIGHT[useSettingsStore.getState().light].sea; g.fillRect(0, 0, W, H); g.lineWidth = 0.3;
    const paint = (from: number) => {
      for (const p of all.slice(from, from + STEP)) {
        const c = nations.get(owner(p.id))?.color ?? '#8a8a80'; g.fillStyle = c; g.strokeStyle = c; g.beginPath();
        for (const loop of mapControl.outline(p.id)) { loop.forEach(([x, y], i) => { const px = ox + (x - x0) * k, py = H - oy - (y - y0) * k; if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.closePath(); }
        g.fill(); g.stroke();
      }
      if (from + STEP < all.length) timer = window.setTimeout(() => paint(from + STEP), 0);
    };
    paint(0);
    return () => window.clearTimeout(timer);
  }, [owner]);
  return <figure className="min-w-0 flex-1"><canvas ref={ref} width={W * RES} height={H * RES} role="img" aria-label={label} className="block w-full border border-th-line" /><figcaption className="mt-1 text-center text-th-label font-semibold">{label}</figcaption></figure>;
}

const RANKS: [number, string][] = [[85, 'One for the history books'], [70, 'A great government'], [55, 'A good government'], [40, 'Remembered with mixed feelings'], [0, 'Better forgotten']];
const STORY: Partial<Record<string, PaintedName>> = { war: 'war', diplomacy: 'talk', politics: 'council', people: 'people' };
const PAGES = ['The end', 'Then and now', 'Our story', 'Our glory'] as const;

export function Ending() {
  const won = useVictories((s) => s.won), on = useVictories((s) => s.on), playing = useTurns((s) => s.running), [page, setPage] = useState(0), then = useRef<Map<number, string> | null>(null);
  const show = !!won && !on && !playing;
  useEffect(() => { if (show && useSimStore.getState().speed !== 0) useSimStore.getState().setSpeed(0); }, [show]);
  const oThen = useRef((pid: number) => (then.current ??= ownersThen()).get(pid) ?? ''), oNow = useRef((pid: number) => useWorldStore.getState().provinces.get(pid)?.nationId ?? '');
  if (!show || !won) return null;
  const me = playerActor() ?? '', us = won.nation === me, V = VICTORIES[won.victory], s = useVictories.getState(), view = legacyView(me), glory = gloryOf(me), rank = RANKS.find(([at]) => glory.total >= at)![1], place = gloryTable().findIndex((g) => g.nation === me) + 1, aims = aimsNow();
  const races = s.past.filter((x) => x.end === 'won' || x.end === 'caught').length, works = Object.keys(doneBy(me)).length, turns = Math.round((won.at - (s.start?.at ?? 0)) / 168);
  const marks: { at: number; icon: PaintedName; says: string }[] = [
    ...timeline({ nation: me, limit: 400 }).entries.filter((e) => e.importance >= 2).map((e) => ({ at: e.at, icon: STORY[e.category] ?? 'chronicle' as PaintedName, says: e.name })),
    ...s.past.map((x) => ({ at: x.at, icon: 'goal' as PaintedName, says: `${x.says}: ${x.end === 'won' || x.end === 'caught' ? 'we won' : x.end === 'lost' ? `${nameOf(x.rival)} won` : x.end === 'shared' ? 'shared' : 'nobody won'}` })),
    ...Object.entries(doneBy(me)).map(([w, at]) => ({ at: at!, icon: PROJECTS[w as ProjectId].icon, says: `${PROJECTS[w as ProjectId].label} is finished` })),
  ].sort((a, b) => a.at - b.at);
  const told = marks.filter((_, i) => i % Math.max(1, Math.ceil(marks.length / 8)) === 0).slice(0, 8);
  const f0 = s.start, f1 = s.facts[me];
  const Rec = ({ icon, label, value }: { icon: PaintedName; label: string; value: string }) => <li className="flex items-center gap-3 border-b border-th-hair py-2 last:border-b-0"><Painted name={icon} size={24} /><span className="flex-1 text-th-row">{label}</span><b className="text-th-row tabular-nums">{value}</b></li>;
  const last = page === PAGES.length - 1;
  return (
    <Modal title={us ? `We win ${V.won}` : `${nameOf(won.nation)} wins ${V.won}`} width="62rem" footer={
      <div className="flex w-full items-center gap-3">
        <span className="flex flex-1 gap-2" aria-label={`Page ${page + 1} of ${PAGES.length}`}>{PAGES.map((p, i) => <button key={p} data-noorder onClick={() => setPage(i)} aria-current={i === page} className={`min-h-8 px-3 text-th-label ${i === page ? 'bg-th-ink text-th-panel' : 'text-th-muted hover:bg-th-header'}`}>{p}</button>)}</span>
        <Button data-noorder onClick={() => useSessionStore.getState().quitToMenu()}>Main menu</Button>
        <Button data-noorder kind={last ? 'primary' : 'secondary'} onClick={playOn}>Play on</Button>
        {!last && <Button data-noorder kind="primary" onClick={() => setPage(page + 1)}>Next</Button>}
      </div>}>
      <div data-testid="ending" className="min-h-[22rem]">
        {page === 0 && <div className="flex gap-6">
          <CharacterRenderer person={asPersonality(officeHolder(won.nation, 'head'))} bust expression={us ? 'happy' : 'smug'} className="h-80 w-72 shrink-0 border border-th-line bg-th-header" />
          <div className="min-w-0 flex-1 space-y-4">
            <p className="flex items-center gap-3"><Painted name={V.icon} size={48} /><FlagOf n={won.nation} className="h-10" /></p>
            <p className="font-title text-th-screen leading-tight">{gameDate(won.at)}: {us ? 'the world looks to us.' : `the world looks to ${nameOf(won.nation)}.`}</p>
            <p className="text-th-row">It took {turnsText(turns)}. The rule was: {V.how[0].toLowerCase() + V.how.slice(1)}</p>
            <p className="text-th-row">{us ? 'Nobody else came as far. What we built stands, and the game may go on as long as we like.' : `Glory counts from where each of us began: ours is ${glory.total} of 100. The world goes on, and so may we.`}</p>
            <div className="border-t border-th-hair pt-3"><p className="mb-1 text-th-row font-semibold">How close the others came</p>{table(won.victory).filter((r) => r.nation !== won.nation).slice(0, 3).map((r) => <Lane key={r.nation} s={r} />)}</div>
          </div>
        </div>}
        {page === 1 && <><div className="flex gap-4"><World owner={oThen.current} label={gameDate(s.start?.at ?? 0)} /><World owner={oNow.current} label={gameDate(won.at)} /></div>
          <ul className="mt-4 grid grid-cols-3 gap-x-6"><Rec icon="map" label="Our land, of the world" value={`${((f0?.land ?? 0) * 100).toFixed(1)}% → ${((f1?.land ?? 0) * 100).toFixed(1)}%`} /><Rec icon="money" label="Our output" value={`${money(f0?.gdp ?? 0)} → ${money(f1?.gdp ?? 0)}`} /><Rec icon="prestige" label="Our name" value={`${Math.round(s.story[0]?.name ?? 0)} → ${Math.round(f1?.fame ?? 0)}`} /></ul></>}
        {page === 2 && <div className="flex gap-6">
          <ol className="min-w-0 flex-1">{told.map((e) => <li key={`${e.at}${e.says}`} className="flex items-center gap-3 border-b border-th-hair py-2 last:border-b-0"><Painted name={e.icon} size={24} /><span className="min-w-0 flex-1 text-th-row leading-tight">{e.says}</span><span className="shrink-0 text-th-label text-th-muted">{gameDate(e.at)}</span></li>)}{!told.length && <li className="text-th-row text-th-muted">Quiet years.</li>}</ol>
          <div className="w-96 shrink-0 space-y-4"><Line label="Output" show={money} points={s.story.map((p) => ({ t: p.at, v: p.gdp }))} /><Line label="Our name in the world" show={(v) => String(Math.round(v))} points={s.story.map((p) => ({ t: p.at, v: p.name }))} /></div>
        </div>}
        {page === 3 && <div className="flex gap-6">
          <div className="w-72 shrink-0 text-center"><p className="text-th-display">{glory.total}</p><p className="text-th-label text-th-muted">of 100</p><p className="mt-2 font-title text-th-screen leading-tight">{rank}</p><ul className="mt-4 text-left">{glory.parts.map((c) => <li key={c.id} title={c.says} className="flex justify-between border-b border-th-hair py-1 text-th-row last:border-b-0"><span>{c.label}</span><b className="tabular-nums">{c.points} of {c.of}</b></li>)}</ul></div>
          <ul className="min-w-0 flex-1">{aims.map((a) => <li key={a.says} className="flex items-center gap-3 border-b border-th-hair py-2"><Painted name={a.icon} size={24} /><span className="flex-1 text-th-row">{a.says}</span><b className={`text-th-row ${a.done ? 'text-th-good' : 'text-th-muted'}`}>{a.done ? 'Done' : `${Math.round(a.progress * 100)}%`}</b></li>)}<Rec icon="prestige" label="Glory, among us and our rivals" value={`${place} of ${gloryTable().length}`} /><Rec icon="goal" label="Races won against rivals" value={`${races} of ${s.past.length}`} /><Rec icon="build" label="National projects finished" value={String(works)} /><Rec icon="war" label="Wars won and lost" value={`${view.wars?.won ?? 0} and ${view.wars?.lost ?? 0}`} /><Rec icon="people" label="Our people, of the world" value={`${((f1?.people ?? 0) * 100).toFixed(1)}%`} /><Rec icon="council" label="Votes that go our way" value={`${((f1?.votes ?? 0) * 100).toFixed(1)}%`} /><Rec icon="chronicle" label="Turns played" value={compact(turns)} /></ul>
        </div>}
      </div>
    </Modal>
  );
}
