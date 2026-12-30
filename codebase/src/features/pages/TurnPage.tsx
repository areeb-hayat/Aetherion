/** The turn that has just passed, on one page (docs/SPEC_DOMINATION.md 11.3): what waits, what happened, what it cost. Every line leads to its thing. */
import { compact } from '@/lib/format';
import { closePage } from '@/store/pages';
import { useTurnReport, type ReportLine } from '@/store/turnReport';
import { useSettingsStore } from '@/store/settingsStore';
import { useWorldStore } from '@/store/worldStore';
import { colorsOf } from '@/features/hud/sides';
import { follow } from '@/features/hud/follow';
import { playerActor } from '@/store/diplomacyStore';
import { Flag } from '@/ui/Flag';
import { Painted } from '@/ui/icons/Painted';
import { openTopic } from '@/store/askOrder';
import { Sheet } from './PageHost';
import { Name, Row } from './WarPage';

const TONE = { 1: 'text-th-good', 0: '', [-1]: 'text-th-war' } as const;
function Line({ l }: { l: ReportLine }) {
  const flag = l.flag && useWorldStore.getState().nations.get(l.flag)?.flag;
  return (
    <li><button data-noorder data-plain type="button" data-testid="turn-line" onClick={() => { closePage(); follow(l); }}>
      {flag ? <Flag iso2={flag} className="h-6" /> : <Painted name={l.icon} size={24} />}<span>{l.says}{l.why && <small>{l.why}</small>}</span>{l.ask ? <b className="week-ask">{l.ask}</b> : l.value && <b className={TONE[l.tone]}>{l.value}</b>}
    </button></li>
  );
}

export function TurnPage() {
  const r = useTurnReport((s) => s.now), on = useSettingsStore((s) => s.turnPage), set = useSettingsStore((s) => s.set), me = playerActor();
  if (!r || !me) return <Sheet title="The turn"><p>Nothing to report yet. End a turn first.</p></Sheet>;
  const side = r.parts.filter((p) => p.id === 'answer' || p.id === 'short' || p.id === 'money'), main = r.parts.filter((p) => !side.includes(p)), t = r.toll, colors = t && colorsOf(me, t.foe).map((c) => `color-mix(in oklab, ${c} 76%, #231d18)`);
  const part = (p: (typeof r.parts)[number]) => (
    <section key={p.id} data-testid={`turn-${p.id}`} className={`turn-part is-${p.id}`}><h2>{p.title}</h2><ul>{p.lines.map((l, i) => <Line key={i} l={l} />)}</ul>
      {p.more > 0 && <button data-noorder data-plain type="button" className="turn-more" onClick={() => { closePage(); openTopic(p.id === 'answer' ? 'waiting' : 'briefing'); }}>And {p.more} more</button>}</section>
  );
  return (
    <Sheet title={`Turn ${r.turn}`} sub={r.date} foot={<><label className="turn-auto"><input type="checkbox" checked={on} onChange={(e) => set({ turnPage: e.target.checked })} />Open this page by itself when something big happened</label><button type="button" data-plain data-noorder className="page-go" data-testid="turn-go" onClick={closePage}>Go on</button></>}>
      <div className="told">
        <div>
          {t && colors && <section className="turn-part" data-testid="turn-toll"><header className="loss-sides"><Name id={me} /><small>This turn. Theirs are estimates</small><Name id={t.foe} right /></header>
            <ul><Row label="Soldiers killed" left={t.ours.killed} right={t.theirs.killed} colors={colors} say={(n) => compact(Math.round(n))} /><Row label="Civilians killed" left={t.ours.civilians} right={t.theirs.civilians} colors={colors} say={(n) => compact(Math.round(n))} /><Row label="Machines lost" left={t.ours.machines} right={t.theirs.machines} colors={colors} say={(n) => compact(Math.round(n))} /></ul></section>}
          <div className="turn-main">{main.map(part)}{!main.length && !t && <p>A quiet turn.</p>}</div>
        </div>
        <aside>{side.map(part)}</aside>
      </div>
    </Sheet>
  );
}
