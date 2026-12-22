# The war model — units on the map (GDD Ch.16, Ch.18, Ch.19, Ch.20)

Owner's decisions, 2026-10-01:
- **Granularity**: brigade (land) · squadron (air) · ship, or flotilla for small craft (naval) · battery (missiles) · squadron or detachment (drones) · asset (recon).
- **Scope**: the player's wars are fought with units. AI-vs-AI wars kept the abstract front until the AI could command units; since slice 8b (2026-10-02) every war between two principals is fought on the map.
- **Forces**: derived from the existing force model (budget, generation, manpower, imports), with generic names. Real orders of battle for major powers can replace them later.
- **No animation or decorative graphics**: icons plus names on the map, and lists in panels.
- **Units are the player's**: they can be renamed, they age, and they keep a service record (formed, engagements, kills, interceptions, honours) that shows wherever the unit does.
- **War is planned, not pointed**: strikes pick a *target* inside a province, air battles are fought as interception sequences, and ambushes are real.

## The principles it keeps
- **Deterministic.** No dice. Every engagement is computed from what both sides bring, so the panel can *forecast* it ("this package loses ~3 aircraft to the SAM belt"). A risk you can read is a decision.
- **Continuous with the force model.** A nation's units add up to `forcesOf`: the arms market, parts embargoes, generation and manpower all still bite, now per unit.
- **Measured, not invented.** Unit sizes and costs are calibrated so that the derived US and Russian orders of battle land on the reference's real counts (Military Assets Reference §2.2).

## The map it runs on
- **Province graph.** Built by `scripts/etl/build-adjacency.mjs` from shared border vertices in the shipped fill geometry: 44,427 pairs over 16,710 land provinces (the 48,886 ADM2 districts merged by `scripts/etl/merge-provinces.mjs`, see merge-provinces.md; was 136,931 pairs). The isolated provinces are islands; they join by sea.
- **Terrain** (16 types already on every province) sets movement cost, combat width and the attacker/defender modifiers of GDD 18.1. Since slice 9 it is a full profile, and the borders between provinces carry terrain of their own (below).
- **Development slots** already exist and become targets and capacities: infrastructure (roads and rail: movement and supply), industry, fortification (entrenchment), port (naval basing), airfield (air basing).

## Domains and unit types
| Domain | Unit | Types |
|---|---|---|
| Land | brigade | infantry, mechanised, armoured, artillery, airborne/air-assault, special forces |
| Air | squadron | fighter, strike, bomber, airborne early warning, tanker, transport |
| Naval | ship / flotilla | carrier, destroyer/cruiser, frigate, corvette flotilla, attack submarine, amphibious |
| Missile | battery | long-range SAM, short-range SAM, ballistic, cruise |
| Drone | squadron / detachment | ISR, strike, loitering munition |
| Recon | asset | reconnaissance satellite, SIGINT aircraft, special-reconnaissance team |

## Every type has a job, strengths and vulnerabilities (owner's request)
Combat (slices 3, 5 and 7) is a matrix, not a sum. Command means putting the right unit against the right threat on the right ground:

| Unit | Job | Strong | Vulnerable |
|---|---|---|---|
| Infantry | holds ground | defending cities, forest, mountains, jungle; anti-tank weapons hurt armour that pushes into close terrain | armour in the open; artillery |
| Mechanised | the all-rounder | balanced attack and defence, keeps pace with armour | outclassed by armour in the open, by infantry in cities |
| Armour | breakthrough, exploitation | attacking on open ground (GDD 18.1: speed ×2), encirclement | cities and jungle (−30% armour), mountains, strike aircraft and attack helicopters, being caught without infantry |
| Artillery | fire support at range | adds firepower to an adjacent engagement without entering it | cannot hold ground; counter-battery fire, air attack, being overrun |
| Airborne | rapid insertion | can drop behind a front | light: no armour, weak once found |
| Special forces | reconnaissance, raids | sees what others cannot, so ambushes and targeting depend on it | negligible in a stand-up fight |
| Fighter | air superiority, combat air patrol, escort | kills aircraft | poor against ground targets |
| Strike | ground attack, interdiction | destroys units, supply and infrastructure | fighters and SAMs, especially without escort |
| Bomber | deep, heavy strikes | largest payload, longest reach | defenceless without escort; SAM belts |
| AEW | sees the air | detection multiplier for every fighter and SAM nearby | high-value target for long-range missiles |
| Carrier | air power at sea | projects squadrons far from any base | submarines and anti-ship missiles; needs escorts |
| Destroyer | fleet air and missile defence | intercepts missiles and aircraft over the fleet | submarines |
| Frigate | anti-submarine warfare, escort | hunts submarines | air and missile saturation |
| Submarine | kills ships, denies the sea | stealth: hard to find, deadly when it fires | frigates and maritime patrol once found |
| Long-range SAM | area air defence | denies airspace to strike aircraft and bombers | strike aircraft hunting air defence, saturation |
| Short-range SAM | point defence | protects bases and brigades | short reach |

## Units have histories
- **Names.** Every unit has a generated name ("12th Armoured Brigade", "No. 7 Squadron") and an optional custom one the player gives it. The custom name is what the map label, the lists and every dispatch show.
- **Service record.** The date it was formed (so its age), engagements fought, enemy units destroyed, aircraft shot down, missiles intercepted, provinces taken and provinces held. Written by the simulation as things happen, never by hand.
- **Experience is earned, not granted.** A unit's combat experience is computed from its record: deeds in battle, with diminishing returns, capped. A veteran brigade fights better than a green one because of what it has *done*.
- **Awards are recognition with criteria.** Each award (for example "Distinguished Unit Citation: 3 engagements won", "Air Superiority: 10 aircraft downed", "Liberation: 5 provinces retaken") can be conferred by the player **only when the unit's record meets its criteria**, and only once per unit. Conferring one gives a bounded morale bonus. An award cannot be given to a unit that has not earned it, so awarding cannot make a unit overpowered.
- **Exercises and drills** are an order a unit can be given in peacetime or at the rear. They cost money and take the unit out of the line while they run. Each drills one skill the player picks (S9, `store/training.ts`; numbers in `docs/COMBAT_DICTIONARY.md`, Training). **Joint exercises** with a partner's units teach more than training alone, and build the relationship: interoperability, and opinion with that partner. Training experience has its **own ceiling, below combat's**: drills make a unit sharp, but only battle makes it a veteran.
- **Losses are part of the record.** A unit rebuilt after heavy losses keeps its name and honours, but replacements dilute its experience.

## Installations
- **Academies** raise brigades, one at a time per level. They are founded in any of our provinces, priced and timed as military construction (the fortification slot's first tier).
- **Air bases** station squadrons, a wing of three per level. Every squadron is always based at one, and **rebases** only to a base with room. Air-defence batteries guard the bases.
- **Naval yards** build and station ships, a group of ten hulls per level.
- **Capacity grows** with the airfield and port development slots the economy already sells: one wing or group per tier.
- **Every nation starts** with the installations its forces already occupy.
- **Raising a unit** costs exactly what the arms market charges for that much power (`$ × genQuality / 1e9`, with the domestic price edge), takes the middle of GDD 9.1's delivery range for what it is built from (brigade 12 months, squadron 24, ship 42, air-defence battery 15), counts for nothing while it forms, and then **adds** its power to the nation's forces.

## How war is fought
1. **Detection first.** Recon (satellites, AEW, SIGINT, drones, recon teams) plus the existing intelligence coverage decides what each side *sees*. Unseen units cannot be targeted, and units in concealing terrain that are unseen can ambush.
2. **Land.** Brigades move along the graph. When hostile units meet in a province they engage, with combat width and modifiers by terrain (18.1) and entrenchment from fortification. Control of provinces *is* the front.
3. **Supply (18.2).** Traced over the graph through friendly-controlled provinces to a home hub, at road/rail capacity. Partial supply means attrition; supply cut means organisation collapses over 7–14 days; encircled with zero supply means surrender within 21 days.
4. **Air.** Squadrons fly missions from airfields within range: combat air patrol, strike, escort, reconnaissance, interdiction. A strike runs a sequence: detected, then intercepted by combat air patrol, then the SAM belt, then whatever is left hits the target. Losses and kills go on the service records.
5. **Strikes.** Air, missiles and drones pick a target in a province: roads/rail, power, food, industry, airfield, port, air defence, or detected units. Damage follows 18.3 (power grid, rail, port, refinery, fab), with repair times.
6. **Naval.** Ships move over sea provinces, with sea control, blockade, amphibious landings and carrier air wings.
7. **Missiles and drones.** Missiles are one-way strikes intercepted by SAM batteries; drones are cheap, attritable ISR or strike assets.

## Slices
1. **The graph, the order of battle and installations.** Adjacency ETL, `sim/graph`, unit types (`config/units`), the derived order of battle (`sim/orbat`), `unitStore` with renaming and service records, and a bare unit list. *(done)*
2. **Land movement.** Orders, paths, terrain speed, and unit icons on the map. *(done)*
3. **Land combat and control.** Engagements, terrain, entrenchment, province control, and the front derived from control for the player's wars. *(done)*
4. **Supply and encirclement.** *(done)*
5. **Air.** Basing, missions, interception sequences, and a strike forecast. *(done)*
6. **Strikes on targets.** Infrastructure damage and repair. *(done: power, rail, ports)*
7. **Naval, missiles, drones, recon.** *(done: missiles, drones, detection and ambush, ships at sea, naval battle, blockade; and carriers flying their air wings, amphibious landings)*
8. **AI commanders**, then AI-vs-AI wars on the map. *(done: the enemy commander (8a); every war on the map, a covering force on hostile borders in peace and war (8b); allies who can reach a war fight it (8c); the AI's navy holds the sea, flies its carriers and lands (8d); allies march through their partners to the front (8e))*

## The ground (slice 9 — owner's request, 2026-12-15)
Every terrain serves somebody and costs somebody else. One file, `config/terrain.ts`, holds the answer; every system reads it.

**A score from −1 to +1 for each terrain on 13 axes** — marching, armour, supply lines, defending, attacking, hiding a force, keeping an army healthy, building, roads and rail, ports, moving goods, farming, mining. The sign is the label (positive / neutral / negative *for* that thing); `1 + score × reach` is the effect, so what the panel says and what the sim does cannot drift. GDD 18.1's rows are the anchors (mountain −60% speed, jungle −50%, plains armour ×2, mountain +80% entrenchment, jungle +20%): the scores reproduce them exactly and `terrainSelfCheck` fails if they stop. Hills, forest, taiga, tundra and the polar cap, which the chapter does not price, are modelling choices — small, and in the same table.

**The ground between provinces.** `pnpm etl:ter` rasterises the province fills onto the elevation model and reads each border of the graph: its length, whether it follows a crest or a valley, and whether a river lies on it (graded by the hydrography's importance; navigable if it is a river on gentle ground). Measured, not assumed — the Pyrenees come out 53% crest, the Rhine 47% a navigable river border, the Danube 64% of Romania–Bulgaria.

| System | What the ground does |
|---|---|
| March (`sim/movement`) | the ground entered (walk, and drive for tracked units) × the border crossed (ford, crest, valley) — a road at both ends bridges it |
| Supply (`sim/supply`) | a kilometre of line costs what the ground makes it (a steppe is cheap, a bog is dear, a navigable river is a road); rivers, crests and chokeholds cost extra until bridged |
| Battle (`sim/combat`) | the type's own defence (hills, forest, a river through the province), the river the attacker must cross, the height he must climb, his room to manoeuvre, and the **frontage**: only as many brigades as the borders they cross can pass fight at once |
| Ambush | any ground that conceals (≥0.5) as well as the GDD's close terrain |
| Attrition | a foreign army loses a fraction of a percent a day to cold, heat, fever and bog, less what its supply line brings; none at home |
| Development | roads, ports, factories, fortifications cost and take more or less by the ground (`groundCost`); a hill is cheaper to dig in |
| Trade (`sim/trade`) | the gravity model's pull between two nations is scaled by how open their shared frontier is (a mountain wall closes it, a navigable river opens it) and by how freely each moves goods inside itself (plains, coast, barge rivers) |

**Chokeholds.** A border is a chokehold when it is a neck (short beside the provinces it joins — the bottom ~7% of the 120,786 measured borders) *and* too narrow to deploy more than eight brigades abreast. The pass, the bridgehead, the isthmus. They cap an attack's frontage and congest supply.

**Not yet:** the sea's own chokepoints (straits) and the AI choosing its offensives by crossing cost; `crossingsBetween`/`isChokehold` are there for both.

## The world watches (slice 10: WWPI)

`config/wwpi.ts` is the law, `sim/wwpi.ts` the pure monitor, `store/wwpiStore.ts` the daily tick (GDD 4.2).

`WWPI = Σ rung of every war × superpower × nuclear proximity × alliance interlock`

- **Rung is read off the war** (never stored): L3 any war; L4 ground held or front ≥ 8; L5 allies drawn in, front ≥ 35 or ≥ 6 provinces held; L6 a great power with ≥ 3 others; L7 great powers on opposite sides.
- **Bands (GDD):** < 40 normal · 40–65 elevated · 65–85 crisis · > 85 emergency. A band is called off only after holding 7 days.
- **Elevated / crisis / emergency widen the ceasefire test** (`dialogue.ceasefireAccepted`).
- **Crisis:** no AI declares war; opposed great powers warm monthly (back-channel).
- **Emergency:** the Global Crisis Summit — CRITICAL notice, game pauses, and the ceasefire test is at its widest. The player is offered ceasefires through the dialogue desk.
- The monthly briefing carries the Escalation Risk line.
- Great powers = top 5 of the power ranking (re-ranked monthly); multipliers are modelling choices, not GDD figures.
- Not yet: forcing AI-vs-AI wars to the table at the summit (tried by opening their peace talks; a reloaded save then priced the world 0.003% off the live one, cause not found — the save/load check caught it); the domestic-backing, coalition-size, runway and MAD escalation locks (GDD 4.1), the player's Summit panel.

## The world decides together (slice 11: the UN and clubs)

`config/orgs.ts` is the law, `sim/orgs.ts` the pure vote model, `store/orgStore.ts` the state, `features/hud/UnTab.tsx` the (bare) panel.

- **Bodies.** UN General Assembly (everyone, simple majority, advisory). Security Council: 5 permanent (USA, GBR, FRA, RUS, CHN, each with a **veto**) + 10 elected on two-year terms (5 turn over a year, ordered by a fixed hash so replays agree); 9 votes needed. The record's blocs (NATO consensus, EU two-thirds, the rest majority) vote on sanctions/condemnations too. Player-founded clubs choose their rule: majority, two-thirds, consensus, or majority-with-founder-veto.
- **A vote is derived, not rolled.** Each member scores it from its opinion of the proposer and of the target, shared blocs, pacts to the target, being at war with the target, being the target, whether the target is an aggressor, and (ceasefires) how worn down the war is. Score → yes/no/abstain at ±14. A player's lobbying moves one member by a known +/−22 for $8M; a player may cast by hand (a permanent member's "no" is a veto).
- **Motions** last 7 days. Kinds: sanction, condemn, ceasefire demand, authorise force (Council only); admit, expel, adopt a programme (clubs). A non-member needs a Council member with opinion ≥ 25 to sponsor.
- **What passing does.** Council sanction: every UN member that voted yes (or abstained and dislikes the target) imposes it, in one batch. Condemn: every yes voter's opinion of the target falls. Ceasefire demand: stands a year; each month both belligerents gain exhaustion and lose standing with the yes voters. Authorise force: yes voters and the proposer hold a casus belli (no "unprovoked" penalty). Assembly motions are advisory.
- **Vetoes cost.** The vetoer loses opinion with every yes voter, the proposer resents it, the Council's credibility falls (it recovers 1%/month; a low figure makes members decline to follow it), and the Assembly takes up a condemnation the Council could not.
- **Clubs you found** ($50M; invitees accept at opinion ≥ 10 and no war/rivalry): *mutual defence* feeds `pactPartnersOf`/`inDefencePact` (so the coalition engine, the AI's war weighing and the WWPI interlock all see it); *free trade* multiplies gravity pull ×1.35 inside the area; *coordinated sanctions* makes the club's sanction votes bind members. Joining warms members (+6), leaving costs (−12).
- **WWPI link.** The emergency summit tables a Security Council ceasefire demand for the war nearest to spreading — a belligerent on the Council can veto it.
- **AI.** Monthly: the defender's friends take an aggressor to the Council; the Secretary-General tables a ceasefire in a war that has worn both sides past 0.55.
- Not yet: AI-founded clubs, peacekeeping missions, an IMF-style weighted body, Assembly "uniting for peace" teeth, players reseating the Council.

## Performance and threads (w-perf-arch)

**Where the budget went.** A game-day is ~20 phases (continuous ticks, the daily pass, land/air/naval war, market, regimes, nuclear, peace, trade, briefing). Measured on a slow war day (CHN, 2 years): land war ~4.5 ms, daily pass ~4 (AI moves ~1.5, unrest scans ~1.1), market ~3, air ~1.7, economy ~1.5, navy ~1.4, regimes ~1, nuclear ~1. Flat: no single lever beats ~1.5 ms, and at top speed (12 h/s, snapshots at 10 Hz) the whole day lands in ONE snapshot callback (~1 frame in 20 carried 15–30 ms).

**Job queue (`sim/aiScheduler.ts`).** Each phase is a job on a strict FIFO queue; `aiTick(h, budgetMs)` queues the snapshot's jobs and `pumpAi(budgetMs)` runs them until `SIM.sliceMs` (4 ms, `config/gameConfig.ts`) is spent. Jobs capture their own args (the day's clock, `dt`) when queued, so the state sequence is the one the unsliced scheduler made whatever the budget; `aiTick(h)` with no budget (checks, tests) drains everything = the old behaviour. A backlog past 2 days drains in full; `engineSingleton` drains before saving on hide/close. Measured (check `performance: the frame…`): p95 per snapshot ~5 ms (was 17 ms per game-day), p99 ~9 ms; the first day of a campaign (index build) is the only >100 ms frame. Proof: `determinism: a sliced game-day is the whole game-day` (2 years, one job per frame, byte-identical digest).
- Also: `applyEffects` in the diplomacy store is copy-on-write (it cloned seven thousand-key maps per AI move), which also stops unrelated AI actions from invalidating the trade favour map / industry pass that key on `treaties` identity.

**Threads.** Today: `tick.worker` (clock/treasury over SharedArrayBuffer). The sim's state lives in main-thread Zustand stores, so only PURE jobs can leave the main thread. `engine/batchLane.ts` is the contract: a job (registered in `engine/jobs.ts`, run by `workers/batch.worker.ts`) is submitted on day D with a due day and APPLIED on the due day — the worker's answer if it has arrived, else computed on the spot. Same pure function, same input ⇒ identical value either way, so worker timing never changes history (check `determinism: the batch lane gives the same answer whoever computes it`). `createWorkerLane()` is not wired to any sim consumer yet: the AI_batch / market / events workers need a serialisable snapshot of the stores their jobs read (the favour map, `computeIndustry`, the trade matrix, AI move scoring are the candidates), and that is the next step, one job at a time.

**Check timing (`scripts/check/timing.ts`).** Perf bounds are the idle-CPU budget × `load()` (a fixed workload timed against `REFERENCE_MS`, clamped 1..4), and the headline budgets keep the best of up to 3 replays — contention only adds time, a regression is slow in every replay.

## Front of house (w-playable-ui)

A new player can: main menu → New Game (nation, Fog/Ironman, difficulty Gentle/Standard/Grim = starting-treasury ×1.5/×1/×0.6, `config/ui.ts`) → a five-step how-to-play guide (time stands still while it is read) → play. **Esc** (nothing selected) / **F10** / the ☰ button opens the game menu (pauses time): resume, save, load, settings, how to play, quit. **F5** quick-saves to slot 1.

- **Saves** (`lib/saveSlots.ts`, pure over a Storage): a save is every campaign localStorage key (`aetherion.*` / `aetherion-*`, minus slots and settings) copied verbatim into one slot record; 6 manual slots + a 3-slot autosave ring (every 3 real minutes, oldest overwritten). **Loading** (`lib/saveGame.ts`) freezes pending writes (`freezeDeferred`, otherwise the outgoing campaign's pagehide flush would overwrite the slot just restored), writes the keys back and reloads, so every store rehydrates on the same path as a browser refresh (the path the reload check already proves).
- **Settings** (`store/settingsStore.ts`, separate key, never part of a save): volume (stored; no audio yet), graphics auto/high/low (overrides GPU detection in `map/core/quality.ts`, next launch), rebindable keys (`KEYS` in `config/keybindings.ts` is the live map; `applyBindings`), tutorial toggle.
- **Outcome** (`lib/outcome.ts`): the GDD has no game over, so the only loss is the state having no province left; the win is reaching the 10-year horizon with ground held (play on allowed).
- Check section `menu:` — save round-trip byte-for-byte, failed/corrupt loads leave the live campaign alone, autosave ring, outcome table, rebinding, difficulty.
- Not yet: start-date choice (the world data is a 2026 snapshot), audio, cloud saves.

## The government's dials (slice 12: policy, elections, platforms — GDD Ch.13/21)

`config/policy.ts` is the table, `sim/policy.ts` the pure effects + runtime channel, `sim/election.ts` the vote allocation / forecast / platform shift, `sim/policyAI.ts` the AI review, `store/policyStore.ts` the state (persisted, sparse), `features/domestic/DomesticSection.tsx` the (bare) panel inside Statecraft → Overview.

- **Five dials**, integer levels *relative to the nation's customary stance* (0 = governs as before, so an untouched campaign is identical to the old game): **Taxation** (−2..+2), **Welfare and subsidies** (−2..+2), **Rationing** (0..2), **Conscription** (0..2), **Civil liberties** (−2 police state .. +2 open). Per-level effects are linear and live in `EFFECTS`.
- **Where each lands.** Tax → `computeLedger` tax line (+12%/level) and GDP (−0.8%/level); welfare → the social-spending line (+25%/level) and labourer/farmer militancy; rationing → absorbs 25%/level of food and goods shocks in `sim/pops`, costs GDP, angers capitalists/oligarchs; conscription → `forcesOf` personnel (+20%/level), GDP, farmer/labourer militancy, voter legitimacy; liberties → every class's militancy scale (±7%/level), intelligentsia/clergy, voter legitimacy, officer loyalty (repression buys the army). Ledger/personnel hooks are one multiplier each in `computeLedger` and `computeForces`, so the player and every AI power are priced identically.
- **One door.** `policyStore.apply` is the only writer: range, a 60-day cooldown per dial (a new government is exempt), a plain-words reason, a log. The player's panel calls `setLevel`; AI powers call `apply` from the monthly regime pass.
- **AI review** (`reviewPolicy`, ≤ 2 single-step moves a month, deterministic): empty treasury → taxes up / welfare down; food or goods shock → rationing (lifted when supply recovers); officers restless or coup pressure → liberties down (closed/hybrid) or conscription down (electoral); losing war → conscription up, peace → down; angry labourers/farmers → welfare up; revolting intelligentsia in a democracy → liberties up; election within 18 months and margin < 6 → welfare up / tax down; calm → one dial drifts back toward customary (a closed regime keeps its repression).
- **Regime change shifts the dials** (GDD 13.2). By election: every class > 8 points above the mean militancy wins its remedy a step (`REMEDY`: labourers→welfare, farmers→less conscription, capitalists→lighter tax, oligarchs→free market, intelligentsia→liberties up, clergy→liberties down); with no mandate the dials ease back toward customary. By coup: the junta's stance (liberties −2, conscription +1, rationing +1, welfare −1). Consolidation changes nothing.
- **Elections.** The count is still `sim/regime.electionResult` (deterministic; policy enters through legitimacy and class militancy). `election.forecast` shows the same arithmetic ahead of time with the clout-weighted vote by class, so the player can govern against a defeat. Policy legitimacy: voter-facing dials count in full for ELECTORAL, half for HYBRID, not at all for CLOSED.
- **Coups** use officer loyalty = legitimacy + bought loyalty + policy loyalty − officer militancy (unchanged shape).
- Check: `pnpm check --only domestic` (22 checks: ledger/class/army effects, cooldown/range, AI soak, save/load of dials).
- Not yet: policy-driven per-province effects, dial changes feeding the AI's *diplomatic* opinion of the player, tax/welfare in the Budget tab, a "refuse the vote" lever, minority-party/coalition governments, civil war.
## The brakes bind (w-escalation: escalation locks, the Summit panel, the save/load oddity)

`config/escalation.ts` is the law, `sim/escalation.ts` the pure judgment, `sim/escalationNow.ts` gathers the facts and registers the gate (`sim/escalationChannel.ts` is how the diplomacy store and coalition engine, which cannot import it, ask). `features/hud/SummitTab.tsx` is the panel (Statecraft → Summit).

- **A lock is tested against the rung a step lands on.** Declaring war on a state with pact-bound defenders lands on L5 or higher (`prospectWar` adds the defender's friends in reach and the attacker's own partners who dislike the target); a plain war on an unguarded neighbour is L3 and meets nothing.
- **Four locks (GDD 4.1), one function for the player and every AI:** *support at home* (legitimacy/100 + 25% if attacked + 12% with grounds − 10% unprovoked; needs 50/70/85/85% at L4/5/6/7, and a democracy's parliament needs 5 points more); *the odds* (their coalition's strength over ours ≤ 2.5 from L4); *runway* (reserves, cut 6% per sanctioning state to 50%, over the yearly burn at that rung — 2/4/8/14/22% of GDP — at least 6 months from L4); *nuclear shadow* (from L5: rung risk 30/60/100% × the two coalitions' best deterrents; above 15% is a hard brake — one-sided arsenals are not mutual).
- **Where it bites.** The player's `availability` for declare war and attack (the reason is the lock's own sentence); the AI's `declare_war` appetite (tested last, the dear check); a state that joins a war *by choice* in `coalitionTick` (one bound by a pact answers its obligation regardless).
- **Calibration at day 0:** RUS→EST L7 blocked on all four; TUR→GRC L6 blocked (backing, odds); every unguarded war L3, no lock applies. Not tuned further: balance is w-qa-balance's.
- **Not modelled:** AI treasuries (an AI's reserves are its opening reserves grown with its economy), supply-chain integrity beyond sanctions, nuclear use / grey-zone steps as locked actions, the AI "seeking dialogue" when the odds lock fires (it only declines).
- **The Summit panel:** the index with its working, what the band does in plain words, the heaviest wars (with "Call for a ceasefire" → Security Council), the locks on the next step of each of the player's wars, and a what-if for any country.
- **The summit now seats AI belligerents.** At EMERGENCY the heaviest wars the player is not in open talks (`openContact`).

### The 0.003% save/load oddity — root-caused (it was never the talks)

Reproduced with *any* war fought by units (no talks at all). The ledger is priced from channels the **daily passes derive from the front lines and that no save carries**: the commodity price shock and idle factories (`marketWatchDay`), the blockade (`navalWarDay`). A reload prices the ledger before the first pass; the running game heals within one game-day. Carrying the live blockade and running `marketWatchDay` once makes the reloaded GDP equal the live one to the dollar. Two things in the *harness* also hid it: the unit store was not snapshotted, and its rehydrate (`publishInfra`, `publishRaisedOf` — now exported) was not mimicked. Check: *save/load: a summit that forced two AI states to the table reloads the same*.
- **Real, cosmetic:** the first daily pass after a load re-announces a price rise ("Fisheries up 17% on the war") the running game had already announced, because the shock starts from nothing. Fix, for whoever owns load: restore the shock and blockade silently at load (`marketWatchDay` with `before` seeded; republish the blockade from unit positions).

### UN / clubs follow-ups

## The hard war (slice 12 — owner's request, 2026-12-15, worker/w-war)

Owner's brief: every district hard to take; real strategy; risk that pays; roads and highways; progress per district; artillery, armour, infantry, air support, raids, strikes, drones all in a **setup that pays off, not just numbers**; a small force must be able to hold a large one by strategy and defences. Still **deterministic, no dice**; still pure sim + thin store; every tunable in `config/hardWar.ts`; every user-visible reason in plain words (registry labels, never identifiers).

| Slice | What | Status |
|---|---|---|
| 12a | **The hold**: a district is *taken over time*, not on contact (capture progress `contest[pid]`); dig-in (days stood), fatigue, postures (HOLD / ENTRENCH / ELASTIC / ASSAULT), combined-arms synergy, obstacles (mines), air cover | see PROGRESS.md |
| 12b | **Roads and highways**: build a road or highway on a *link* between two adjacent districts you hold; speeds marches, cheapens supply, lifts both districts' economy; strikes cut it, conquest hands it over | |
| 12c | **Operations**: raids (SOF / airborne / armour deep strikes on depots and guns), artillery fire missions + counter-battery, drone swarms vs armour, close air support | |
| 12d | **AI doctrine** (posture, dig-in, raids) + **balance proofs**: "David" scenarios in `pnpm check` | |
| 12e | **Perf audit**: duplicate loads, N+1 / n² scans removed, budgets in `pnpm check` | |
| 12f | **Stats page**: whole-game history sampler + dedicated full-screen charts (hand-rolled SVG), war section deepest | |

### 12a — the rules
- **Capture progress.** A district whose defenders are gone is not yet taken: `contest[pid] = { by, p }`, `p` 0..1, rising `1/captureDays` a day while a holding brigade of the enemy stands in it with no defender present; flips control at 1. `captureDays` grows with the district's population density (cities), fortification tier, ground defence score, obstacles, and the local unrest; shrinks with the occupier's roads (link tier) and the square root of brigades holding. Defenders re-entering unwind it at twice the rate. Peace clears it.
- **Dig-in.** `Unit.stood` = days without moving; entrenchment = `max × (1 − e^(−stood/τ))`, scaled by the ground's `building`/`defending` score and the ENTRENCH posture (×2 rate). Defenders' fire is multiplied by `1 + entrenchment`. Moving, retreating or attacking resets it.
- **Fatigue.** `Unit.fatigue` 0..1: attackers +0.04 a day engaged (ASSAULT ×2), defenders +0.015, −0.05 a day out of contact. Fire ×(1 − 0.35·fatigue). A defender who can rest while an attacker grinds wins on time, which is how a small force outlasts a large one.
- **Postures** (`Unit.posture`): HOLD (default); ENTRENCH (digs twice as fast, attacks at half); ELASTIC (loses 40% less, costs the attacker 15% more, and trades ground for time: withdraws to the next district when the enemy's fire is ≥ 2× its own, instead of fighting to the break point — the district then falls to the capture clock); ASSAULT (+30% fire, +40% own losses, fatigue ×2, no withdrawal until 30%).
- **Combined arms.** Per side: which arms are on the line (screen = infantry/airborne, punch = armour/mechanised, fires = artillery in or beside the fight, air = air superiority over it, shield = SAM cover). Fire × `0.8 … 1.35` by how many of the arms the situation needs are present; armour without a screen in close ground is penalised.
- **Obstacles.** `mines[pid]` 0..3 laid by a held brigade for a price: each tier adds losses to attackers entering and slows the capture; attackers clear them while they stand there; conquest wipes them.
- **Air cover.** Air superiority over a district (patrol power, own vs enemy) gives the side holding it a fire bonus, capped; SAM cover in the district halves the enemy's.
- **The David proof** (`pnpm check`): a small, prepared, combined-arms force on hard ground holds a 3× unprepared one for ≥ N days while costing it more than it loses; the same small force unprepared collapses. That is the acceptance test of the whole slice.

### 12a status — DONE (commits 6bb1bab…): `config/hardWar.ts`, `sim/hold.ts`, `sim/skirmish.ts`, `store/landWar.ts` (4b hold pass)
- A march no longer takes ground in passing; **standing in a district is what takes it** (`unitStore.contest`). Existing checks that assumed instant capture now run the clock.
- `sim/skirmish.fightOut()` plays a battle forward with the campaign's own rules: the **forecast** the panel shows and the proof harness. David proofs in `pnpm check` ("the hard war"): 3 prepared brigades hold 9 in a pass and a fortified city; unprepared they are overrun; in the open preparation still costs the attacker ≥15 points more.
- Terrain feeds every part: capture days (ground defence, density, size), dig-in (ground's `building` score), battle (class + type + river + height + frontage), obstacles, raids (concealment), roads (`roadworks` cost), supply.

### Forgetting and cohesion (owner decision 2026-12-15)
Experience is **age-based**: with no fresh battle it halves every 7 years, drill training every 2; **20% of the peak stays as glory**. Twenty quiet years leave ~31%. `ServiceRecord.lastCombat/lastDrill` + `CLOCK` (set each game-day) make it O(1) per unit. **Cohesion** (`Unit.bond/bondAt`): +0.04 a day fighting beside the same army, +0.15 per joint exercise, half-life 3 years, worth up to +8% effectiveness inside Dupuy's cap. Never a table of pairs, so history cannot grow with the campaign.

### 12b — DONE: roads and highways (`config/roads.ts`, `sim/roads.ts`, `sim/roadChannel.ts`, `store/roadStore.ts`)
A **link** joins two neighbouring districts you hold: road ($1M/km, +35% march speed, supply −25%) or highway ($8M/km, +90%, −45%), both lift the two districts' output and trade (ramps over 60 days, pays upkeep). A strike on either end's rail cuts it; conquest of both ends hands it over. Cost scales with the ground (`roadworks`), time with length. AI sides lay links too (time only: no AI treasury is modelled — ceiling).

### 12c — DONE: raids, fire missions, drones (`sim/raid.ts`, `store/operations.ts`)
- **Raid** (special forces 500 km / airborne 900 km / armour & mechanised 200 km): after 2–3 days hits the guns, batteries and depots in an enemy district and cuts its supply for up to 20 days; pays when the ground hides it and the garrison has not seen it, is destroyed against a strong awake garrison.
- **Fire mission** (artillery, own or neighbouring district): wears seen enemy brigades down, keeps them from digging in; the enemy's guns answer if they have found the battery (counter-battery).
- **Strike drones** hit armour harder in proportion to how armoured the target is (`AIR_COVER.droneVsArmour`).

### 12d — DONE: the AI's doctrine (`config/doctrine.ts`, `sim/doctrine.ts`, `store/aiDoctrine.ts`)
Competence (state capacity 30%, tenure 20%, army quality 50%; hook `competenceHook` for named ministers/generals later) and regime style (autocrats spend lives, democracies don't) decide stances daily (ELASTIC when outmatched with room to give; ENTRENCH; ASSAULT only for an aggressive regime with a 2:1 edge), weekly mines/roads/fire missions/raids (its own arithmetic must say the raid pays), monthly works on the frontier it faces — **also in peacetime** — capped by what its army can man. War declaration gate unchanged (owner: "plans as a bonus"). Ceiling: named people; AI roads/works cost time not money.

### 12e — perf audit (w-war, 2026-12-15) — what was found and fixed
Profiled a two-year CHN campaign (`node --cpu-prof`) and A/B'd against main in a detached worktree. Fixed:
- **Dig-in and fatigue are DATES, not counters** (`Unit.stoodSince`, `fatigue`+`fatigueAt`, read with `stoodDays`/`fatigueNow`): a unit that stands still is never rewritten, so a quiet army costs nothing per day. (The counter version rewrote every brigade every day: +0.8 ms/day and a persistence write for each.)
- **Sky scan is lazy** (only when a battle needs it), **operations pass is flagged** (`opsPending`: no raids/fire missions → no scan), **per-day land index** shared by the doctrine pass, district worth memoised per pass.
- **`seaRoute` memoised** (static sea graph; was the hottest function in a naval war: 6000-entry bounded memo).
- **A\* heuristic** widens for highways only when a link exists (otherwise every march expanded ~2× the nodes).
- **Diplomacy `applyEffects` copy-on-write** (w-perf-arch did the same; theirs kept on merge) and **allocation-free `pairMods`**.
- **Duplicate map load**: React StrictMode mounted the globe twice in dev and fetched all 268 MB twice; an in-flight dedupe in `mapLoader` is pinned to the UI master (src/map is theirs) rather than edited here.
- Not a bug but worth knowing: slower conquest keeps wars (and their naval/air phases) alive longer, so a campaign's per-day cost rose ~15–20% against main. That is the model working, not waste. Perf checks are flaky under load: A/B interleaved, several times.
**Soak** (`pnpm check --only soak`, `--deep` for 30 years): every history/record/tally is bounded by the calendar or the nation count, never by war size — monthly samples (600 max, older thinned), per-nation tallies (fixed record), per-district state only where a war touches it, experience as dates, cohesion as one number per unit (never pairs).

### 12f — statistics history (store/statsStore.ts, config/stats.ts) — DONE on the sim side
Monthly `Sample` for the player's nation, `WorldSample` for the leading powers, a `WarTally` per nation (strength lost/inflicted in brigade-equivalents, battles, districts taken/lost, surrenders, raids and whether they paid, fire missions) and `lostByType`. `planOf(side, foe)` (store/aiDoctrine.ts) reads what a power has prepared against a rival off the map. The page itself belongs to the UI master (pinboard P-007).
## Map art and the navigable-river hook (map-art slice, 2026-12-15)
The close-up map plants stamps (trees, crags, cactus...) and a ground detail texture per terrain (`src/map/art`, `src/config/mapTheme.ts`, assets baked from the CC0 Kenney Map Pack by `scripts/art/build-map-art.mjs`). Stamps keep off borders and off the province centroid, so units and labels stay readable.

**Hook for river "sliver provinces" (not implemented).** Rivers draw as tapered ribbons from `rivers2.bin` (`[nPts, importance, x,y...]`, importance 1 = major). When the province pass cuts the navigable lower reaches into thin provinces navy can enter, those provinces need only (a) a terrain id in `TERRAINS` (e.g. `RIVER_REACH`) with scores in `config/terrain.ts`, (b) a `STAMP_SPECS` entry or none (a province with no spec gets no stamps, which is right for water), and (c) a ground colour in `MAP_THEMES.*.terrain`. The stamp field already skips any province whose terrain has no spec and keeps every stamp a clearance away from its own boundary, so a sliver never grows trees across the water.
