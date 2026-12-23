/**
 * New Game — choose the nation you'll command. The globe is in "setup" mode:
 * hovering spotlights the whole nation under the cursor, clicking commits it as
 * the reviewed candidate (and flies the camera to frame it). The dossier on the
 * right reads that candidate; the search box groups DEPENDENCIES under their
 * sovereign (every polity stays playable — a dependency campaign is the
 * independence arc). One doctrine only: broad oversight, busywork automated.
 *
 * The overlay is pointer-transparent except its panels, so the centre of the
 * screen stays a live, clickable globe.
 */
import { DEFAULT_PACE, PACES, type PaceId } from '@/config/victories';
import { GOALS, type GoalId } from '@/config/govern';
import { resetPrestige } from '@/store/prestige';
import { useOrgStore } from '@/store/orgStore';
import { useWwpiStore } from '@/store/wwpiStore';
import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSessionStore } from '@/store/sessionStore';
import { useWorldStore } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useBriefingStore } from '@/store/briefingStore';
import { useDialogueStore } from '@/store/dialogueStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useCovertStore } from '@/store/covertStore';
import { useNuclearStore } from '@/store/nuclearStore';
import { useArmsStore } from '@/store/armsStore';
import { useMemoryStore } from '@/store/memoryStore';
import { useUnitStore } from '@/store/unitStore';
import { resetLandWar } from '@/store/landWar';
import { resetAirWar } from '@/store/airWar';
import { resetNavalWar } from '@/store/navalWar';
import { resetMarketWatch } from '@/store/marketWatch';
import { getNationStat, resourceName, type NationStat } from '@/features/menu/nationStats';
import { openingLedger } from '@/sim/nationLedger';
import { INCOME_LABEL } from '@/config/economy';
import { resourceColor } from '@/config/resources';
import { mapViz } from '@/config/tokens';
import { Toggle as KitToggle } from '@/ui/kit';
import { AUTONOMY } from '@/config/autonomy';
import { DIFFICULTY, type Difficulty } from '@/config/ui';
import { useUIStore } from '@/store/uiStore';
import { useSettingsStore } from '@/store/settingsStore';
import {
  isDependency,
  hasNoGovernment,
  autonomyTier,
  sovereignOf,
  dependenciesOf,
  sovereigntyDescriptor,
} from '@/sim/sovereignty';
import { Flag } from '@/ui/Flag';
import { money, compact } from '@/lib/format';
import type { Nation } from '@/types';


/* -------------------------------------------------------------------------- */

function SearchBox({ nations }: { nations: Map<string, Nation> }) {
  const [q, setQ] = useState('');
  const setSetupNation = useSessionStore((s) => s.setSetupNation);
  const list = useMemo(() => [...nations.values()].filter((n) => !hasNoGovernment(n.id)).sort((a, b) => a.name.localeCompare(b.name)), [nations]);

  // Matches grouped by sovereignty: sovereign states first (with a territory
  // count badge), each matched dependency nested under its sovereign's name.
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    const hit = list.filter((n) => n.name.toLowerCase().includes(t) || n.id.toLowerCase() === t);
    const sovereigns = hit.filter((n) => !isDependency(n.id));
    const deps = hit.filter((n) => isDependency(n.id));
    // Order: sovereigns, then dependencies grouped after their sovereign when
    // it also matched, otherwise appended (still shown, labeled with its lord).
    const ordered: Nation[] = [];
    for (const s of sovereigns) {
      ordered.push(s);
      for (const d of deps) if (sovereignOf(d.id) === s.id) ordered.push(d);
    }
    for (const d of deps) if (!ordered.includes(d)) ordered.push(d);
    return ordered.slice(0, 9);
  }, [q, list]);

  return (
    <div className="relative">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search countries…"
        className="w-full rounded-th-chip border border-th-hair bg-th-header px-3 py-2 text-th-row text-th-ink placeholder:text-th-muted outline-none transition-colors focus:border-th-ink"
      />
      {results.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-10 mt-1 overflow-hidden rounded-th-chip border border-th-hair bg-th-header">
          {results.map((n) => {
            const dep = isDependency(n.id);
            const depCount = dep ? 0 : dependenciesOf(n.id).length;
            return (
              <button
                key={n.id}
                onClick={() => {
                  setSetupNation(n.id);
                  setQ('');
                }}
                className={`flex w-full items-center gap-3 py-2 pr-3 text-left transition-colors hover:bg-th-header ${dep ? 'pl-8' : 'pl-3'}`}
              >
                {dep && <span aria-hidden className="-ml-3 text-th-micro text-th-muted">↳</span>}
                <Flag iso2={n.flag} className="h-3.5" />
                <span className="min-w-0 flex-1 truncate text-th-row text-th-ink">{n.name}</span>
                {dep ? (
                  <span className="text-th-micro text-th-muted">
                    {AUTONOMY[autonomyTier(n.id)].short}
                  </span>
                ) : depCount > 0 ? (
                  <span className="text-th-micro text-th-muted">{depCount} provinces</span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TerrainBar({ mix }: { mix: NationStat['terrainMix'] }) {
  const total = mix.reduce((s, m) => s + m.count, 0) || 1;
  if (mix.length === 0) return null;
  return (
    <div className="mt-3">
      <div className="mb-1 text-th-micro text-th-muted">Terrain</div>
      <div className="flex h-2 overflow-hidden rounded-full ring-1 ring-th-hair">
        {mix.map((m) => (
          <span
            key={m.terrain}
            style={{ width: `${(m.count / total) * 100}%`, backgroundColor: mapViz.terrain.palette[m.terrain] ?? '#556' }}
            title={`${m.terrain} · ${m.count}`}
          />
        ))}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
        {mix.slice(0, 3).map((m) => (
          <span key={m.terrain} className="text-th-micro text-th-muted">
            <span
              className="mr-1 inline-block h-2 w-2 rounded-th-chip align-middle"
              style={{ backgroundColor: mapViz.terrain.palette[m.terrain] ?? '#556' }}
            />
            {m.terrain.charAt(0) + m.terrain.slice(1).toLowerCase()}
          </span>
        ))}
      </div>
    </div>
  );
}

function Cell({ label, value, accent }: { label: string; value: string; accent?: 'gold' | 'code' }) {
  const c = accent === 'gold' ? 'text-th-ink' : accent === 'code' ? 'text-th-info' : 'text-th-ink';
  return (
    <div className="rounded-th-chip bg-th-header px-3 py-2">
      <div className=" text-th-micro text-th-muted">{label}</div>
      <div className={`text-th-row tabular-nums ${c}`}>{value}</div>
    </div>
  );
}

function Dossier({ nationId }: { nationId: string }) {
  const nation = useWorldStore((s) => s.nations.get(nationId));
  const nations = useWorldStore((s) => s.nations);
  const stat = getNationStat(nationId);
  // Year zero, always — see openingLedger.
  const ledger = useMemo(() => openingLedger(nationId), [nationId]);
  if (!nation || !stat) return null;

  const dep = isDependency(nationId);
  const tierDef = AUTONOMY[autonomyTier(nationId)];
  const sovDescriptor = sovereigntyDescriptor(nationId, (id) => nations.get(id)?.name);
  const territories = dep ? [] : dependenciesOf(nationId);

  return (
    <div className="w-[19rem]">
      <div className="mb-3 flex items-start gap-3">
        <Flag iso2={nation.flag} className="mt-1 h-7 ring-1 ring-th-hair" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-th-title font-semibold leading-tight text-th-ink">{nation.name}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={`rounded-full border px-2 py-px text-th-micro border-th-ink text-th-ink`}
            >
              {stat.tier}
            </span>
            {dep && (
              <span className="rounded-full border border-th-ink px-2 py-px text-th-micro text-th-ink">
                {tierDef.label}
              </span>
            )}
            <span className="text-th-micro text-th-muted">{stat.government}</span>
            {ledger && (
              <span className="text-th-micro text-th-muted">· {INCOME_LABEL[ledger.incomeGroup]}</span>
            )}
          </div>
          {sovDescriptor && (
            <div className="mt-1 text-th-micro text-th-ink">{sovDescriptor}</div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Cell label="Population" value={compact(stat.population)} accent="code" />
        <Cell label="Yearly output" value={money(stat.gdp)} accent="gold" />
        <Cell label="Output a person" value={money(stat.gdpPerCapita)} />
        <Cell label="Taxes a year" value={ledger ? `${money(ledger.revenue.total)}` : '—'} accent="gold" />
        <Cell label="Treasury" value={ledger ? money(ledger.treasury) : '—'} accent="code" />
        <Cell label="Credit" value={ledger ? `${ledger.creditRating}` : '—'} />
        <Cell label="Provinces" value={String(stat.provinceCount)} />
        <Cell label="Capital" value={stat.capital ?? '—'} />
      </div>

      {stat.topResources.length > 0 && (
        <div className="mt-3">
          <div className="mb-2 text-th-micro text-th-muted">What it has</div>
          <div className="flex flex-wrap gap-2">
            {stat.topResources.map((r) => (
              <span
                key={r.id}
                className="flex items-center gap-2 rounded-full bg-th-header px-2 py-1 ring-1 ring-th-hair"
              >
                <span className="h-2 w-2 rounded-full ring-1 ring-th-hair" style={{ backgroundColor: resourceColor(r.id) }} />
                <span className=" text-th-micro text-th-ink">{resourceName(r.id)}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <TerrainBar mix={stat.terrainMix} />

      {territories.length > 0 && (
        <div className="mt-3">
          <div className="mb-2 text-th-micro text-th-muted">
            Lands it rules · {territories.length}
          </div>
          <div className="flex flex-wrap gap-1">
            {territories.slice(0, 8).map((id) => {
              const t = nations.get(id);
              return (
                <span key={id} className="flex items-center gap-1 rounded-full bg-th-header px-2 py-1 ring-1 ring-th-hair">
                  <Flag iso2={t?.flag ?? null} className="h-2" />
                  <span className=" text-th-micro text-th-ink">{t?.name ?? id}</span>
                </span>
              );
            })}
            {territories.length > 8 && (
              <span className="text-th-micro text-th-muted">+{territories.length - 8} more</span>
            )}
          </div>
        </div>
      )}

      <div className="mt-3 border-t border-th-hair pt-2 text-th-micro leading-relaxed text-th-muted">
        {dep
          ? `${tierDef.blurb} We can become a country of our own: by a vote, or by force.`
          : stat.tier === 'Superpower' || stat.tier === 'Great power'
            ? 'One of the strongest countries. The whole world watches what we do.'
            : stat.tier === 'Tiny country'
              ? 'A tiny country. It lives by its friends.'
              : 'A solid country with room to grow.'}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <KitToggle on={on} onChange={onClick} label={label} />;
}

/* -------------------------------------------------------------------------- */

export function NewGameSetup() {
  const nations = useWorldStore((s) => s.nations);
  const setupNationId = useSessionStore((s) => s.setupNationId);
  const hoverNationId = useSessionStore((s) => s.setupHoverNationId);
  const options = useSessionStore((s) => s.options);
  const setOptions = useSessionStore((s) => s.setOptions);
  const beginCampaign = useSessionStore((s) => s.beginCampaign);
  const goMenu = useSessionStore((s) => s.goMenu);

  const hoverNation = hoverNationId ? nations.get(hoverNationId) : undefined;
  const canBegin = !!setupNationId;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="pointer-events-none absolute inset-0 z-40"
    >
      {/* top bar */}
      <div className="pointer-events-auto absolute left-1/2 top-4 -translate-x-1/2">
        <div className="rounded-th border border-th-hair bg-th-panel text-th-ink shadow-th-panel">
          <div className="flex items-center gap-3 px-4 py-2">
            <button
              onClick={goMenu}
              className="text-th-micro text-th-muted transition-colors hover:text-th-ink"
            >
              ‹ Back
            </button>
            <span aria-hidden className="h-4 w-px bg-th-header" />
            <span className=" text-th-label font-semibold text-th-ink">
              Choose a country
            </span>
          </div>
        </div>
      </div>

      {/* left: instructions + search + hover readout */}
      <div className="pointer-events-auto absolute left-6 top-24 w-64">
        <div className="rounded-th border border-th-hair bg-th-panel text-th-ink shadow-th-panel">
          <div className="p-4">
            <p className="mb-3 text-th-label leading-relaxed text-th-muted">
              Click any country on the map, or search by name.
            </p>
            <SearchBox nations={nations} />
            <div className="mt-3 h-5">
              <AnimatePresence mode="wait">
                {hoverNation && (
                  <motion.div
                    key={hoverNation.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-2"
                  >
                    <Flag iso2={hoverNation.flag} className="h-3" />
                    <span className="text-th-micro text-th-ink">{hoverNation.name}</span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* right: dossier */}
      <div className="pointer-events-auto absolute right-6 top-24">
        <div className="rounded-th border border-th-hair bg-th-panel text-th-ink shadow-th-panel">
          <div className="min-h-[16rem] p-4">
            {setupNationId ? (
              <Dossier nationId={setupNationId} />
            ) : (
              <div className="grid h-56 w-[19rem] place-items-center text-center">
                <div>
                  <div className="mb-2 text-th-display text-th-ink">✦</div>
                  <div className=" text-th-row text-th-muted">
                    Pick a country to see what it has.
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* bottom: campaign brief + begin */}
      <div className="pointer-events-auto absolute bottom-5 left-1/2 w-[38rem] max-w-[94vw] -translate-x-1/2">
        <div className="rounded-th border border-th-hair bg-th-panel text-th-ink shadow-th-panel">
          <div className="flex items-center gap-4 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className=" text-th-micro text-th-ink">Command</div>
              <p className="mt-1 text-th-micro leading-snug text-th-muted">
                You decide; the daily work runs by itself.
              </p>
              <div className="mt-2 flex items-center gap-4">
                <Toggle on={options.ironman} label="One save only" onClick={() => setOptions({ ironman: !options.ironman })} />
              </div>
              <div className="mt-2 flex items-center gap-2" data-testid="pace">
                <span className="mr-1 text-th-micro text-th-muted">Length</span>
                {(Object.keys(PACES) as PaceId[]).map((p) => <button key={p} onClick={() => setOptions({ pace: p })} title={`${PACES[p].length}. ${PACES[p].says}`} className={`rounded-th-chip border px-2 py-1 text-th-micro ${(options.pace ?? DEFAULT_PACE) === p ? 'border-th-action bg-th-action text-th-onAction' : 'border-th-hair text-th-muted hover:text-th-ink'}`}>{PACES[p].label}</button>)}
                <span className="text-th-micro text-th-muted">{PACES[options.pace ?? DEFAULT_PACE].length}</span>
              </div>
              <div className="mt-2 flex items-center gap-2" title="How hard the world plays against us">
                <span className="mr-1 text-th-micro text-th-muted">Difficulty</span>
                {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => setOptions({ difficulty: d })}
                    title={DIFFICULTY[d].blurb}
                    className={`rounded-th-chip border px-2 py-1 text-th-micro ${
                      options.difficulty === d ? 'border-th-action bg-th-action text-th-onAction' : 'border-th-hair text-th-muted hover:text-th-ink'
                    }`}
                  >
                    {DIFFICULTY[d].label}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2" title="What we play for: tracked under Overview, Our goal, and changed there at any time">
                <span className="mr-1 text-th-micro text-th-muted">Goal</span>
                {(Object.keys(GOALS) as GoalId[]).map((g) => (
                  <button key={g} onClick={() => setOptions({ goal: g })} title={GOALS[g].says} className={`rounded-th-chip border px-2 py-1 text-th-micro ${(options.goal ?? 'free') === g ? 'border-th-action bg-th-action text-th-onAction' : 'border-th-hair text-th-muted hover:text-th-ink'}`}>{GOALS[g].label}</button>
                ))}
              </div>
            </div>
            <button
              disabled={!canBegin}
              onClick={() => {
                if (!canBegin) return;
                // A fresh campaign starts from a clean slate on every system.
                useEconomyStore.getState().reset();
                usePoliticsStore.getState().reset();
                useDiplomacyStore.getState().reset();
                useBriefingStore.getState().reset();
                useDialogueStore.getState().reset();
                // The regime store was missing from this list, so a second
                // campaign inherited the first one's coups, plots and purges.
                useRegimeStore.getState().reset();
                useCovertStore.getState().reset();
                useNuclearStore.getState().reset();
                useArmsStore.getState().reset();
                useMemoryStore.getState().reset();
                useWwpiStore.getState().reset();
                resetPrestige();
                useOrgStore.getState().reset();
                beginCampaign(setupNationId!, useSessionStore.getState().options);
                // The order of battle needs the player's nation: raised after it is set.
                useUnitStore.getState().reset();
                resetLandWar();
                resetAirWar();
                resetNavalWar();
                resetMarketWatch();
                useUIStore.getState().setFrontOverlay({
                  welcomeOpen: useSettingsStore.getState().showTutorial,
                  gameMenuOpen: false,
                });
                useUIStore.setState({ selectedProvinceId: null, hoveredProvinceId: null, topic: null, thing: null, pick: null, confirm: null, lens: 'overview', activeOverlay: 'sovereignty' });
              }}
              className="w-40 shrink-0 rounded-th border border-th-hair bg-th-action text-th-onAction  transition-transform duration-th hover:-translate-y-px active:translate-y-px disabled:cursor-default disabled:opacity-40 disabled:shadow-none disabled:hover:translate-y-0"
            >
              <div className="grid h-full place-items-center px-3 py-3">
                <span className=" text-th-title font-semibold">
                  Begin
                </span>
                <span className="mt-1 text-th-micro">
                  {canBegin ? 'Start the game' : 'Pick a country first'}
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
