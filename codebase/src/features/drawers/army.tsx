import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { Country, FlagRow } from '@/ui/Country';
import { Button } from '@/ui/kit';
import { Shot, shotOfUnit } from '@/features/living/Shot';
import { useEffect, useState } from 'react';
import { showUnit } from '@/store/askOrder';
import { dropGroup, useStanding } from '@/store/standing';
import { turnWord, turnsOf } from '@/lib/turnText';
import { tc } from '@/config/tokens';
import { Bar } from '@/ui/Bar';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useArmsStore } from '@/store/armsStore';
import { CATEGORIES as ARMS_CATEGORIES, CATEGORY_ORDER as ARMS_ORDER, ORDER_SIZES, LEVER_ORDER, LEVER_LABEL, type ArmsCategory } from '@/config/arms';
import { importedFraction } from '@/sim/military';
import { phaseAt } from '@/sim/reverse';
import { useUnitStore} from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUIStore } from '@/store/uiStore';
import { unitName, domainOfType} from '@/sim/units';
import { UNIT_TYPES, DOMAIN_ORDER, DOMAIN_LABEL, type Domain as UnitDomain } from '@/config/units';
import { RE_PHASES } from '@/config/reverse';
import { money } from '@/lib/format';
import { SectionTitle } from './parts';
import { FinanceButton } from './nation';

/** GDD Ch.16 names the generations; the player should read the name, not 4.6. */
export const GENERATION_LABEL = (g: number) =>
  g >= 4.75 ? 'Fifth generation' : g >= 4.25 ? 'Fourth generation, modernised' : g >= 3.5 ? 'Fourth generation' : g >= 2.75 ? 'Third generation' : 'Second generation';

export function ForceBar({ label, value, of, tint, icon }: { icon: PaintedName; label: string; value: number; of: number; tint: string }) {
  const share = of > 0 ? Math.max(0, Math.min(1, value / of)) : 0;
  return (
    <div className="py-1">
      <div className="flex items-center gap-2">
        <Painted name={icon} size={24} /><span className="flex-1 text-th-label text-th-muted">{label}</span>
        <span className="text-th-row tabular-nums" style={{ color: tint }}>
          {Math.round(value).toLocaleString('en-US')}
        </span>
      </div>
      <div className="mt-1 h-[3px] bg-th-header">
        <div className="h-full" style={{ width: `${share * 100}%`, background: tint }} />
      </div>
    </div>
  );
}

/** GDD Ch.09: buying hardware abroad. Pick what and how much; every exporter
 *  answers — who would sell, at what generation, and how soon — and the ones
 *  who will not say why. Then what we have on order, and what we have that the
 *  seller still keeps running. */
const LEVER_ICON: Record<(typeof LEVER_ORDER)[number], PaintedName> = { PARTS: 'machines', SOFTWARE: 'hacking', AMMO: 'AMMO', INTEL: 'spy', PERSONNEL: 'expel' };
const BRANCH_ICON: Record<ArmsCategory, PaintedName> = { SMALL_ARMS: 'infantry', ARMOUR: 'apc', TANKS: 'armour', AIR_DEFENCE: 'missile', AIRCRAFT: 'jet', WARSHIPS: 'ship' };
export function Procurement() {
  useArmsStore((s) => s.rev);
  useDiplomacyStore((s) => s.rev);
  const gameHours = useSimStore((s) => s.gameHours);
  const [category, setCategory] = useState<ArmsCategory>('ARMOUR');
  const [size, setSize] = useState(ORDER_SIZES[1]);
  const [msg, setMsg] = useState<string | null>(null);
  const arms = useArmsStore.getState();
  const offers = arms.offers(category, size);
  const nations = useWorldStore.getState().nations;
  const name = (id: string) => nations.get(id)?.name ?? id;
  const me = playerActor();
  const mine = arms.contracts.filter((c) => c.buyer === me);
  const suppliers = arms.web.filter((l) => l.buyer === me);
  const customers = arms.customers();
  const def = ARMS_CATEGORIES[category];

  return (
    <>
      <SectionTitle>Rearm a whole branch</SectionTitle>
      <p className="mb-2 text-th-row text-th-muted">Not pieces, but a lasting contract: another country equips part of our forces and keeps them in spare parts.</p>
      <div className="grid grid-cols-3 gap-2">
        {ARMS_ORDER.map((c) => (
          <button key={c} aria-pressed={c === category} title={ARMS_CATEGORIES[c].examples} onClick={() => setCategory(c)} className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-center text-th-label leading-tight ${c === category ? 'bg-th-hair font-semibold ring-2 ring-th-action' : 'bg-th-header hover:brightness-95'}`}>
            <Painted name={BRANCH_ICON[c]} size={32} />{ARMS_CATEGORIES[c].label}
          </button>
        ))}
      </div>
      <p className="mt-1 text-th-micro leading-snug text-th-muted">
        {def.label}: {def.examples}. {turnsOf(def.months[0] * 30)}–{turnsOf(def.months[1] * 30)} turns to deliver. The seller keeps the spare parts:
        turn on them and {Math.round(def.partsDecayPerMonth * 100)}% of it stops working every four turns.
      </p>
      <div className="mt-1 flex items-center gap-1">
        {ORDER_SIZES.map((v) => (
          <button
            key={v}
            onClick={() => setSize(v)}
            className={`btn text-th-row ${
              v === size ? 'border-th-action bg-th-action text-th-onAction' : 'bg-th-header text-th-ink hover:bg-th-panel'
            }`}
          >
            {money(v)}
          </button>
        ))}
      </div>
      <div className="mt-2">
        {offers.filter((o) => o.ok).map((o) => (
          <div key={o.seller} data-seller={o.seller} className="flex min-h-11 items-center gap-2 border-b border-th-hair text-th-row">
            <Country id={o.seller} className="flex-1 font-semibold" />
            <span className="text-th-label text-th-muted" title={`Generation ${o.generation.toFixed(1)} of 5`}>{GENERATION_LABEL(o.generation)}</span>
            <Bar value={o.generation / 5} color={tc.action} height={6} className="max-w-20" />
            <span className="w-16 text-right text-th-label text-th-muted">{turnWord(o.months * 30)}</span>
            <FinanceButton label="Sign" tone="gold" onClick={() => { const r = arms.buy(o.seller, category, size); setMsg(r.ok ? null : (r.reason ?? 'Not possible now')); }} />
          </div>
        ))}
        {[...new Set(offers.filter((o) => !o.ok).map((o) => o.reason ?? 'They will not'))].map((why) => (
          <div key={why} className="flex items-center gap-3 border-b border-th-hair py-2 text-th-label text-th-muted last:border-b-0"><Painted name="armsStop" size={24} className="opacity-60" /><span className="min-w-0 flex-1">{why}<FlagRow ids={offers.filter((o) => !o.ok && (o.reason ?? 'They will not') === why).map((o) => o.seller)} /></span></div>
        ))}
      </div>
      {msg && <p className="mt-1 text-th-row text-th-war">{msg}</p>}
      {mine.length > 0 && (
        <div className="mt-2 space-y-1">
          {mine.map((c) => (
            <div key={c.id} className=" text-th-row">
              <div className="flex items-baseline justify-between">
                <span className="flex min-w-0 items-center gap-2 text-th-ink"><Painted name={BRANCH_ICON[c.category]} size={24} /><Country id={c.seller}>{name(c.seller)}: {ARMS_CATEGORIES[c.category].label.toLowerCase()}, {money(c.value)}</Country></span>
                <span className="text-th-row" style={{ color: c.readiness < 1 ? tc.war : undefined }}>
                  {c.delivered ? `${Math.round(c.readiness * 100)}% ready` : turnWord((c.due - gameHours) / 24)}
                </span>
              </div>
              {!c.delivered && <Bar value={Math.min(1, (gameHours - c.signed) / Math.max(1, c.due - c.signed))} color={tc.action} className="mt-1" />}
            </div>
          ))}
        </div>
      )}
      {suppliers.length > 0 && (
        <div className="mt-2">
          <p className="text-th-label font-semibold">Our suppliers: {Math.round(importedFraction(me ?? '') * 100)}% of our equipment is imported</p>
          {suppliers.map((l) => (
            <div key={l.seller} className="flex min-h-11 items-center gap-2 border-b border-th-hair text-th-row last:border-b-0">
              <Country id={l.seller} className="flex-1" />
              <Bar value={l.share} color={l.readiness < 1 ? tc.war : tc.action} height={6} className="max-w-28" />
              <span className="w-24 text-right tabular-nums">{Math.round(l.share * 100)}%{l.readiness < 1 ? `, ${Math.round(l.readiness * 100)}% ready` : ''}</span>
              {!arms.re.some((p) => p.buyer === me && p.seller === l.seller) && <Button icon="research" title={`Learn to make ${name(l.seller)}'s hardware ourselves`} onClick={() => setMsg(arms.reverseEngineer(l.seller).reason ?? null)}>Copy it</Button>}
            </div>
          ))}
        </div>
      )}
      {arms.re.filter((p) => p.buyer === me).map((p) => {
        const ph = phaseAt(p, gameHours);
        return (
          <div key={p.id} className="mt-1 text-th-micro text-th-muted">
            Copying {name(p.seller)}'s hardware: {ph === 'DONE' ? 'done, it is ours' : RE_PHASES[ph].label}
            {p.detected !== undefined ? ` · found out by ${name(p.seller)}` : ''}
          </div>
        );
      })}
      {customers.length > 0 && (
        <div className="mt-2 space-y-1">
          <div className=" text-th-micro text-th-muted">Countries we arm. We hold their spare parts:</div>
          {customers.map((l) => {
            const chosen = arms.chosen[`${me}>${l.buyer}`] ?? [];
            return (
              <div key={l.buyer} className=" text-th-row">
                <Country id={l.buyer}>{name(l.buyer)}: {Math.round(l.share * importedFraction(l.buyer) * 100)}% of its force</Country>
                <div className="mt-1 flex flex-wrap gap-1">
                  {LEVER_ORDER.map((lv) => {
                    const on = chosen.includes(lv);
                    return (
                      <button
                        key={lv}
                        onClick={() => arms.pullLever(l.buyer, lv, !on)}
                        aria-pressed={on} className={`flex min-h-9 items-center gap-1 border px-2 py-1 text-th-label ${on ? 'border-th-war text-th-war' : 'border-th-hair hover:bg-th-header'}`}
                      >
                        <Painted name={LEVER_ICON[lv]} size={20} />{LEVER_LABEL[lv]}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/** Our army as a list: the groups we have named, then every kind; a unit opens its own card, on the map. */
const DOMAIN_ICON: Record<UnitDomain, PaintedName> = { land: 'armour', air: 'jet', naval: 'ship', missile: 'missile', drone: 'drone', recon: 'camera' };
export function OrderOfBattle() {
  useUnitStore((s) => s.rev);
  const me = playerActor(), store = useUnitStore.getState(), groups = useStanding((s) => s.groups);
  useEffect(() => { if (me) useUnitStore.getState().ensureOrbat(me); }, [me]);
  const [domain, setDomain] = useState<UnitDomain>('land'), [open, setOpen] = useState<string | null>(null);
  const provinces = useWorldStore.getState().provinces, mine = store.units.filter((u) => u.nation === me), shown = mine.filter((u) => domainOfType(u.type) === domain);
  const row = 'flex min-h-9 w-full items-center gap-2 border-b border-th-hair text-left text-th-row hover:bg-th-header';
  return (
    <>
      {groups.length > 0 && <div className="mb-2">
        <b className="text-th-row">Our groups</b>
        {groups.map((g) => { const ids = g.ids.filter((id) => mine.some((u) => u.id === id && u.strength > 0)); return (
          <button key={g.name} className={row} onClick={() => { if (ids.length > 1) { useUIStore.setState({ topic: null, thing: null, selectedProvinceId: null }); useUnitMarkerStore.getState().setGroup(ids); } else if (ids[0]) showUnit(ids[0]); else dropGroup(g.name); }}>
            <Painted name="soldiers" size={24} /><span className="min-w-0 flex-1 truncate font-semibold">{g.name}</span><span className="text-th-label text-th-muted">{ids.length ? `${ids.length} ${ids.length === 1 ? 'unit' : 'units'}` : 'nobody left: click to forget'}</span>
          </button>
        ); })}
      </div>}
      <div className="mb-4 grid grid-cols-6 gap-2">
        {DOMAIN_ORDER.map((d) => <button key={d} aria-pressed={d === domain} onClick={() => { setDomain(d); setOpen(null); }} className={`flex min-h-10 items-center justify-center gap-2 border border-th-hair px-1 text-th-label font-semibold ${d === domain ? 'bg-th-action text-th-onAction' : 'hover:bg-th-header'}`}><Painted name={DOMAIN_ICON[d]} size={24} />{DOMAIN_LABEL[d]} {mine.filter((u) => domainOfType(u.type) === d).length}</button>)}
      </div>
      {!shown.length && <p className="text-th-row text-th-muted">None of this kind.</p>}
      {open !== null && <button data-plain data-noorder type="button" className="meet-back mb-2" onClick={() => setOpen(null)}>‹ All kinds</button>}
      <div className="tiles">
        {open === null ? [...new Set(shown.map((u) => u.type))].map((type) => { const of = shown.filter((u) => u.type === type); return (
          <button key={type} data-noorder data-plain type="button" className="paper sheet-press unit" title={`See each ${UNIT_TYPES[type].label.toLowerCase()}`} onClick={() => setOpen(type)}><Shot src={shotOfUnit(of[0])} className="unit-shot" /><b>{UNIT_TYPES[type].label}</b><span>{of.length} of them</span></button>
        ); }) : shown.filter((u) => u.type === open).map((u) => (
          <button key={u.id} data-noorder data-plain type="button" className="paper sheet-press unit" title="Show it on the map and give orders" onClick={() => showUnit(u.id)}><Shot src={shotOfUnit(u)} className="unit-shot" /><b>{unitName(u)}</b><span>{provinces.get(u.location)?.name ?? 'At sea'}, {Math.round(u.strength * 100)}%{u.order?.kind === 'EXERCISE' ? ', on exercise' : u.order ? ', under orders' : ''}</span></button>
        ))}
      </div>
    </>
  );
}
