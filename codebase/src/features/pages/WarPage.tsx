/** One war, both sides facing each other: what it has cost (docs/SPEC_DOMINATION.md 12.3). Ours are counted, theirs are guesses and say so. */
import type { ReactNode } from 'react';
import { compact, money } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { DESIGNS, MISSILES, type MissileId } from '@/config/armsDictionary';
import { modelByCode } from '@/config/models';
import { shot, Shot, shotOfUnit } from '@/features/living/Shot';
import { LineChart } from '@/features/stats/charts';
import { colorsOf } from '@/features/hud/sides';
import { openPlace } from '@/store/desk';
import { closePage } from '@/store/pages';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useTimeline } from '@/store/timeline';
import { costOf, GEAR_KINDS, guessed, knownSide, useWarLosses, warLoss, worstBattles, type Tally } from '@/store/warLosses';
import { useWorldStore } from '@/store/worldStore';
import { useUIStore } from '@/store/uiStore';
import { Flag } from '@/ui/Flag';
import { HelpSide } from '@/features/war/HelpSide';
import { Sheet } from './PageHost';

const nation = (n: string) => useWorldStore.getState().nations.get(n), place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
export const Name = ({ id, right }: { id: string; right?: boolean }) => <span className={`flex items-center gap-2 ${right ? 'flex-row-reverse' : ''}`}><Flag iso2={nation(id)?.flag ?? null} className="h-6" /><b>{nation(id)?.name ?? id}</b></span>;

/** One line of the two columns: a number and a bar on each side of what is counted. */
export function Row({ label, art, left, right, colors, say = compact }: { label: string; art?: string; left: number; right: number; colors: readonly string[]; say?: (n: number) => string }) {
  const most = Math.max(left, right, 1);
  return (
    <li className="loss-row" data-loss={label}>
      <b>{say(left)}</b><i className="is-left"><i style={{ width: `${(100 * left) / most}%`, background: colors[0] }} /></i>
      <span className={art ? 'has-art' : ''}>{art && <Shot src={art} />}<span>{label}</span></span>
      <i><i style={{ width: `${(100 * right) / most}%`, background: colors[1] }} /></i><b>{say(right)}</b>
    </li>
  );
}

export function WarPage({ pk }: { pk: string }) {
  useWarLosses((s) => s.rev); useSimStore((s) => s.gameHours); useTimeline((s) => s.entries);
  const w = warLoss(pk); if (!w) { const live = useDiplomacyStore.getState().wars[pk]; return live ? <Sheet title={`${nation(live.attacker)?.name} against ${nation(live.defender)?.name}`} sub="Began this turn"><p>No news from the front yet.</p><HelpSide attacker={live.attacker} defender={live.defender} /></Sheet> : <Sheet title="The war is over"><p>Nothing was written down of it.</p></Sheet>; }
  // we stand on the left, whoever began it
  const flip = !knownSide(w, 'a') && knownSide(w, 'd'), L = flip ? 'd' : 'a', R = flip ? 'a' : 'd', names = { a: w.attacker, d: w.defender }, l = w[L], r = w[R], colors = colorsOf(names[L], names[R]).map((c) => `color-mix(in oklab, ${c} 76%, #231d18)`), sure = [knownSide(w, L), knownSide(w, R)];
  const now = useSimStore.getState().gameHours, turns = Math.max(0, ((w.end ?? now) - w.since) / 24), num = (k: string, f: (t: Tally) => number): { left: number; right: number } => ({ left: guessed(w, L, k, f(l)), right: guessed(w, R, k, f(r)) });
  // the line of a side we only guess at is off by as much as its number is
  const off = (s: 'a' | 'd') => (w[s].killed >= 1 ? guessed(w, s, 'killed', w[s].killed) / w[s].killed : 1), line = (s: 'a' | 'd') => w.line.map((p) => p[s === 'a' ? 1 : 2] * off(s));
  const kind = (t: Tally, has: (type: string) => boolean) => Object.entries(t.gear).reduce((n, [c, v]) => n + (has(modelByCode.get(c)?.type ?? '') ? v : 0), 0);
  const gear = GEAR_KINDS.map((g) => ({ ...g, ...num(g.id, (t) => kind(t, g.has)) })).filter((g) => g.left + g.right > 0);
  const most = (has: (type: string) => boolean, show: string) => Object.entries(l.gear).concat(Object.entries(r.gear)).filter(([c]) => has(modelByCode.get(c)?.type ?? '')).sort((a, b) => b[1] - a[1])[0]?.[0] ?? show;
  const art = (code: string) => { const m = modelByCode.get(code); return m ? shotOfUnit({ type: m.type, model: m.code }) : ''; };
  const fired = [...new Set([...Object.keys(l.missiles), ...Object.keys(r.missiles)])] as MissileId[], battles = worstBattles(w);
  const name = useTimeline.getState().entries.filter((e) => e.record?.kind === 'war' && e.record.attacker === w.attacker && e.record.defender === w.defender).pop()?.name;
  const go = (pid: number) => { closePage(); useUIStore.getState().select(pid); openPlace('overview'); };
  const Towns = ({ t, right }: { t: Tally; right?: boolean }): ReactNode => <div className={right ? 'text-right' : ''}><b className="loss-count">{t.towns.length}</b><p>{t.towns.slice(-8).map((pid) => <button key={pid} data-plain data-noorder type="button" className="loss-town" onClick={() => go(pid)}>{place(pid)}</button>)}{t.towns.length > 8 && <span>and {t.towns.length - 8} more</span>}</p></div>;
  return (
    <Sheet title={name ?? `${nation(w.attacker)?.name} against ${nation(w.defender)?.name}`} sub={w.end === undefined ? `Began ${turns < 7 ? 'this turn' : `${turnWord(turns)} ago`}` : `Over, after ${turnWord(turns)}`}>
      <div className="loss" data-testid="war-losses">
        <div>
          <header className="loss-sides"><Name id={names[L]} /><small>{sure.every(Boolean) ? '' : sure[0] ? 'Theirs are estimates' : sure[1] ? '' : 'All of it is an estimate'}</small><Name id={names[R]} right /></header>
          <ul>
            <Row label="Soldiers killed" {...num('killed', (t) => t.killed)} colors={colors} /><Row label="Wounded" {...num('wounded', (t) => t.wounded)} colors={colors} /><Row label="Taken prisoner" {...num('prisoners', (t) => t.prisoners)} colors={colors} />
            <Row label="Civilians killed" {...num('civilians', (t) => t.civilians)} colors={colors} />
            {gear.map((g) => <Row key={g.id} label={g.label} art={art(most(g.has, g.show))} left={g.left} right={g.right} colors={colors} />)}
            {fired.map((id) => <Row key={id} label={`${MISSILES[id]?.name ?? DESIGNS[id]?.name ?? 'Missile'}s fired`} art={shot(MISSILES[id]?.as === 'CRUISE' ? 'cruise' : 'ballistic')} {...num(id, (t) => t.missiles[id] ?? 0)} colors={colors} />)}
            <Row label="Money: weapons and works lost" {...num('money', costOf)} colors={colors} say={money} />
          </ul>
        </div>
        <aside>
          {w.end === undefined && <HelpSide attacker={w.attacker} defender={w.defender} />}
          <section><h2>Killed, turn by turn</h2><LineChart xs={w.line.map((p) => p[0])} fmt={compact} xfmt={(v) => `Turn ${Math.round(v) + 1}`} series={[{ label: nation(names[L])?.name ?? '', color: colors[0], values: line(L) }, { label: nation(names[R])?.name ?? '', color: colors[1], values: line(R) }]} />
            <p className="loss-key"><i style={{ background: colors[0] }} />{nation(names[L])?.name}<i style={{ background: colors[1] }} />{nation(names[R])?.name}</p></section>
          <section><h2>Towns lost</h2><div className="loss-towns"><Towns t={l} /><Towns t={r} right /></div></section>
          <section><h2>The worst battles</h2>{battles.length ? <ol className="loss-battles">{battles.map((b) => { const ours = b.record.attacker === names[L] ? ['attackerMilitary', 'defenderMilitary'] as const : ['defenderMilitary', 'attackerMilitary'] as const; return (
            <li key={b.id}><button data-plain data-noorder type="button" onClick={() => b.pid !== undefined && go(b.pid)}><b>{b.name}</b><small>{turnWord(b.record.days)}, {b.record.resolution}</small><span><i style={{ background: colors[0] }} />{compact(b.record.casualties[ours[0]])}<i style={{ background: colors[1] }} />{compact(b.record.casualties[ours[1]])}</span></button></li>); })}</ol> : <p>No battle has been fought to its end yet.</p>}</section>
        </aside>
      </div>
    </Sheet>
  );
}
