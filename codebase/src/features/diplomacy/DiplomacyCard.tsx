/**
 * Diplomacy card — rendered in the province panel whenever the selected
 * province belongs to a FOREIGN power. Shows the two-way stance (yours of them,
 * theirs of you) on ±100 gauges, treaties/sanctions in force, who else loves or
 * loathes them, and expands into the full action list (improve/sanction/embargo/
 * sever/rebuild/pacts/alliance/war — war gated behind a casus belli).
 *
 * If the player is a dependency without its own foreign policy, the actions are
 * disabled with the sovereign explainer — the RELATIONSHIP shown is then the
 * one their sovereign holds, because that is the law of the land.
 */
import { turnWord } from '@/lib/turnText';
import { useSections } from '@/ui/kit';
import { useUIStore } from '@/store/uiStore';
import { usePretexts, pretextOptions, startPretext, PRETEXT } from '@/store/pretexts';
import { useSimStore } from '@/store/simStore';
import { gameDate } from '@/lib/format';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from '@/ui/kit/overlay';
import { Button } from '@/ui/kit';
import { pactPartnersOf } from '@/sim/diplomacy';
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { stance, pairKey, dirKey } from '@/sim/diplomacy';
import { effectiveForeignPolicyNation, controls, sovereignOf, isDependency, sovereigntyDescriptor } from '@/sim/sovereignty';
import { ACTIONS, TREATY_LABEL, SANCTION_LABEL, type ActionDef } from '@/config/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { tc } from '@/config/tokens';
import { money } from '@/lib/format';
import { Flag } from '@/ui/Flag';
import { verbsWith } from '@/store/dealDesk';
import { useTrade } from '@/features/trade/common';
import { SanctionAims } from './SanctionAims';

/* -- a ±100 opinion gauge --------------------------------------------------- */
function OpinionGauge({ label, value }: { label: string; value: number }) {
  const t = (value + 100) / 200;
  const band = stance(value);
  return (
    <div className="py-[3px]">
      <div className="flex items-baseline justify-between">
        <span className="font-sans text-[10px] text-th-muted">{label}</span>
        <span className="font-mono text-[10.5px] tabular-nums" style={{ color: band.color }}>
          {value > 0 ? '+' : ''}
          {Math.round(value)} · {band.label}
        </span>
      </div>
      <div className="relative mt-1 h-[5px] overflow-hidden rounded-full bg-th-header ring-1 ring-th-hair">
        {/* neutral tick */}
        <span className="absolute left-1/2 top-0 h-full w-px bg-th-hair" />
        <span
          className="absolute top-0 h-full rounded-full transition-all duration-300"
          style={{
            backgroundColor: band.color,
            left: `${Math.min(50, t * 100)}%`,
            width: `${Math.abs(t - 0.5) * 100}%`,
          }}
        />
      </div>
    </div>
  );
}

function Chip({ children, tint }: { children: React.ReactNode; tint?: string }) {
  return (
    <span
      className="rounded-full px-1.5 py-px font-mono text-[8.5px] uppercase tracking-wider ring-1 ring-th-hair"
      style={{ color: tint ?? tc.muted, backgroundColor: 'var(--th-header)' }}
    >
      {children}
    </span>
  );
}

/* -- the war confirmation: says in plain words what declaring does -------------------- */
function WarConfirm({ def, target, note, onYes, onNo }: { def: ActionDef; target: string; note?: string; onYes: () => void; onNo: () => void }) {
  const nations = useWorldStore((s) => s.nations);
  const name = (id: string) => nations.get(id)?.name ?? id;
  const joiners = pactPartnersOf(target).filter((p) => p !== target).map(name);
  const undeclared = !!def.effect.undeclared;
  return createPortal(
    <div className="fixed inset-0 z-[70]">
      <Modal title={undeclared ? `Attack ${name(target)} without a declaration?` : `Declare war on ${name(target)}?`} onClose={onNo} width="26rem"
        footer={<div className="flex justify-end gap-2 p-2"><Button onClick={onNo}>Cancel</Button><Button kind="danger" onClick={onYes}>{undeclared ? 'Attack' : 'Declare war'}</Button></div>}>
        <ul className="list-disc space-y-1.5 pl-4 text-th-row">
          {note && <li>{note}</li>}
          <li>{name(target)} and its friends will trust us much less, and our own people may not like a long war.</li>
          <li>{joiners.length ? <>Its defence partners may join against us: <b>{joiners.slice(0, 6).join(', ')}</b>{joiners.length > 6 ? ` and ${joiners.length - 6} more` : ''}.</> : <>It has no defence partners tied to it, but other states may still pick a side.</>}</li>
          <li>Our armies on the border can then be ordered to attack. A war ends only by talks (Sue for peace in the Army drawer), and a war left alone costs money and lives.</li>
        </ul>
      </Modal>
    </div>,
    document.body,
  );
}

/* -- one action row ---------------------------------------------------------- */
function ActionRow({ def, target, onDone }: { def: ActionDef; target: string; onDone: (msg: string | null) => void }) {
  const availability = useDiplomacyStore((s) => s.availability);
  const act = useDiplomacyStore((s) => s.act);
  const avail = availability(def.id, target);
  // a war with no grounds says what it costs and wants a second click
  const [asked, setAsked] = useState(false);
  const kindTint = def.kind === 'positive' ? tc.good : def.kind === 'aggressive' ? tc.war : tc.actionText;

  return (
    <>
    <button
      disabled={!avail.ok}
      onClick={() => {
        if (def.effect.war) return setAsked(true);
        const res = act(def.id, target);
        onDone(res.ok ? null : (res.reason ?? 'Unavailable'));
      }}
      title={avail.ok ? def.blurb : avail.reason}
      className={`flex min-h-9 w-full items-center gap-2 rounded-sm px-1.5 py-1 text-left transition-colors ${
        avail.ok ? 'hover:bg-th-header' : 'cursor-not-allowed opacity-45'
      }`}
    >
      <span aria-hidden className="w-4 text-center text-[11px]" style={{ color: kindTint }}>
        {def.icon}
      </span>
      <span className="min-w-0 flex-1 truncate font-sans text-[11.5px] text-th-ink">{def.label}</span>
      {avail.cooldownHours > 0 ? (
        <span className="font-mono text-[9px] text-th-muted">{turnWord(avail.cooldownHours / 24)}</span>
      ) : avail.prestige ? (
        <span className="font-mono text-[9px] tabular-nums text-th-ink">{avail.prestige} pr</span>
      ) : avail.cost > 0 ? (
        <span className="font-mono text-[9px] tabular-nums text-th-ink">{money(avail.cost)}</span>
      ) : null}
    </button>
    {asked && <WarConfirm def={def} target={target} note={avail.note} onNo={() => setAsked(false)} onYes={() => { setAsked(false); const res = act(def.id, target); onDone(res.ok ? null : (res.reason ?? 'Unavailable')); }} />}
    {!avail.ok && def.effect.war && avail.reason && <p className="px-1.5 pb-1 text-th-label text-th-war">{avail.reason}</p>}
    {avail.ok && avail.note && <p className="px-1.5 pb-1 text-th-label text-th-war">{avail.note}</p>}
    </>
  );
}

/** Ways to earn grounds for a war (darth, P-057). */
function Reasons({ them, onDone }: { them: string; onDone: (msg: string | null) => void }) {
  const list = usePretexts((s) => s.list);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const me = playerActor();
  const mine = list.filter((p) => p.by === me && p.target === them);
  return (
    <div className="mt-2 border-t border-th-hair pt-1">
      <p className="text-th-label font-semibold">Build a reason for war</p>
      {mine.map((p) => <p key={p.id} className="text-th-label text-th-muted">{PRETEXT[p.kind].label}: ready {gameDate(p.readyAt)}</p>)}
      {pretextOptions(them).map((o) => (
        <button key={o.kind} disabled={!o.ok} title={o.ok ? o.says : o.reason} onClick={() => { const r = startPretext(o.kind, them); onDone(r.ok ? null : r.reason ?? 'Not possible'); }}
          className={`flex min-h-9 w-full items-center gap-2 px-1.5 text-left text-th-label ${o.ok ? 'hover:bg-th-header' : 'opacity-45'}`}>
          <span className="min-w-0 flex-1 truncate">{o.label}</span>
          <span className="font-mono tabular-nums">{o.prestige} prestige · {turnWord(o.days)} · {Math.round(o.chance * 100)}%</span>
        </button>
      ))}
    </div>
  );
}

/** What we may ask of them at all: how close we are, and what is missing for the rest (S7c). */
function DealVerbs({ them }: { them: string }) {
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const v = verbsWith(them);
  return (
    <div data-testid="deal-verbs" className="mt-2 border-t border-th-hair pt-1">
      <p className="text-th-label font-semibold">Deals · {v.tier}</p>
      {v.verbs.map((x) => <p key={x.id} className={`px-1.5 text-th-label ${x.ok ? '' : 'text-th-muted'}`}>{x.label}{x.why ? `: ${x.why[0].toLowerCase()}${x.why.slice(1)}` : ''}</p>)}
      <Button className="mt-1 min-h-9 w-full" onClick={() => useTrade.setState({ want: 'OIL', tab: 'deals', partner: them })}>Make a deal</Button>
    </div>
  );
}

/* ---------------------------------------------------------------------------- */

export function DiplomacyCard({ targetNationId }: { targetNationId: string }) {
  const [expanded, setExpanded] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const nations = useWorldStore((s) => s.nations);
  const playerNation = useSessionStore((s) => s.playerNation);
  const rev = useDiplomacyStore((s) => s.rev);
  const store = useDiplomacyStore.getState();

  const actor = playerActor();
  const them = effectiveForeignPolicyNation(targetNationId);
  const themNation = nations.get(them);

  // Opinions + pair state (recomputed when any diplomacy state changes).
  const view = useMemo(() => {
    if (!actor) return null;
    void rev;
    return {
      mine: store.opinionOf(actor, them),
      theirs: store.opinionOf(them, actor),
      mods: store.pairMods(actor, them),
      mySanctions: store.sanctions[dirKey(actor, them)] ?? [],
      theirSanctions: store.sanctions[dirKey(them, actor)] ?? [],
      atWar: !!store.wars[pairKey(actor, them)],
      casusBelli: store.hasCasusBelli(actor, them),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actor, them, rev]);

  // Who else loves/loathes them — their strongest relations among sovereigns.
  const theirWorld = useMemo(() => {
    void rev;
    const rows: { id: string; v: number }[] = [];
    nations.forEach((_, id) => {
      if (id === them || !isSovereign(id)) return;
      rows.push({ id, v: store.opinionOf(them, id) });
    });
    rows.sort((a, b) => b.v - a.v);
    return { friends: rows.slice(0, 3).filter((r) => r.v >= 30), rivals: rows.slice(-3).filter((r) => r.v <= -30).reverse() };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [them, rev, nations]);

  if (!view || !playerNation || !themNation) return null;

  const gates = controls(playerNation);
  const noDiplomacy = gates.diplomacy === 'none';
  const targetIsDependency = isDependency(targetNationId) && targetNationId !== them;
  const depDescriptor = targetIsDependency
    ? sovereigntyDescriptor(targetNationId, (id) => nations.get(id)?.name)
    : null;

  return (
    <div className="mt-3 border-t border-th-hair pt-2">
      <button onClick={() => setExpanded((v) => !v)} className="group flex w-full items-center justify-between">
        <span className="font-sans text-[10px] uppercase tracking-[0.14em] text-th-muted">Diplomacy</span>
        <span className="font-mono text-[10px] text-th-muted transition-colors group-hover:text-th-ink">
          {expanded ? '▾ collapse' : '▸ actions'}
        </span>
      </button>

      {/* who you are actually dealing with */}
      <div className="mt-1.5 flex items-center gap-2">
        <Flag iso2={themNation.flag} className="h-3.5" />
        <span className="min-w-0 flex-1 truncate font-serif text-[13px] text-th-ink">{themNation.name}</span>
        {view.atWar && <Chip tint={tc.war}>At War</Chip>}
        {view.mods.severed && !view.atWar && <Chip tint={tc.actionText}>Ties Severed</Chip>}
      </div>
      {depDescriptor && (
        <div className="mt-0.5 font-serif text-[10.5px] italic text-th-muted">
          {nations.get(targetNationId)?.name} is a{depDescriptor.startsWith('O') || depDescriptor.startsWith('A') ? 'n' : ''}{' '}
          {depDescriptor} — relations run through the metropole.
        </div>
      )}

      <OpinionGauge label="Your view of them" value={view.mine} />
      <OpinionGauge label="Their view of you" value={view.theirs} />

      {view.atWar && (
        <button
          onClick={() => {
            useSections.setState((s) => ({ open: { ...s.open, 'army.war': true } }));
            if (useUIStore.getState().drawer !== 'army') useUIStore.getState().openDrawer('army');
          }}
          className="mt-1.5 min-h-9 w-full rounded-th border-th border-th-ink bg-th-action text-th-row font-semibold text-th-onAction"
        >
          Ceasefire and peace
        </button>
      )}

      {/* standing agreements + pressure */}
      {(view.mods.treaties.length > 0 || view.mySanctions.length > 0 || view.theirSanctions.length > 0 || view.casusBelli) && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {view.mods.treaties.map((t) => (
            <Chip key={t} tint={tc.good}>
              {TREATY_LABEL[t]}
            </Chip>
          ))}
          {view.mySanctions.map((s) => (
            <Chip key={`m${s}`} tint={tc.actionText}>
              Your {SANCTION_LABEL[s]}
            </Chip>
          ))}
          {view.theirSanctions.map((s) => (
            <Chip key={`t${s}`} tint={tc.war}>
              Their {SANCTION_LABEL[s]}
            </Chip>
          ))}
          {view.casusBelli && !view.atWar && <Chip tint={tc.war}>Casus Belli</Chip>}
        </div>
      )}

      {/* their strongest relations — the world beyond you */}
      {(theirWorld.friends.length > 0 || theirWorld.rivals.length > 0) && (
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <div>
            <div className="mb-0.5 font-sans text-[8.5px] uppercase tracking-[0.14em] text-th-muted">Close to</div>
            {theirWorld.friends.length ? (
              theirWorld.friends.map((r) => (
                <div key={r.id} className="flex items-center gap-1 py-px">
                  <Flag iso2={nations.get(r.id)?.flag ?? null} className="h-2" />
                  <span className="truncate font-sans text-[9.5px] text-th-ink">{nations.get(r.id)?.name ?? r.id}</span>
                </div>
              ))
            ) : (
              <span className="font-mono text-[9px] text-th-muted">—</span>
            )}
          </div>
          <div>
            <div className="mb-0.5 font-sans text-[8.5px] uppercase tracking-[0.14em] text-th-muted">At odds with</div>
            {theirWorld.rivals.length ? (
              theirWorld.rivals.map((r) => (
                <div key={r.id} className="flex items-center gap-1 py-px">
                  <Flag iso2={nations.get(r.id)?.flag ?? null} className="h-2" />
                  <span className="truncate font-sans text-[9.5px] text-th-ink">{nations.get(r.id)?.name ?? r.id}</span>
                </div>
              ))
            ) : (
              <span className="font-mono text-[9px] text-th-muted">—</span>
            )}
          </div>
        </div>
      )}

      {/* actions */}
      {expanded &&
        (noDiplomacy ? (
          <p className="mt-2 rounded-sm bg-th-header px-2 py-1.5 font-serif text-[10.5px] italic leading-snug text-th-muted">
            Foreign affairs are conducted by {nations.get(sovereignOf(playerNation))?.name ?? 'your sovereign'}. Win
            independence to take this seat yourself.
          </p>
        ) : (
          <div className="mt-1.5 divide-y divide-th-hair">
            {ACTIONS.map((a) => (
              <ActionRow key={a.id} def={a} target={targetNationId} onDone={setMsg} />
            ))}
          </div>
        ))}
      {expanded && !noDiplomacy && !view.atWar && <SanctionAims key={them} target={targetNationId} onDone={setMsg} />}
      {expanded && !noDiplomacy && !view.atWar && <DealVerbs them={them} />}
      {expanded && !noDiplomacy && !view.atWar && !view.casusBelli && <Reasons them={them} onDone={setMsg} />}
      {msg && <div className="mt-1 font-mono text-[10px] text-th-war">{msg}</div>}
    </div>
  );
}
