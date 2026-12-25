/**
 * What stands between us and a country (S13): how each sees the other, treaties and sanctions in force, who else it likes or loathes, and what we can do
 * to it now, each with its price. What cannot be done is folded away with the reason. War asks in the same bar at the bottom as every other order.
 * A dependency without its own foreign policy sees the relations its sovereign holds, and the acts are its sovereign's.
 */
import { useMemo, useState } from 'react';
import { turnWord } from '@/lib/turnText';
import { useUIStore } from '@/store/uiStore';
import { usePretexts, pretextOptions, startPretext, PRETEXT } from '@/store/pretexts';
import { useSimStore } from '@/store/simStore';
import { gameDate, money } from '@/lib/format';
import { Button, Section } from '@/ui/kit';
import { stance, pairKey, dirKey } from '@/sim/diplomacy';
import { defendersOf } from '@/store/diplomacyViews';
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { effectiveForeignPolicyNation, controls, sovereignOf, isDependency, isSovereign, sovereigntyDescriptor } from '@/sim/sovereignty';
import { TREATY_ICON } from '@/ui/treatyIcons';
import { TREATY_LABEL, SANCTION_LABEL, type ActionDef, type ActGroup } from '@/config/diplomacy';
import { actsOn, ACT_GROUPS, GROUP_ORDER, worthDoing, type CountryAct } from '@/store/countryActs';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { Flag } from '@/ui/Flag';
import { openTopic, openTrade } from '@/store/askOrder';
import { order } from '@/store/undo';
import { verbsWith } from '@/store/dealDesk';
import { useTrade } from '@/features/trade/common';
import { SanctionAims } from './SanctionAims';

function View({ label, value }: { label: string; value: number }) {
  const band = stance(value);
  return (
    <div className="py-1">
      <div className="flex items-baseline justify-between text-th-row"><span className="text-th-muted">{label}</span><b className="tabular-nums">{band.label} ({value > 0 ? '+' : ''}{Math.round(value)})</b></div>
      <div className="relative mt-1 h-1.5 bg-th-header ring-1 ring-th-hair">
        <span className="absolute top-0 h-full" style={{ backgroundColor: band.color, left: `${Math.min(50, (value + 100) / 2)}%`, width: `${Math.abs(value) / 2}%` }} />
        <span className="absolute left-1/2 top-0 h-full w-px bg-th-ink" />
      </div>
    </div>
  );
}

/** What declaring does, for the bar that asks. */
function warWords(def: ActionDef, target: string, note?: string): { title: string; detail: string } {
  const name = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? 'someone', us = playerActor() ?? '', joins = defendersOf(target, us).map(name);
  return {
    title: def.effect.undeclared ? `Attack ${name(target)} without a declaration` : `Declare war on ${name(target)}`,
    detail: [note?.replace(/\.$/, ''), joins.length ? `May join against us: ${joins.slice(0, 4).join(', ')}${joins.length > 4 ? ` and ${joins.length - 4} more` : ''}` : 'No country is bound to help it', 'A war ends only by talks'].filter(Boolean).join(' · '),
  };
}

/** Ways to earn grounds for a war (darth, P-057). */
function Reasons({ them, onDone }: { them: string; onDone: (msg: string | null) => void }) {
  const list = usePretexts((s) => s.list);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const me = playerActor();
  const mine = list.filter((p) => p.by === me && p.target === them);
  return (
    <div className="mt-2 border-t border-th-hair pt-1">
      {mine.map((p) => <p key={p.id} className="text-th-label text-th-muted">{PRETEXT[p.kind].label}: ready {gameDate(p.readyAt)}</p>)}
      {pretextOptions(them).map((o) => (
        <button key={o.kind} disabled={!o.ok} title={o.ok ? o.says : o.reason} onClick={() => { const r = startPretext(o.kind, them); onDone(r.ok ? null : r.reason ?? 'Not possible'); }}
          className={`flex min-h-9 w-full items-center gap-2 px-2 text-left text-th-label ${o.ok ? 'hover:bg-th-header' : 'opacity-45'}`}>
          <Painted name={o.kind === 'border' ? 'borderShut' : o.kind === 'claim' ? 'map' : 'strike'} size={24} /><span className="min-w-0 flex-1 truncate">{o.label}</span>
          <span className="tabular-nums">{o.prestige} prestige · {turnWord(o.days)} · {Math.round(o.chance * 100)}%</span>
        </button>
      ))}
    </div>
  );
}

const DEAL_ICON: Record<string, PaintedName> = { goods1: 'FOOD', goods2: 'OIL', loan: 'money', vote: 'vote', base: 'base', arms2: 'gun', arms3: 'armour', tech: 'research', arms4: 'jet', sellArms: 'AMMO', joint: 'p_space' };
/** What we may ask of them at all: how close we are, and what is missing for the rest (S7c). */
function DealVerbs({ them }: { them: string }) {
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const v = verbsWith(them);
  return (
    <div data-testid="deal-verbs" className="mt-2 border-t border-th-hair pt-1">
      <p className="text-th-label">They treat us as: <b>{v.tier.toLowerCase()}</b></p>
      <div className="flex flex-wrap gap-1 py-1">{v.verbs.map((x) => <span key={x.id} role="img" aria-label={`${x.label}${x.why ? `: ${x.why}` : ''}`} title={`${x.label}${x.why ? `: ${x.why}` : ''}`} className="grid h-9 w-9 place-items-center bg-th-header"><Painted name={DEAL_ICON[x.id]} size={24} className={x.ok ? '' : 'opacity-40 grayscale'} /></span>)}</div>
      <p className="text-th-label text-th-muted">In grey: what they would not talk about yet.</p>
      <Button icon="trade" className="mt-1 w-full" onClick={() => { openTrade('OIL', 'deals'); useTrade.setState({ partner: them }); }}>Make a deal</Button>
    </div>
  );
}

/* ---- what we can do to them: a picture, a name and a price ------------------- */

const price = (a: CountryAct) => [a.cost > 0 ? money(a.cost) : '', a.prestige ? `${a.prestige} prestige` : ''].filter(Boolean).join(', ') || 'Free';
const whyNot = (a: CountryAct) => (a.cooldownHours > 0 ? `Again in ${turnWord(a.cooldownHours / 24)}` : a.reason ?? 'Not now');

function Tiles({ list, go }: { list: readonly CountryAct[]; go: (a: CountryAct) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {list.map((a) => (
        <button key={a.def.id} data-act={a.def.id} title={[a.def.blurb, a.note, a.signs && (a.signs.yes ? `They would sign: ${a.signs.why}.` : `They would refuse: ${a.signs.why}. Asking all the same costs regard.`)].filter(Boolean).join(' ')} onClick={() => go(a)} className="flex min-h-24 flex-col items-center gap-1 bg-th-header px-1 py-2 text-center leading-tight transition duration-th hover:brightness-95">
          <Painted name={a.def.icon} size={32} />
          <b className="text-th-label">{a.def.label}</b>
          {a.signs ? <span className={`mt-auto text-th-label ${a.signs.yes ? 'text-th-good' : 'text-th-war'}`}>{a.signs.yes ? 'They would sign' : 'They would refuse'}</span> : <span className="mt-auto text-th-label text-th-muted">{price(a)}</span>}
        </button>
      ))}
    </div>
  );
}

/** One kind of act: what can be done now as tiles, the two ways into a war in a red frame of their own, and what cannot be done as grey pictures that say why. */
function Acts({ group, list, go }: { group: ActGroup; list: readonly CountryAct[]; go: (a: CountryAct) => void }) {
  const [asked, setAsked] = useState<string | null>(null);
  const can = list.filter((a) => a.ok && !a.def.effect.war), war = list.filter((a) => a.ok && a.def.effect.war), cannot = list.filter((a) => !a.ok), why = cannot.find((a) => a.def.id === asked);
  return (
    <div data-acts={group} className="space-y-2 pt-1">
      {can.length > 0 && <Tiles list={can} go={go} />}
      {war.length > 0 && (
        <div data-testid="acts-war" className="space-y-2 border-2 border-th-war p-2">
          <p className="text-th-label font-semibold text-th-war">War. It asks once more before it begins.</p>
          {war.map((a) => (
            <button key={a.def.id} data-act={a.def.id} title={[a.def.blurb, a.note].filter(Boolean).join(' ')} onClick={() => go(a)} className="flex min-h-12 w-full items-center gap-3 bg-th-chip-war-bg px-3 py-1 text-left leading-tight text-th-chip-war-text transition duration-th hover:brightness-95">
              <Painted name={a.def.icon} size={32} /><b className="flex-1 text-th-row">{a.def.label}</b><span className="text-th-label">{price(a)}</span>
            </button>
          ))}
        </div>
      )}
      {cannot.length > 0 && (
        <div data-testid="acts-closed">
          <p className="text-th-label text-th-muted">Not now. Click one to see why.</p>
          <div className="flex flex-wrap gap-1 pt-1">
            {cannot.map((a) => (
              <button key={a.def.id} data-act={a.def.id} aria-label={`${a.def.label}: ${whyNot(a)}`} title={`${a.def.label}: ${whyNot(a)}`} aria-pressed={asked === a.def.id} onClick={() => setAsked(asked === a.def.id ? null : a.def.id)} className={`grid h-9 w-9 place-items-center border hover:bg-th-header ${asked === a.def.id ? 'border-th-ink bg-th-header' : 'border-th-hair'}`}>
                <Painted name={a.def.icon} size={24} className="opacity-50 grayscale" />
              </button>
            ))}
          </div>
          {why && <p role="status" className="pt-1 text-th-label"><b>{why.def.label}.</b> {whyNot(why)}.</p>}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------------- */

export function DiplomacyCard({ targetNationId }: { targetNationId: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const nations = useWorldStore((s) => s.nations), playerNation = useSessionStore((s) => s.playerNation), rev = useDiplomacyStore((s) => s.rev);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const store = useDiplomacyStore.getState(), actor = playerActor(), them = effectiveForeignPolicyNation(targetNationId), themNation = nations.get(them);

  // who else loves or loathes them
  const world = useMemo(() => {
    void rev;
    const rows: { id: string; v: number }[] = [];
    nations.forEach((_, id) => { if (id !== them && isSovereign(id)) rows.push({ id, v: useDiplomacyStore.getState().opinionOf(them, id) }); });
    rows.sort((a, b) => b.v - a.v);
    return { friends: rows.slice(0, 3).filter((r) => r.v >= 30), rivals: rows.slice(-3).filter((r) => r.v <= -30).reverse() };
  }, [them, rev, nations]);

  if (!actor || !playerNation || !themNation) return null;
  const atWar = !!store.wars[pairKey(actor, them)], mods = store.pairMods(actor, them), grounds = store.hasCasusBelli(actor, them);
  const closed = controls(playerNation).diplomacy === 'none';
  const dep = isDependency(targetNationId) && targetNationId !== them ? sovereigntyDescriptor(targetNationId, (id) => nations.get(id)?.name) : null;
  const facts = [
    ...(atWar ? [{ icon: 'war', says: 'At war' }] : mods.severed ? [{ icon: 'tiesCut', says: 'Ties cut' }] : []), ...mods.treaties.map((t) => ({ icon: TREATY_ICON[t], says: TREATY_LABEL[t] })),
    ...([['Our', actor, them], ['Their', them, actor]] as const).flatMap(([who, a, b]) => (store.sanctions[dirKey(a, b)] ?? []).map((s) => ({ icon: s === 'EMBARGO' ? 'embargo' : 'sanction', says: `${who} ${SANCTION_LABEL[s].toLowerCase()}` }))),
    ...(grounds && !atWar ? [{ icon: 'scandal', says: 'We have grounds for war' }] : []),
  ] as { icon: PaintedName; says: string }[];
  const done = (r: { ok: boolean; reason?: string }) => setMsg(r.ok ? null : r.reason ?? 'Not possible now');
  const acts = closed ? [] : actsOn(targetNationId), first = worthDoing(targetNationId, acts);
  const go = ({ def, note }: CountryAct) => { if (def.effect.war) useUIStore.getState().setConfirm({ ...warWords(def, targetNationId, note), go: () => done(store.act(def.id, targetNationId)) }); else order(`${def.label} (${themNation.name})`, () => done(store.act(def.id, targetNationId))); };
  const who = (title: string, list: { id: string }[]) => (
    <div className="min-w-0"><p className="text-th-micro text-th-muted">{title}</p>
      {list.map((r) => <p key={r.id} className="flex items-center gap-2 text-th-label"><Flag iso2={nations.get(r.id)?.flag ?? null} className="h-2.5" /><span className="truncate">{nations.get(r.id)?.name ?? ''}</span></p>)}
      {!list.length && <p className="text-th-label">Nobody much</p>}
    </div>
  );

  return (
    <div data-testid="diplomacy">
      {dep && <p className="text-th-label text-th-muted">{nations.get(targetNationId)?.name}: {dep}. Its foreign affairs are run from {themNation.name}.</p>}
      <View label="They see us as" value={store.opinionOf(them, actor)} />
      <View label="We see them as" value={store.opinionOf(actor, them)} />
      {facts.length > 0 && <p className="flex flex-wrap gap-1 py-1">{facts.map((f) => <span key={f.says} className="inline-flex items-center gap-1 bg-th-header px-2 py-1 text-th-label font-semibold"><Painted name={f.icon} size={20} />{f.says}</span>)}</p>}
      {atWar && <Button kind="primary" className="my-1 w-full" onClick={() => openTopic('army.war')}>Ceasefire and peace</Button>}
      <div className="grid grid-cols-2 gap-2 py-1">{who('Close to', world.friends)}{who('At odds with', world.rivals)}</div>
      {msg && <p role="status" className="py-1 text-th-label font-semibold text-th-war">{msg}</p>}
      {closed ? <p className="bg-th-header p-2 text-th-label">{nations.get(sovereignOf(playerNation))?.name ?? 'Another country'} runs our foreign affairs. Win independence to run them ourselves.</p> : (<>
        {first.length > 0 && <div data-testid="acts-first" className="pb-3 pt-1"><p className="pb-1 text-th-label font-semibold">Worth doing now</p><Tiles list={first} go={go} /></div>}
        {GROUP_ORDER.map((g) => { const list = acts.filter((x) => x.def.group === g); return (
          <Section key={g} id={`card.acts.${g}`} picture={ACT_GROUPS[g].icon} title={ACT_GROUPS[g].label} summary={`${list.filter((x) => x.ok).length} of ${list.length}`}>
            <Acts group={g} list={list} go={go} />
            {g === 'pressure' && !atWar && <Section id="card.aims" picture="stocks" title="Aim sanctions at some goods"><SanctionAims key={them} target={targetNationId} onDone={setMsg} /></Section>}
            {g === 'force' && !atWar && !grounds && <Section id="card.grounds" picture="scandal" title="Build a reason for war"><Reasons them={them} onDone={setMsg} /></Section>}
          </Section>
        ); })}
        {!atWar && <Section id="card.deals" picture="trade" title="Deals"><DealVerbs them={them} /></Section>}
      </>)}
    </div>
  );
}
