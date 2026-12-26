# SPEC: war, battles, sieges, blockades, air, diplomacy, trade and the AI (FINAL, owner answered; awaiting go-ahead)

Owner's brief (2026-12-21): hyper-realistic but playable diplomacy and trade; a combat spec for how units work together and how battles happen and how movement makes battles, with dramatic battles where strategy and manoeuvre count; sieges and blockades; air battles and air-defence effect; battle reports in notifications; an epic AI; fix everything in `docs/SHIP_REPORT.md`; split so separate sessions can build it without circular dependencies. **UI/UX and HUD come last; mechanics and AI first.**

Sits beside `docs/SPEC_ARMS.md` (units, plants, stockpiles, arms trade, unit age) and `docs/UNIT_SPECS.md` (unit rows). A later spec will join military and economy once claude-darth finishes developments and economies (`docs/DARTH_PROMPT_5.md`).

**Measures (owner's rule): distance is PROVINCES, time is TURNS.** Real km and days appear only as the source of a class. A turn is a week; inside a turn a battle runs in daily steps (see 3).

Nothing here is built. Section 12 holds the owner's final answers.

---

## 0. Dependency rules (no circles)

**One-way layers.** A layer reads only layers below it. If two things seem to need each other, one reads the *previous turn's* state of the other.

```
L0 Foundations   measures, seeded luck, unit state (age, skills, supply), war ledger, turn account
L1 Movement      reach, supply and operational range, zone control, encirclement
L2 Ground battle phases, flanks, reserves, breakthrough, pursuit, sieges
L3 Air           air-base range, sky contest, raids, air defence, missiles
L4 Sea           naval battles, blockade (port, strait, coastal wall), amphibious
L5 Diplomacy     relations, treaties, casus belli, ultimatums, war score, talks, mediation
L6 Trade         routes, tariffs, embargoes, leverage, smuggling, arms licences
L7 AI            campaigns, blockades, combined arms, diplomatic play
L8 Reports       battle reports, turn account, notices (reads everything, writes nothing)
L9 UI / HUD      last
```

**Turn pipeline (fixed order, each phase reads earlier phases of this turn and the past):**
1. Diplomacy decisions applied (declarations, ultimatums expiring, treaties) → war ledger changes.
2. Orders resolved: movement, supply reach.
3. Air phase (sky contest, raids, missile strikes, air defence).
4. Sea phase (naval battles, blockade states set).
5. Land phase (battles in daily steps, sieges advanced).
6. War score updated from 3 to 5; talks and mediation offers raised.
7. Economy applies: blockade % and siege state **cut** revenue and imports (economy reads them, never writes them back this turn); trade routes re-priced; stocks flow.
8. Reports and turn account built.

**Specific circles broken:**
- *Blockade ↔ trade:* blockade is set in phase 4 from ships alone; trade reads it in phase 7. Trade never decides who is blockaded.
- *War ↔ diplomacy:* diplomacy opens a war only in phase 1; war results reach diplomacy only as `war score` in phase 6. Peace talks read score and apply in the next turn's phase 1.
- *Supply ↔ battle:* supply is computed in phase 2 from last turn's zone control; a battle changes control, which only matters next turn.
- *Competence ↔ luck:* luck reads competence; competence changes only after battles (end of phase 5) and exercises (phase 7).
- *AI:* reads state, issues orders in phase 1/2 only. No AI-only shortcuts.

## 1. Foundations (L0)

- **Seeded luck.** One seeded generator per engagement (turn seed, battle id, day). Small bounded swing, never decides alone; scale grows with uncertainty (fog, bad weather, surprise, new doctrine, low competence, bad supply). Same save, same result (determinism check stays). **Upsets are very rare and need many factors**: a 2nd-generation squadron beating a 5th-generation one needs lined-up competence gap, exercises, terrain, surprise, enemy air-defence failure, enemy supply failure *and* a luck tail. Cap the luck so no single factor beats a two-generation gap without at least three others. The report names every factor that made the upset.
- **Unit state** (shared with `SPEC_ARMS` section 11): strength (health), **age and wear**, supply state, morale, **competence skills** (below), experience.
- **Competence is per skill, not one number.** Skills: armoured manoeuvre, infantry assault, defence and fieldworks, artillery, night and weather, amphibious, siege, air-to-air, air-to-ground, anti-ship, anti-submarine, air defence, logistics. A unit's rating in each moves 0–100 and uses the skills its kind needs. It is built by:
  - **Exercises** (cost money and stocks, take the unit off the line for turns, gain in the skill drilled; joint exercises with allies give extra and raise relations).
  - **Combat experience** (battles teach more than drills, cost lives; veterans fade without fighting).
  - **Doctrine and commanders** (national doctrine and named commanders add skill bonuses to units under them; commanders gain from wins, die or are sacked).
- **War ledger** (new, shared by all later layers): per war, sides, declared reason, aims, `war score` per side from battles, zones held, sieges, blockades, strikes; exhaustion per side; ceasefire state.
- **Turn account** (from the ship report, see 11): one record per turn the player's country produced, which L8 renders.

## 2. Movement and operational reach (L1)

- Movement is by province hops; supply reaches a number of provinces from a depot, base, port or airhead (**supply reach**, in provinces). Past it a unit's supply state falls each turn (attrition, lower fire, lower morale).
- **Zone control** per zone: held, contested, cut off. A force with no friendly zone on any approach is **encircled** (cut off).
- **Operational range** by mobility: foot short, mechanised long, airborne by air base range, amphibious by ship.
- **Unit speed (owner, 2026-12-21):** every unit model has its own **speed, in ZONES per turn** (a province has several zones), a column in the unit spec row (`config/unitSpecs`). Faster units cover more provinces a turn; slower ones fewer. Terrain, roads, rail, weather, supply and unit health scale it (see section 16). Deploy-to-base transit and blockade station-taking use it.
- **Movement can make battles**: entering an enemy-held zone or an enemy entering yours opens an engagement next phase; **meeting engagements** happen when two forces enter one zone the same turn.
- **Surprise and initiative**: who moves first decides who attacks; hidden approach (fog of war) and ambush decide who is surprised; reconnaissance (air, spies, scouts) lowers surprise.
- Orders refused give a **plain reason** and the nearest valid alternative (ship report 3.3).

## 3. Ground battles (L2)

Battles are fought **in zones**. A province falls when its zones fall. A city zone can be besieged (3.2).

### 3.1 Phases (multi-day; **a battle runs as long as needed, until a zone is captured or lost; a battle is always for land**; it carries over turns, played in daily steps)
1. **Approach**: forces take positions; recon and surprise resolved; artillery and air prepare.
2. **Engagement**: front-line fire, with terrain, height (units above take less), fortification, air cover, supply, competence and luck.
3. **Decision**: either side's line **breaks** (morale or flank collapse), **holds** into a stalemate, or is **encircled**.
4. **Pursuit or retreat**: a broken side retreats to a friendly zone (not if cut off); the winner pursues with mobile units, cutting losses.
5. **Aftermath**: zone control changes, buildings in the zone wear (existing zone wear), prisoners, equipment lost, wounded recover later (existing recovery).

Between turns the player can **reinforce, commit reserves, retreat or change stance**. A battle has no turn limit: it ends only when a zone changes hands (or a side retreats off it). Air and sea fights are not 'battles' in this sense: they are actions that support or contest a land battle, a siege or a blockade.

### 3.2 How multiple units work together
- **Roles on the line**: front (holds), support (artillery, rocket, air), mobile (armour, mechanised: flank and pursuit), reserve (committed when the line tires or a gap opens), command (commanders: bonus).
- **Combined-arms bonus** from the existing readout: tanks with infantry, artillery with infantry, air cover, engineers vs fortifications; missing arms hurt (tanks alone in a city).
- **Flanking**: attacking one zone from two or more adjacent zones or provinces adds a flank bonus; a defender's front cannot face all; **encirclement** cuts supply and traps (morale collapse, surrender chance).
- **Reserves and breakthrough**: a second line commits automatically or by order; a broken line lets mobile units through for pursuit and deep strikes (supply depots, HQs, airfields).
- **Entrenchment** (existing `hold`) and **fieldworks** build over turns; river and mountain crossings cost.
- **Stances**: attack, defend, hold, delay (trade space for time), withdraw.

### 3.3 Sieges (the owner's rule)
- **A siege starts when the urban zone is surrounded**: every approach zone to it is held or contested by the enemy, and no friendly force can relieve. (Port cities also need the sea approach blocked to be fully surrounded, else supply still arrives by sea.)
- **Effects each turn**: the zone's developments **stop earning**; its share of the province's output and trade is lost; **food runs out → unrest and starvation, civilian losses**, defenders' supply and morale fall; **bombardment** wears the zone's developments (zone wear), the defender can patch little.
- **Ends by**: surrender (stores and morale gone, or the owner's order), **assault** (costly, uses siege skill and engineers), **relief** (a relieving army reaching the zone or an airlift), or **breakout** (garrison attacks out at a cost).
- A fallen city gives a large legitimacy and prestige swing for both.

## 4. Air (L3)

- **Air bases have a range in provinces.** Aircraft fly from a base to targets within range (reduced by ship-launched or carrier basing, extended by tanker support if later added). Range limits strikes, patrols, escorts and air battles.
- **Air battles happen when:**
  1. **Contest of a sky**: fighters on patrol over a province contest air superiority each daily step; winner gives its ground and naval forces an air bonus and denies the loser's.
  2. **Interception**: a strike or bomber run in range of enemy fighters and shield sites is intercepted on the way in.
  3. **Over fleets and carriers**: air battles around ships.
  4. **Base attacks**: aircraft caught on the ground, runways cratered, a base's sortie rate cut.
- Resolution uses generation, numbers, competence in air-to-air, supply (fuel and munitions), AWACS or radar coverage (detection), luck and surprise; rare upsets per 1.
- **Air defence (shield sites, built as zone buildings, already in the game)**:
  - **Damages aircraft health** passing through the radius, scaled by site health and effectiveness; stealth and low-flying reduce it.
  - **Intercepts missiles** by effectiveness, tier and salvo size; saturation leaks.
  - **Absorbs or ignores damage**: a strong shield can take a strike's damage on the site instead of the zone; weak missiles are ignored.
  - **Suppression**: strikes on shield sites first open the sky; a damaged site stops less.
- **Missiles** (with `SPEC_ARMS` types and province ranges): launched from silos, ships, air-launched; the stockpile type is picked at launch; hit zones and units per the unit spec; defence reduces them as above.

## 5. Sea and blockade (L4)

- **Naval battles** by the existing naval war and unit spec, now with phases (sighting, engagement, disengage), air cover, submarines, carriers, and the seeded luck.
- **Blockade kinds** (all stations of naval units in sea provinces):
  1. **Port blockade**: station ships in the sea province at a port, choose the **target country**. The percent cut from that port's trade revenue, imports and exports scales with the blockading force's strength on station against the port's capacity and the defenders' ships and shore defences; **several units add up to 100%**. A weak or out-of-supply force gives a low percent.
  2. **Strait and waterway blockade**: block a strait or canal; passage stops for everyone's trade through it (or those of the chosen target), forcing reroutes (trade layer 7).
  3. **Coastal wall**: link several adjacent sea provinces into one **blockade line** along a long coast; ports behind the line are cut by the line's weakest-link-adjusted percent. Gaps leak.
  4. **Neutral shipping rules**: third-party ships may try to run it (risk of being stopped, seized or sunk); stopping them can cause incidents with their country.
- Blockade strength per unit = effect of strength, health, supply, competence (the matching skill), detection and weather; reduced by enemy ships contesting the zone, air and submarine threats. A blockade needs the blockading unit to **hold the sea province** (not driven off).
- **Casus belli**: **blockading a country you are not at war with is grounds for war** (they get a justified reason, relations and prestige fall for the blockader).
- **Smuggling and evasion**: a blockaded or sanctioned nation leaks through neutral ports at a price and a risk (trade layer 7).
- **Amphibious assault** (answer to ship report decision 9): troops and ships escort; landing at a coastal zone; supply by sea; air and shore defence; flows like other orders (pick, valid targets only, odds and cost, confirm).

## 6. Diplomacy (L5)

- **Relations**: three separate numbers per pair: **regard**, **trust**, **fear**, plus **prestige** affecting both (higher prestige: more respect, easier terms, more fear).
- **Treaties with obligations**: alliances, defence pacts, non-aggression, trade pacts, basing agreements; each has real obligations (who joins whose war, what is owed) and costs for breaking them. A treaty card states what it obliges in plain words (ship report 3.5).
- **Casus belli and legitimacy**: a war needs a reason; good ones (blockade, border incident, broken treaty, ultimatum refused) cost less; bad ones cost standing and stability; the declaration screen shows stakes first (who joins, what it costs both, what winning looks like).
- **Ultimatums**: demand provinces, reparations, regime change, demilitarisation; a deadline in turns; refusal opens a war with **limited war aims**.
- **Blocs and world opinion**: blocs, the UN and world opinion that sanction, mediate and react to acts (blockades, atrocities, nuclear use).
- **War score and exhaustion**: visible per side from battles, sieges, zones held, blockades and strikes; exhaustion rises with losses, time and unrest; it forces talks.
- **Peace**: a **talks table** where ceasefire and peace terms (provinces, reparations, demilitarised zones, vassalage, arms limits, return of prisoners) are chosen; the other side answers by war score, exhaustion and their aims; **mediators** (third parties offer; the player can mediate others' wars).
- **Limited war aims do not auto-end** (owner's rule): if the player issued an ultimatum for certain provinces and, after war, holds them, the player gets an option to end the war **with the enemy agreeing**; it is **not binding** (either can resume, with legitimacy costs). 
- **Losing**: provinces fall away **one at a time** at stability 0, each shown on the map and in a notice (ship report decision 1).
- **Scaled costs**: stability and prestige costs of declaring and fighting scale with the war's size, not a flat shock (ship report B2).

## 7. Trade (L6)

- **Routes**: goods move by routes through ports, straits and canals; blockaded, closed or embargoed links stop or reroute them at a price.
- **Tariffs, embargoes, export controls**: tools to punish or protect; arms and technology export licences (ties to `SPEC_ARMS` arms market); sanctions with real bite and cost to the sanctioner.
- **Trade dependence and leverage**: who depends on whom for oil, food, metals, arms; leverage appears in diplomacy and in war (cutting supply hurts the dependent).
- **Smuggling and sanctions evasion**: leaks through neutral ports at a cost and risk, scaled by blockade strength and neutral willingness.
- **Market limited by local demand** (ship report decision 4): earnings depend on the zone's demand.
- All deals state terms and consequences on the card (ship report 3.5).

## 8. The AI (L7)

AI nations, using only the same actions and information as the player (fog included):
- **Plan campaigns**: choose objectives, concentrate forces, use flanks, encirclements and amphibious landings; defend by depth; withdraw when losing.
- **Blockade and siege**: use fleets to blockade, surround cities, defend its own ports and straits and run neutral shipping.
- **Combine arms and air**: win the sky first, then strike, then ground; protect its own sky with shield sites.
- **Diplomatic play**: build alliances, send ultimatums, mediate, sue for peace when losing, betray treaties when it pays, trade arms, run sanctions.
- Bounded and performant (no per-province daily scans; schedule by the existing AI scheduler).

## 9. Reports (L8)

- **Battle report** in notifications for every battle the player is part of or ordered: *before*: forces, odds, terrain, supply, air cover; *day-by-day story*: what broke, who held, what changed; *losses and what was taken*: casualties by unit, equipment lost, prisoners, zones or provinces taken, buildings damaged; *why*: plain-words causes (flank, supply, air cover, terrain, surprise, experience, luck).
- Uses plain words from the registry; no ids, codes or warehouse names (Metis plain-words rule and `eval` scan).
- **Turn account**: one "what happened" per turn: money in and out by cause, stocks crossing a line, orders finished, things to answer now, then the rest.
- **Notices about the player's own country only; clubbed** (ship report decision 8): ten markets finished in a turn are one report.

## 10. Build slices (each is a session; each pushed and playable with checks before the next)

| # | Slice | Layer | Needs | Done when |
|---|---|---|---|---|
| S1 | Foundations: seeded luck, unit state, competence, war ledger | L0 | none | luck deterministic on reload; competence moves; checks |
| S2 | Reach, supply, zone control, encirclement, plain refusals | L1 | S1 | cut-off forces suffer; order refusals say why |
| S3 | Ground battle phases, flanks, reserves, pursuit, stances | L2 | S1,S2 | multi-day battles resolve; upsets rare |
| S4 | Sieges | L2 | S2,S3 | surround an urban zone, effects, relief, breakout |
| S5 | Air bases range, sky contest, raids, shield effect on aircraft and missiles | L3 | S1,S2 | air battles run; shields change outcomes |
| S6 | Naval phases, blockades (port, strait, wall), neutral rules, amphibious | L4 | S1,S2,S5 | blockade % scales; casus belli raised |
| S7 | War score, diplomacy (relations, treaties, casus belli, ultimatums, talks, mediation, limited aims) | L5 | S1; reads S3–S6 | wars end by talks; ultimatums work |
| S8 | Trade routes, embargo, tariffs, dependence, smuggling | L6 | S6,S7 | blockade cuts trade by the %; sanctions bite |
| S9 | Competence systems: exercises, doctrine, commanders | L0 | S3 | exercises raise skills; veterans fade |
| S10 | Reports: battle report, turn account, clubbed notices | L8 | S3–S8 | the report tells the story and why |
| S11 | AI: campaigns, blockades, air, diplomacy | L7 | S3–S8 | AIs fight, siege, blockade and bargain |
| S12 | Ship-report fixes (11) not covered above | mixed | per fix | checklist ticked |
| S13 | UI / HUD | L9 | all | playable end to end |

**Parallel work**: S3 and S5 can run together after S2 (different files, they share only `war ledger`). S6 starts once S5's air interface exists. S7 and S8 can overlap after S6. Never two writers on the same files.

## 11. Ship report fixes, wired in

| Ship report | Where it lands |
|---|---|
| B1 provinces fall one by one, notice and map | S7 (losing), S10 |
| B2 war cost scaled, mediation and talks, can end a war | S7 |
| B3 empty stock hurts visibly with a fix | S12 (stock effects), S10 |
| 3.1 the game says when something goes wrong | S10 turn account + warnings |
| 3.2 money adds up; bar shows next real change | S12 (top bar reads the real change), S10 |
| 3.3 war is blind: odds and cost, refusal reasons, front shows who is winning, peace answers | S2, S3, S7, S13 |
| 3.4 notices noise, own country only, clubbed | S10 |
| 3.5 cards lack terms | S7, S8 (cards state terms and consequences), S13 |
| 3.6 price before any spend | S12, S13 |
| 3.7 recruiting hard; air and naval start full | S12 (everyone starts with a force and free berths), SPEC_ARMS pipeline, S13 |
| 3.8 build screens disagree | S12, S13 |
| 3.9 earnings late and unexplained | S12 (ramp told), S10 |
| 3.10 onboarding teaches real time | S13 (copy) |
| 3.11 turn freezes the screen | S12 (perf: turn off the main thread or chunked, live screen) |
| 3.12 text and contrast | S13 |
| 3.13 wrong state shown | S12 |
| 3.14 small nation starts with nothing | S12 (everyone starts with a force) |
| Decision 6 everyone starts with a force | S12 and SPEC_ARMS start rule |
| Decision 7 tactical strike renamed and separated | S12 |
| Decision 9 amphibious | S6 |
| Decision 10 events and rivals in peace | S11 (AI) and later events |
| Balance: markets spammable | S8 (demand-limited) |
| Balance: war all cost no payoff | S7 (scaled costs, aims, spoils) |

## 12. Decisions (owner, 2026-12-21)
1. **Battle length: as long as needed**, until territory is captured or lost. **A battle is always for land** (a zone).
2. **Neutral ships running a blockade: stop and turn back; seize or sink only at war** with the cargo owner or the destination. Stopping can cause an incident.
3. **Siege: civilians die and legitimacy falls** with siege length, less if a relief corridor was offered.
4. **Upsets: about 1 in 100, and genuinely random**: streaks of upsets are possible, and long stretches with none. Each upset is explained in the report. (The generator must not smooth them out; independent draws, with the several-factors rule still deciding eligibility.)
5. **Exercises cost money plus ammunition and fuel, and the unit is off the line.** They also **give prestige and diplomatic regard with the countries taking part**, and **nations we have exercised with are more likely to sell us arms** (ties to the arms market in SPEC_ARMS).
6. **The AI has the same fog of war as the player.**
7. **Slices: agreed as in section 10**, handed to sessions after claude-darth finishes economies and the joint military-and-economy spec is written.

## 13. Additions from the answers
- Exercises become a diplomacy input (regard, prestige) and an arms-market input (seller willingness); both read the exercise log, which is written in phase 7 of the turn, so there is no circle.
- Because a battle has no turn limit, a stalemate rule is needed so it cannot run forever: **exhaustion and supply** decide it (an attacker out of supply or morale must withdraw; a defender cut off must break out or surrender). Added to S3.
- Air and sea actions do not own a battle record; they write to the war ledger and to the land battle or siege they support.

## 14. Leased foreign bases and deploy-to-base (owner, 2026-12-21)
Builds on the existing overseas bases (`config/overseas.ts`, `store/overseas.ts`: posts, host consent, resentment, rivals, eject) and on the zone model.
- **A lease is a zone.** We pick a zone in the host's province (a port, airfield or base site). **While leased the host loses it**: it cannot build, earn from, use or station units there; the zone's output and trade share go to rent instead. The host keeps sovereignty over the province.
- **What we can hold there depends on the base type** (army base: land units; air base: aircraft; naval base: ships; garrison and logistics hub: supply reach and reserves). Berths follow the base's level (as for home bases).
- **Terms**: setup cost, **yearly rent** (money, optionally stocks or arms), a **fixed term in turns, renewable by negotiation** (expiry returns the zone), **the host can cancel** if its regard for us falls below a floor (ignoring a removal demand is a casus belli for them), and the existing **resentment and rival-threat** rules apply, scaled by units stationed.
- **War effects**: a leased base is **in the host's territory**, so it can be struck; attacking it is an attack on the host's soil unless the host is at war with us (then the lease ends and it falls). Allies of the host see us as occupying. If the host is conquered, the lease ends unless the new owner honours it.
- **Supply and reach**: a leased base is a supply source for operational reach (S2) and an air base range origin (S5), a port for blockade and amphibious staging (S6).
- **Deploy to base** (unit click): rebase to **any own or leased base of the unit's kind** with a free berth. Aircraft and ships move by their own range (turns by distance in provinces; out of action while moving; tanker or port stops later if added); land units need transport (rail, road, sea lift). Refusals give a plain reason (no free berth, out of range, lease expired, at war).
- **Exercises** (section 1) can be held at leased bases and with host forces; they raise host regard.
- **Ledger and layers**: leases are written by diplomacy (L5, phase 1) and read by movement (L1), air (L3) and sea (L4). No circle: war results can end a lease, but only in the next turn's phase 1.
- **Slice**: S7b "bases and leases" (after S7, before S11), owned by the diplomacy session; the deploy-to-base order belongs to S2 (movement). AI nations lease, grant, cancel and refuse leases by their policy (S11).

## 15. Developments and economies (BUILT by claude-darth; pushed 2026-12-21, e88be33 / e15e2b3 / fbd6a62)
The dictionary is in: `config/developments.ts` (69 rows: 57 buildings including shield sites MIL-07 and MIL-08, 6 slots per tier, 3 military bases per level, 3 overseas posts per tier), `sim/developments.ts` (one `evaluate` read by the building store, the unrest model and the checks), `docs/DEVELOPMENT_SPECS.md` (generated by `scripts/dev-specs.mjs`), nine `developments:` checks. What the war and arms specs must now respect (full list in section 23):
- **Developments are the zone's economy.** A siege, blockade or strike cuts a zone's development output through `evaluate`: jobs, growth, unrest, output and trade share. **A bombed or closed development already turns calm into anger** (0.4–0.8 of the calm; a grievance just goes): war damage reuses that rule, it does not invent one.
- **Scale rule**: an effect lands on the people the building serves; two buildings of one kind cover the same people. A destroyed hospital hurts those it served.
- **Unrest and jobs are daily per province** (from an index of provinces that have a development, about 170 after three years): sieges, occupation and ministers drive unrest through it.
- **Stock to build** = 4 materials per $1bn of price plus the row's own; **stock to run** is burned only for what is built from now on. **The AI pays no money and no stock for what it builds** (no AI treasury is modelled; charging AI depots moved a war's opening in the checks). See section 23.
- **Repair** costs 35% and takes 40% of building new; a pillaged building gives 10% of its output; `BUILD_PACE` is 0.4 for buildings only.
- **Military bases (3 levels) and overseas posts (3 tiers) are rows**: only ones built from now on count, seeded ones are inside the nation's figures; a base is a worse neighbour for every level past the first. The lease in 14 adds the host's zone loss and reuses the post's cost, upkeep and unrest rules.
- **Views for the HUD to reuse**: `effectLines(code)`, `previewAt(code, province)`, `provinceDev(province)`, `buildingEffectsView` (pin P-076).

## 16. Unit speed, deep raids and supply (owner answers, 2026-12-21; supersedes the first draft of this section)
**Speed is in ZONES per turn** (a province holds several zones; a hop is zone to zone). Distance is still provinces for ranges; movement counts zone hops.
- **`speed` on every one of the 36 live unit rows, per model, realistic** (a wheeled carrier outruns a tracked tank, a destroyer a carrier). **Land scale (owner's pick): foot 2, mechanised 4, fast recon 6 zones a turn.** Towed guns 2, self-propelled and rocket artillery 3 (must deploy to fire), helicopters 8 in transit, aircraft rebasing by own speed and base range, ships by sea zone (surface 4–8, carriers 4–5, submarines 3–6), missiles arrive the same turn within range.
- **Hop cost by terrain**: open ground 1; hills ×1.5, forest ×1.5, desert ×1.25, snow ×1.4, mountain ×2, jungle ×2, swamp ×2; **road ×0.67, rail ×0.5** of that cost; a river needs a bridge or ford (crossing costs a hop). Weather and health scale it (below half strength or out of supply, slower). Leftover movement carries over.
- **Mixed formations**: the stack moves at its slowest unit; **one click splits** fast units to run ahead.
- **Sea and air hops**: sea zones and sea provinces (open sea 1, strait or storm more); aircraft move in zones too but are limited by base range.
- **Transit and rebasing**: use the unit's speed or its transport's (rail, sea lift, airlift); aircraft by own speed; refusals give a plain reason.

### 16.1 Contact and deep raids
- A moving unit **can slip through** a thin screen, **chance of being caught** from: the strength and recon of enemy units in the zones passed, enemy air cover, the raider's speed and stealth, terrain (forest, hills and rivers help screens; open ground and roads help the raider), fog, and seeded luck. **If caught, a battle opens** in that zone (a meeting engagement, the raider at a disadvantage); otherwise it **penetrates deep**, losing supply as it goes.
- A raider deep in enemy land can: **seize undefended zones**, **strike depots, HQs and airfields**, **link up to encircle** with another thrust, and **pillage developments**.
- **Pillage**: the raider gains loot (a little money or stock) **and supplies for that unit**; world opinion and local anger rise (legitimacy cost); the development goes out of service until repaired (existing pillage and repair rules).

### 16.2 Supply and attrition (graded)
- **Supply reach** is zones from a depot, base, port or airhead (leased bases count). Past it, each turn: fire, speed and morale fall and strength bleeds, **faster for mechanised (fuel) than foot**; **ammunition runs out first**.
- **Units carry supply by kind**: mechanised and air a few turns of fuel and ammunition, foot more days of food and less fuel, ships long. **When the carried supply is gone the unit cannot proceed further: it can turn around, losing strength and morale each turn on the way back.** A short raid is cheap; a long push collapses.
- Pillage and captured depots refill a raider's supply (16.1).
- Supply state is computed in phase 2 from last turn's zone control (section 0); no circle.

### 16.3 Dependencies and slices
Speed lives in the unit spec (L0, S1); hop costs, reach, catching and attrition live in movement (L1, S2); deep strikes on depots and HQs touch air and ground (S3, S5); legitimacy of pillage touches diplomacy (S7). Nothing above reads speed except order refusals ("arrives in 3 turns", "out of supply: cannot go further").

## 17. Battle clusters (owner, 2026-12-21)
Zones in a fight are shown and resolved as **one battle cluster**, so there are huge battles and small ones.
- **Formation**: fights in **adjacent zones merge** into one cluster. A cluster is **bounded by province borders and natural boundaries** (rivers, mountain ranges, straits, coasts): it does not cross a major barrier unless a bridge or pass is held, and has a **size cap** (a few provinces; larger caps for small nations so a small country can be a single cluster, never a whole large country). Clusters split when fights separate and merge when they touch.
- **One cluster = one battle mark on the map, one battle record, one report.** The battle UI mark shows who is winning at a glance; click it for the card (forces, odds, day-by-day story, why, and orders: reinforce, commit reserves, stance, withdraw).
- **Resolve**: a cluster ends when one side holds every contested zone in it. **The loser withdraws past the cluster** to the nearest friendly zone outside it, **losing morale and strength by the battle's outcome** (more if pursued, no road, rain, or cut off). **Cut-off units are trapped**: they may surrender or try to break out at a cost. A withdrawing unit cannot fight on that march.
- **Sieges, blockades and air raids attach to a cluster** where they support it (air support, naval bombardment) and write to the war ledger. Land is the only thing a battle decides (section 3).
- **Order of resolution** inside a turn follows section 0; clusters are formed in phase 5 from this turn's engagements, so they read zone control from the previous turn and write control for the next.
- **Bounded cost**: cluster membership and resolution run per cluster, not per province; the daily step touches only zones in a fight (performance rule).

## 18. Regions and ministers (owner, 2026-12-21)
> **Taken out on 2026-12-26 on the owner's word**: no regions, no ministers who run them. Front commanders and standing orders stay.

- **Fixed regions**: the game defines regions (clusters of provinces from geography, culture and existing admin divisions). A small nation can be one region.
- **A region can be delegated to a minister** with a **yearly budget set by the player**. The minister builds, spends, repairs and keeps order inside the region by standing policy, bringing the player only decisions. The player can take any region back to **manual** at any time.
- **Corruption**: a minister may **skim the budget** (shown only as lower results until audited), **back their own faction** (cronies, sold contracts, resisting orders, plotting if ousted), and neglect or abuse can **cause unrest** in the region (unrest events point back to the minister). **An audit** (costs money and time; intelligence helps) reveals the leak; **ousting** returns the region to manual control, with a short unrest cost and a chance of a faction backlash.
- **Dependencies**: ministers act in phase 7 (economy), reading budgets and developments (darth's table); they never act in war phases. Front commanders (below) are separate.
- **Delegation of war**: **front commanders** run reserves, reinforcement and local orders on a front by the player's stated aim; **auto-recruit and auto-build queues** (standing rules: keep 3 fighter squadrons, keep stock above X) follow rules and ask when money or stock is short. All delegation is revocable and logged in the turn account.

## 19. Goal, help, difficulty and the joins
- **Goal**: a sandbox. The game ends when **all provinces are under your control with no unrest or breakaways**; the player may also choose goals at the start (grow, conquer, lead a bloc, survive) and the HUD tracks progress. Rivals and events over time keep peace turns alive.
- **Help**: an **advisor line** ("do this next" with a reason), **why-explainers on every number**, a **safe start** (small threats, no surprise wars, fewer decisions for the first turns), and **difficulty levels** (AI aggression, luck spread, costs).
- **Fog**: the AI has the same fog as the player (section 12).

### 19.1 How the pieces plug together (puzzle map)
| Piece | Feeds | Fed by |
|---|---|---|
| Unit spec (speed, health, reach, damage, age, skills) | movement, battles, air, sea, arms | SPEC_ARMS designs, exercises |
| Supply reach | movement, attrition, sieges, raids | bases (own and leased), depots, ports, airheads |
| Zone control | supply, clusters, sieges, war score, trade | last turn's battles |
| Battle clusters | war score, losses, reports, retreat | engagements, air and sea support |
| Air (sky contest, shields) | battles, strikes, missile defence | air bases range, shield sites, competence |
| Blockade % | trade revenue, imports, relations (casus belli) | naval units on station, neutral rules |
| War score and exhaustion | peace talks, mediation | battles, sieges, blockades, strikes |
| Diplomacy (relations, treaties, leases, ultimatums) | war declaration, trade, basing | prestige, exercises, trade dependence |
| Trade (routes, tariffs, embargo, smuggling, arms market) | economy, leverage | blockades, treaties, plants |
| Developments and economy (darth) | revenue, jobs, unrest, stocks, build | war damage, regions, ministers |
| Ministers and regions | economy, unrest | budget, corruption |
| Reports and turn account | HUD | everything (read only) |
| Advisor and explainers | HUD | everything (read only) |
**No circle**: every arrow runs from a lower to a higher layer or to the next turn.

## 20. Diplomatic actions: what you can do to another country, and what it does (owner, 2026-12-21; FINAL)
Today the game has 14 actions (improve relations, envoy, trade agreement, non-aggression, alliance, denounce, sanctions, lift sanctions, embargo, lift embargo, sever ties, rebuild ties, declare war, attack without declaration: `config/diplomacy.ts`). This section is the full catalogue they grow into. It is the **verb list for the Diplomacy lens and the nation card** (SPEC_HUD section 3).

**How an action works (all of them):**
- Each shows **cost, effect and risk before you click** (SPEC_HUD principle 5) and a plain reason when unavailable.
- Each moves some of: **regard** (do they like us), **trust** (will we keep our word), **fear** (do they dread us), **prestige** (standing in the world), plus **third parties** (their friends, rivals and blocs notice), **world opinion**, and sometimes **stability** at home.
- The target answers by its **personality, interests, relations, bloc, current wars and fear of us**. Answers are accept, counter, delay, refuse or retaliate, with a plain reason ("Brazil refuses: it fears Pakistan more than it trusts us").
- **Cooldowns and fatigue**: repeating the same action soon after loses effect (a second gift in a month is worth half); big acts cannot be spammed.
- **Memory**: deeds are remembered (existing `memory`): a broken treaty lowers trust for years; a timely gift is not forgotten. Effects fade at different speeds (fear fades slowest after violence; regard fades fastest after gifts).
- **Reach**: some actions need a presence (embassy), contact (not severed), or a mediator.

### 20.1 Build the relationship (friendly)
| Action | What it is | Costs | What it does | Risk / notes |
|---|---|---|---|---|
| **Improve relations** | A visit and talks: the standing way to warm things | small money, a turn of the foreign minister | regard up (slow, capped per year), trust up a little | Wasted on a deep grudge; a rival's bloc may notice |
| **Send envoy** | Open or deepen contact; learn what they want | tiny | reveals their needs, aims, mood; unlocks other actions; a chance of intel | Needs a route; an envoy can be expelled |
| **Send a gift** | Money, food, oil, arms, or technology, no strings | the gift itself | regard up in proportion to its worth to them (a poor country prizes food more); trust up; prestige up | Worth halves if repeated; an enemy may read it as a bribe; arms gifts alarm their rivals |
| **Send aid in a crisis** | Relief after a disaster, famine or war | goods and money | large regard and prestige; their people's opinion of us (can lift a rival's population) | Only when they are in trouble |
| **Cultural and student exchange** | Slow soft power | small yearly | regard creeps up for years; reduces fear | Slow; useless in war |
| **Joint exercises** | Train together (links to exercises in section 1) | money, ammo, fuel | regard, trust, prestige for both; raises our competence; they become more likely to sell us arms | Rivals see it as a threat; needs a basing or friendly access |
| **State visit / summit** | Leader meets leader | prestige at stake, a turn of attention | big regard and trust swing; opens treaty options; may unlock deals only leaders sign | A failed summit costs prestige; only with a leader contact |
| **Share intelligence** | Give them what we know about a shared rival | intelligence risk | trust up a lot; fear of the rival up | They may leak it; reveals our sources |

### 20.2 Treaties (binding)
| Action | Obligations | Benefit | Breaking it |
|---|---|---|---|
| **Trade agreement** | cut tariffs, steady supply | revenue, supply, regard | trust and trade losses |
| **Non-aggression pact** | will not attack each other for N turns | safe border, fear down | breaking: big trust and prestige loss, casus belli for them |
| **Defence pact** | join if the other is attacked | deterrence, bloc membership | refusing to help: trust crash, may end |
| **Alliance** | defence, consult, joint planning, basing | strongest tie; shared intelligence; allies' supply and base access | betrayal is the worst stain; their enemies become ours |
| **Basing agreement / lease** | host zones for units (section 14) | forward reach, supply | host cancels if regard falls |
| **Arms and tech licence** | permission to sell or make designs (SPEC_ARMS) | arms trade, shared development | revoked by sanctions |
| **Transit and overflight rights** | cross our land, sea or air | operational range for both | wartime refusal is a hostile act |
| **Vassalage / protectorate** | they follow our foreign policy; pay tribute | control, income | resentment, revolts; only after a won war or a very large gap |

### 20.3 Pressure and punishment (hostile, short of war)
| Action | What it is | Costs | What it does | Risk / notes |
|---|---|---|---|---|
| **Denounce** | A public condemnation | prestige if unjust, nothing if justified | regard down, fear unchanged; rallies our supporters; can be a casus belli step | Weak alone; if unjustified, world opinion turns on us |
| **Demand** | Private demand (return a prisoner, stop a base, cut a deal) | little | works if they fear us more than they value refusing; else regard down | A refused demand hardens positions |
| **Ultimatum** | Demand with a deadline and a stated penalty (provinces, reparations, demilitarisation, regime change; section 6) | prestige at stake; commits us to act | accept: we gain, they lose standing; refuse: **war with limited aims** (justified, lower penalty for us) | Bluffing and failing to act costs trust and prestige |
| **Impose sanctions / lift** | Cut trade and finance in named sectors | our own trade loss, enforcement cost | cripples named sectors; regard down; blocs may join us | Sanctioner pays; evaders smuggle (trade layer) |
| **Embargo / lift** | Total trade stop | large | strongest short of blockade; fear and anger up | Can be grounds for war; hurts us too |
| **Tariffs and export controls** | Raise duties or ban arms and tech sales | small | revenue, leverage, regard down | Retaliation |
| **Expel diplomats / close embassy** | Reduce their presence | little | regard and contact down; spy cover removed | Step towards severing |
| **Sever ties / rebuild ties** | Cut off or restore all contact | prestige | no diplomacy possible; war threshold lowers | Rebuilding is slow and costs |
| **Recognise or withdraw recognition** | Recognise a breakaway region or a new government | none | legitimises or delegitimises; huge regard swing with the parent state | Can start wars; world opinion divided |
| **Support a faction** | Arm, fund or back opposition, rebels or a rival party | money, arms, risk | destabilises them; may flip the regime | Covert actions can be traced (existing covert system): backfire costs trust and prestige |
| **Close or open a border / airspace** | Restrict movement | trade loss | pressure; refugees stop | Hostile act |
| **Blockade** | Section 5 | ships | economic strangulation | Grounds for war if not at war |
| **Show of force** | Move fleet or air wing near them; large exercise on their border | fuel, wear | fear up, regard down; deters; can frighten them into talks | May trigger a crisis or mobilisation |

### 20.4 War and peace
| Action | What it does |
|---|---|
| **Declare war** | Needs a reason (casus belli). Shows stakes first: who joins, costs, what winning means (section 6). Scaled costs. |
| **Attack without declaration** | Surprise at a heavy legitimacy and trust cost; pact-breaking. |
| **Mobilise** | Raises readiness and supply draw; signals intent; neighbours react (fear up). |
| **Call allies to a war** | Asks pact partners to join; they weigh their own interest and fear. |
| **Offer ceasefire / talks** | Opens the talks table (section 6); may need a mediator. |
| **Mediate** | Offer to broker others' wars: prestige and leverage on both. |
| **Offer or demand peace terms** | Provinces, reparations, demilitarised zones, arms limits, return of prisoners. |
| **Release or demand prisoners** | Goodwill or leverage in talks. |
| **Pay reparations / receive tribute** | Standing terms after a war. |

### 20.5 World stage
| Action | What it does |
|---|---|
| **Join, leave or lead a bloc** | Bloc commitments, shared markets and defence; leaving costs trust. |
| **UN and summit motions** | Propose sanctions, mediation, condemnation; votes follow blocs and fear; a passed motion moves world opinion. |
| **Request help** | Ask for aid, loans, arms; costs favours and prestige if we ask too often. |
| **Grant or ask a loan; forgive debt** | Money for leverage; forgiveness is a big regard gift; debt is a lever. |
| **Offer asylum / extradite** | Takes in refugees or leaders; angers the home state. |

### 20.6 What the other side does to us (so it is immersive)
AI nations use the same verbs on us and on each other: they send gifts, propose treaties, denounce, demand, issue ultimatums, mediate, impose sanctions, and withdraw from treaties when their interest or fear changes. **Each of these arrives as a clubbed notification with the reason and the options** (accept, counter, refuse, with effect chips and a default). Their behaviour comes from personality, ideology, fear, trust, trade dependence, bloc and recent events, so the world feels alive between wars.

### 20.7 Dependencies and slice
Lives in S7 (diplomacy core) with S7b (leases) and S8 (trade verbs: tariffs, embargo, export controls). Reads regard, trust, fear, prestige and memory (existing); writes only through the action functions; war results reach it only as war score (section 0). AI use of these verbs is S11. The nation card shows only the verbs possible now, with price, effect and reason (SPEC_HUD).

### 20.8 Owner decisions on the catalogue (2026-12-21)
1. **All four groups are in**: build relationship, treaties, pressure, world stage (every row above).
2. **Leaders matter.** Each country's leader has a personality (the existing personalities system); summits, gifts, demands and insults land differently by leader; a new leader (election, coup, death) resets part of the relationship and can reopen or close doors.
3. **Long memory.** Broken pacts and surprise attacks keep trust low for years and the world remembers (other countries' trust in us falls too); gifts fade fast; fear fades slowest after violence.

## 21. Deals, loans, unit orders, research trade and how the AI decides (owner, 2026-12-21; FINAL)
Extends sections 6, 7 and 20 and `SPEC_ARMS` (arms market). One **deal engine** serves every verb here: loans, unit orders, research, trade, basing, gifts-for-favours.

### 21.1 Deals are packages
- A deal is a **bundle of items both ways**: money, goods and stocks, loans, unit orders, designs and research, basing or leases, treaties, votes or policy promises. One deal can mix them (a loan plus basing plus oil). The AI scores the **whole package**.
- Deals may be **one-off or standing** (recurring supply, renewing every N turns, like trade agreements); standing deals renew, lapse or are broken; the card says which, in plain words.
- Everything runs through the same screen: pick a nation, add items to *we give* and *we get*, see their answer live (accept, counter, refuse, with the reason and the gap), confirm.

### 21.2 Relations tiers gate what can be asked
Tiers come from **regard and trust together** (the weaker of the two), plus fear and bloc ties; thresholds are config rows, tuned in play.
| Tier | Relationship | What can be asked or traded |
|---|---|---|
| 0 | Hostile or severed | Nothing but a ceasefire, demands and ultimatums |
| 1 | Neutral | Food, ordinary goods, small cash, small gifts, trade agreement, non-aggression |
| 2 | Friendly | Oil, metals, materials, loans (small to mid), basing and transit rights, older-generation arms, joint exercises, tariffs cuts |
| 3 | Close | Modern arms and designs, research purchase and swaps, big loans, leases, intelligence sharing |
| 4 | Ally | Top technology, joint research programs and plants, shared basing, vassal or protectorate terms |
**Level of trade needs relations**: the size of a deal also scales with tier (a tier-1 partner will not sell a year of oil; a tier-3 one will). Exceeding the tier is **refused with the reason** ("needs Friendly: regard 30, you have 18").

### 21.3 How the AI decides (acceptance score)
A deal is accepted when its **score reaches the nation's threshold**. Score is built from four parts, each shown to the player in words after an answer:
1. **Value balance** (price in *their* terms): what they get minus what they give, each item valued by **their need** (a hungry country values food more; one at war values arms and ammunition; a rich one values cash less), **market price** (existing market), and **scarcity**. Below balance, they refuse or counter.
2. **Relations gate**: the tier required by the biggest item (21.2); if the tier is not met, refuse; if met with a thin margin, the margin lowers their generosity.
3. **Personality and ideology**: the leader's traits move the threshold and the haggling room (greedy: wants a premium; cautious: avoids long commitments and distant allies; proud: insulted by lowball offers and by demands; ideological: refuses enemies of its creed, favours kin; generous: gives discounts to friends). A new leader changes it.
4. **Strategic fit**: does the deal help a rival or an enemy of theirs; does it make us stronger against them; are they dependent on us (leverage), or we on them; do their allies or bloc object; are they in a war or crisis; sanctions and export controls.
- **Output**: *accept*, *counter* (built from the gap: "accepts if you add $200M" or "if you drop the basing"), *delay* (needs turns to consult), *refuse* (with the reason). The same engine decides what the AI **offers** us.
- **Randomness is small and seeded** (a mood swing), and the same save gives the same answer. **No hidden trap**: what the AI says in the answer is true. They may *lie in war talks only* through the covert layer, not in deals.
- **Honour**: a deal broken by either side costs trust (long memory, 20.8); the AI weighs its own reputation before breaking one.

### 21.4 Loans
- **Ask for a loan** (amount, interest, term in turns, optional collateral). Lenders price **risk** from the borrower's debt, stability, revenue, war status and relations; rates are higher for the shaky.
- **Strings attached**: a lender may demand votes, basing, trade terms or policy changes; the answer lists them; refusing later has a price (regard, trust).
- **Repayment**: a standing deal; each turn's payment appears in the ledger and the turn account. **Missing payments** costs trust and prestige; creditors may **seize assets** (shares, leased zones, trade income), impose sanctions, or demand **restructuring** (longer term, higher interest).
- **Forgiveness** is a large regard gift; **debt is leverage** in later deals.
- **You can lend**: set terms, earn interest, gain leverage; they may default (you pick: restructure, forgive, punish).
- Ties to the existing finance and debt model (`sim/finance`); only tier 2+ lend.

### 21.5 Ordering units (SPEC_ARMS arms market)
- You may **order a unit design** from a nation that **has the design researched and a plant that makes it**; delivery time comes from **their plant queue and stock**, shown before you accept.
- **Gate**: modern designs need a higher tier (older generations sell at tier 2, current at tier 3, newest at tier 4). They may demand an **end-use promise** (not against their friends; breaking it costs trust and can end supply).
- **Their needs come first**: in their own war or shortage they refuse, delay or cut deliveries (a plain reason is given). Exercises with them raise willingness (section 1).
- **Payment**: money, stocks, or goods; premium for modern designs, for wartime and for being sanctioned.
- Units arrive at a base of the right kind; the one-button "Recruit" notification applies (SPEC_ARMS).

### 21.6 Research trade
- **Buy a finished tech**: pay for a design or tech they hold; price by tier and our need; **takes turns to absorb** and needs a plant or training before fielding.
- **Swap research**: exchange one of ours for one of theirs, valued in their terms.
- **Joint programs**: allies (tier 4) pool research points on a shared design; both get it; plants can be shared.
- **Espionage instead**: steal a tech through the covert system; chance of success by intelligence and their counter-intelligence; backfire costs trust, prestige and maybe war.
- **What limits sharing**: **relations tier**, the seller's **export controls** and bloc rules (sanctions block it), **competitive fear** (they will not sell a tech that lets a rival beat them; they sell older generations), and **absorption time**.

### 21.7 The player's view (ties to SPEC_HUD)
The **nation card** lists the verbs available at the current tier, each greyed with the missing tier or reason when not; the **deal screen** shows the live AI answer with the reason and the gap and one-click counters; the **advisor** can suggest a deal ("Brazil would sell oil if you add $200M"). All text in plain words.

### 21.8 Slice and dependencies
- **S7c "Deal engine and acceptance"** (new, after S7, before S8): items, bundles, tiers, acceptance score, counters, standing deals. S8 (trade verbs), A4 (arms market), the loans model and research trade all **use** this engine and do not decide acceptance themselves.
- Reads: relations (regard, trust, fear), personalities, market prices, stocks, war and bloc state, exercises log; writes only through item handlers. **No circle**: acceptance reads last turn's state; deliveries and payments settle in phase 7.
- Check: a table of cases (hungry buyer pays more for food; tier gap refuses with reason; greedy leader wants a premium; counter is accepted when applied; deterministic on reload).

## 22. War rules clarified (owner answers, 2026-12-21; FINAL)
### 22.1 Occupation
- Land you take is **occupied, not yours**: it yields little, with unrest and partisans, until a **peace treaty cedes it** or you **annex** it at a cost (long successful occupation also works). Culture and loyalty set how fast it settles.
- **Holding it**: you do **not** have to keep a unit there. **Spend money on police or militia** (a standing cost per zone) to hold order. **A unit present causes little to no resistance stir-ups**; police and militia hold the rest. Too little of either and resistance grows and rebels retake it.
- **Loot and requisition**: take food, money and stock from occupied zones at a legitimacy and unrest cost.
- Reads and writes zone control in phase 5; unrest from occupation feeds the economy in phase 7 (section 0).

### 22.2 Manpower, mobilisation, conscription
- A **manpower pool** (people of service age, by population and policy): raising units draws it, losses refill it slowly, a big war can empty it. Money and stocks still price units (unit spec).
- **Mobilisation levels**: peacetime, partial, full: a bigger pool and faster raising, at an economic and unrest cost; neighbours see it (fear up).
- **Conscription policy** (volunteer, draft): trades size, quality and unrest.
- **War economy switch**: move factories to war production (more units and ammunition, less civilian output, rising unrest).

### 22.3 Morale and national will
- **Per-unit morale** drives breaks: heavy losses, encirclement, no supply, defeats and bad news lower it; a low-morale unit **routs or surrenders**. **Veterans and elite units hold longer; green ones break first.**
- **National will** (war support): falls with casualties, losing, hardship and rationing, rises when attacked or winning; at the bottom it **forces talks** (feeds exhaustion, section 6).
- **Commanders and propaganda prop morale up** (policies cost money and trust; lies discovered cost prestige).

### 22.4 Command
- **Commander skill only** (existing commanders): named commanders add skill bonuses to the units under them; losing one hurts. **There is no HQ system** and no command range: keep it simple.

### 22.5 Weather and seasons
- **Seasons by latitude** (winter cold and snow slow and bleed units, mud seasons stall armour, monsoon floods, heat strains desert fighting) and **daily weather** (storms, fog, rain affect air sorties, ships and recon). Both feed movement hop cost and fire multipliers (section 16, `FIGHT_ON`), and the report names weather as a cause.

### 22.6 Allies join by interest
- When a war starts, allies and pact partners are **asked**: each weighs honour, fear, interest and the odds and **joins, helps with supplies, or stays out**; **refusing costs trust** (long memory, 20.8). They answer through the deal engine's reasoning (21.3).

### 22.7 War length, score and spoils
- **Wars are open-ended**: they run as long as both sides can or will fight; exhaustion, national will and supply end the long ones (section 6, 3.1). No fixed timer.
- **War score from aims**: aims stated at declaration or ultimatum count extra when taken.
- **Spoils and reparations**: peace terms can take money, land, arms, prisoners.
- **Postwar cost**: rebuilding, veterans and debt hit the winner too.

### 22.8 Losses, prisoners, capture, wear
- **Strength is health.** Units heal idle in friendly land and fast at a base of their own kind (built); **destroyed units are gone**. There is **no automatic replacement stock**: replacing a loss means raising, making or buying a new unit (SPEC_ARMS), so a long war needs production.
- **Prisoners and captured equipment**: the winner takes prisoners and a share of captured equipment (fielded, or sold through the arms market); prisoners are traded in talks.
- **Wear on survivors**: heavy fighting ages units faster (SPEC_ARMS wear).

### 22.9 Civilians and nuclear
- **Casualties and refugees**: fighting and bombardment of populated zones kill civilians and create refugees (existing refugees), driving unrest, growth and neighbours' reactions. **Reconstruction** costs money and time (existing repair).
- **Atrocity and war crimes**: deliberate attacks on civilians, mass reprisals and chemical use cost world opinion and prestige and trigger sanctions; the report names it.
- **Nuclear weapons are strategic, rare, catastrophic and separate** (named plainly, own card, never a casual button): huge fallout on world opinion, retaliation chains, alliance collapse; **deterrence** shapes diplomacy (fear). Not used on a battle cluster.

### 22.10 AI temperament
- **Varied by personality, bounded**: some nations are warlike, some peaceful; wars are rarer in the safe-start years and rise with tension, rivalry and opportunity; great powers avoid direct wars with each other unless provoked. Same fog as the player (section 12).

### 22.11 Slices touched
Occupation, manpower, morale, weather: **S2** (control, weather in hop cost), **S3** (morale, breaks, weather in fire), **S12** (mobilisation, conscription, war economy, postwar cost, occupation policing and requisition); prisoners and capture: **S3/S10**; war score, spoils and aims: **S7**; atrocity and civilians: **S7/S10**; nuclear: separate card in **S13**, escalation in **S7**.

## 23. What the built economy changes in these specs (after darth's push, 2026-12-21)
1. **AI nations have no treasury.** The AI pays no money or stock for what it builds, so the deal engine, loans, arms purchases, plants and trade as written (sections 21, SPEC_ARMS 6) cannot let an AI *pay* or *lend* without one. **Owner decided (2026-12-21): a FULL AI economy** (AI pays for everything it builds, from the same books as the player). It lands as its own slice **E1, before S7c, A4 and S12**.
2. **New arms plants and the four industry buildings are rows in `config/developments.ts`** with the same fields (jobs, growth, unrest, stock to build and run, payback class). A plant earns through orders and sales, so its class is "years" or "decades", never "never"; checks must hold it to that. A1 adds the rows and extends the document generator and the `developments:` checks.
3. **Save migration**: slot tiers carry `builtAt` (economy save v5), installations carry `added`, `since`, `paid`. A1's stock arrays (7 to 11) migrate on top of that.
4. **Performance budget**: the game-day p95 check already fails (about 230 ms against a 19–24 ms limit, loaded machine) and an 8-year India campaign takes about 260 s. **Every slice has a performance budget and measures before/after like the development dictionary did** (index of active provinces, no per-province daily scans). A performance slice **S0** goes first (see BUILD_PLAN).
5. **Growth numbers are small** (university 0.03, hospital 0.08, rail 0.25 a tier, per year): war damage and siege effects on growth are small too; unrest, jobs and money are what the player will feel. HUD must say so plainly.
6. **Owner rulings on darth's report (2026-12-21):** (a) **one build pace for all**: apply `BUILD_PACE` 0.4 to slots, bases and overseas posts too; (b) **slots on the same footing as buildings**: slots return money by what they cost, so poor nations are not punished for infrastructure; (c) **materials to build stay**: small nations must buy for a reactor or top-tier slot, and the refusal says so; (d) **growth stays small** and the HUD says so plainly; (e) **special economic zone `taxPerTier` is wired** as treasury tax per tier, held to its payback class (about 4.7 years).
7. **Failing checks to clear before the war build starts** (not caused by the dictionary): game-day speed and "strikes by click" (0 developments damaged) fail on clean main.

### 23.1 Slice E1: the full AI economy (owner, 2026-12-21)
- AI nations get **real treasuries and stocks** moving with income and spending, and **pay money and stock for what they build, raise, buy and burn**, from the same books as the player (`nationLedger`, stockpiles). No special case left for AI.
- **Lands first**, before S7c, A4 and S12, as its own slice with: world totals before and after at year 0 and year 3 (as the dictionary did), **re-pinned war-opening checks** (the IRN–IRQ opening shifted when AI depots were charged), the AI scheduler for spending, and a **performance budget** with a before/after measure. A balanced AI that goes broke or hoards is a defect; the "no runaway" and "military spam starves" style checks extend to AI.
- Needs: S0 (performance), the developments rules (done). Feeds: S7c (AI can pay and lend), A4 (AI buys and orders arms), A1/A6 (AI plants), S11.
- Risk to watch: bots that starve or hoard; wars that open differently; frame cost (index of active provinces, no daily full scans).

## 24. Closing decisions and the rules for coders (owner, 2026-12-21; FINAL)
**Goal of this section: a coding session reads a slice, writes it and verifies it, and decides nothing.** Anything still numeric is set by a **dictionary session** (24.1) under calibration rules, never by the slice coder. If a coder meets a fork the specs do not settle, it stops and asks.

### 24.1 Numbers: dictionary sessions with calibration rules
Exact numbers (damage, costs, thresholds, effect sizes) are set by **dictionary sessions**, like claude-darth's development dictionary: one table per area, joined to the code by id, a generated document, and **checks that hold the table to calibration rules**. The slice coder reads the table; the table's session owns the numbers. Sessions and their rules:
| Dict | Area | Calibration rules the checks enforce |
|---|---|---|
| D1 | Combat (damage, morale, entrenchment, weather, zone caps, speed, hop costs, supply, attrition, luck, competence gains) | **Lethality: a fair fight costs each side about 2–6% of strength a day; decisive breakthrough 10%+; most units survive a battle** (owner: realistic grind); a 2-gen gap wins 99 of 100 engagements; no unit type dominates all others (rock-paper-scissors holds); a siege of a typical city lasts weeks, not days; supply attrition collapses a deep push in a few turns, not one |
| D2 | Diplomacy (action effects on regard, trust, fear, prestige; cooldowns; decay; casus belli costs; bloc and UN rules; coalition triggers) | Effects stay in scale (regard −100..+100, trust and fear 0..100, prestige 0..100); a gift is worth half if repeated; no single action moves regard more than 25; trust after a betrayal stays low for years; fear fades slowest; no infinite-gift exploit; the AI cannot be bought into alliance by spam |
| D3 | Arms (production rate, cost, materials per design, plant rows, research cost, wear lifetimes, upgrade prices) | The starting world's materials balance (in equals out within 3%); no free units; plant payback within its class (years/decades); AI plants do not run away; wear lifetimes as 24.3; fielding a new generation takes realistic years |
| D4 | Deals (tier thresholds, value weights, haggling room, loan interest by risk, default penalties) | An accepted deal is never worth less than the AI's floor; counters converge in at most 3 rounds; a loan cannot be farmed for profit; tier gates hold; deterministic answers on reload |
| D5 | Naval and air (detection, sonar, convoys, carrier decks, sorties, interception chances, base ranges) | Carriers need escorts to survive; submarines beat undefended surface ships; a saturated shield leaks; blockade percent reaches 100 only with enough ships (see 24.5) |
| D6 | Difficulty (Easy, Normal, Hard multipliers) | Normal is the calibrated baseline; Easy and Hard only scale the four allowed knobs (24.8) |
Each dictionary ships: config table, generated doc, nine-style checks, a world-totals before and after measure, and a report listing items needing an owner ruling.

### 24.2 Combat rules settled
- **Lethality**: realistic grind (D1 rules above).
- **Zone cap** (**changed by the owner on 2026-12-24: 3 units on a zone always, in a battle too**; what follows is the older rule): **a zone holds at most 3 units when no battle is going (peacetime and quiet)**. **During a battle it holds up to the terrain limit** (flat count per zone by terrain, same for both sides: for example open ground 6, hills 4, mountains 3, urban 8; exact values in D1): units beyond the cap wait in an adjacent zone. **Funnelling**: while a battle is on, the player may **move more units in up to the terrain limit** (they enter over turns; speed and supply apply). Extra units stack in neighbouring zones as reserves.
- **Fog**: **units see their neighbours** (a few zones around them, by type), and **recon assets** (aircraft, drones, satellites, spies, allied intelligence) extend sight; beyond that, last-known info goes stale. Uncertain numbers are **not** used: forces seen are shown as exact once seen and fade to "last seen" markers when out of sight. The AI uses the same fog.
- **Fortifications**: **entrenchment over time** (dig-in grows each turn a unit holds, up to a cap by terrain, lost on moving) and **built fortifications** (forts, minefields, obstacles as developments/slots in a zone adding defence and cost to attack). **No separate engineer unit type** beyond existing units.
- **Landings**: **amphibious landings** (embark on transports, escorted, land at a coastal zone with an assault penalty; shore defence and air matter; supplied by sea until a port is taken), **airborne drops** (paratroops and airlift reach zones within air base range; light, lightly supplied, vulnerable until relieved), and **naval transport capacity** (transports carry a number of units; sinking one loses what it carries).
- **Air defence per salvo with saturation**: a salvo faces shield sites in range; the chance of interception per missile follows each site's effectiveness and health; each interception uses up the site's capacity for the turn; salvos larger than capacity leak; stealth and hypersonic cut the chance; chances are seeded.

### 24.3 Naval, espionage, score
- **Naval**: **detection and stealth** (sonar, radar and air patrol decide who sees whom; a stealthy submarine hits first), **convoys and shipping raids** (merchant convoys carry trade and supply; raiding and escorting matter and tie to trade and blockade), **carriers and air groups** (a carrier carries an air group that flies sorties by deck capacity, supply and damage; sinking the carrier loses the group). **No mines and coastal-defence system** beyond ordinary shore defence.
- **Espionage**: **reuse the existing covert system and wire results in** (recon, tech theft, fog, diplomacy backfire), add **counter-intelligence per nation** (a defensive score that catches spies and hides forces), and let spies **sabotage war assets** (depots, plants, shield sites, bridges).
- **War score** counts: **zones held and taken** (weighted by value: cities, ports, capitals, production), **battles won and losses inflicted**, **sieges, blockades and strikes**, and **aims achieved** (stated aims held at the end count extra). Weights in D1/D2.

### 24.4 Diplomacy rules settled
- **Scales**: **regard −100..+100; trust and fear 0..100; prestige 0..100**. Stances read from regard (Allied, Friendly, Cordial, Neutral, Cool, Tense, Hostile).
- **Casus belli (all four families)**: **border and sovereignty** (their forces or bases in our zones, unrecognised claims, violation of airspace or waters); **hostile acts** (blockade, sanctions beyond a threshold, covert attack traced to them, attack on our ships); **treaty and ultimatum** (broken treaty, refused ultimatum, unpaid debt, harbouring our enemies); **protection** (defending an ally or a persecuted population).
- **Blocs and UN**: **blocs with shared rules** (shared trade terms, defence pledges and votes; leaving or betraying costs trust), **UN votes and sanctions** (motions pass by bloc votes and fear; passed sanctions bind members; great-power vetoes), a **world opinion meter** per nation (moves with acts; low opinion invites sanctions and coalitions), and **coalitions against aggressors** (nations may form them against a runaway power).
- **Treaty terms**: **fixed term in turns, renewable** (default non-aggression 100, trade 200, alliance open-ended until cancelled), with a **notice period** to withdraw; early breach costs trust.

### 24.5 Arms, age and upgrade settled
- **Tech tree**: a **branch per domain with generations** (five tracks: missiles, aircraft, ships, land, small arms); each design needs the previous generation; research points from labs; years gate the earliest start.
- **Production rows**: D3 dictionary (above).
- **Unit lifetimes (realistic)**: rifles and small arms 30+ years, tanks 30–40, ships 30–40, aircraft airframes 25–35, missiles 15–20 (shelf life), drones about 10; wear speeds up with combat and damage and slows with upkeep; effectiveness falls gently then steeply near end of life.
- **Retire or upgrade is a decision with a price**: at wear thresholds a decision card appears: **retire** (sell or scrap), **refurbish** (partial reset, cheaper), or **upgrade to the latest generation** (needs the design and a plant or a purchase); the unit is out of action for turns.

### 24.6 Regions and ministers (updates 18)
> **Taken out on 2026-12-26** (see 18).

- **The player draws regions** (owner's latest answer; replaces "fixed regions"): the game offers **sensible defaults** from existing admin divisions and geography so nothing starts empty; the player may **merge, split and rename** them. A region has a size cap (no one region larger than a set share of a big nation). Ministers come from the nation's people with skill and loyalty traits; the player appoints and dismisses. All other rules in section 18 stand.

### 24.7 Saves
**No old saves** are carried across the rebuild (owner). Each slice still bumps the save version; loading an older save says plainly "this save is from before the new war rules" and offers a new campaign.

### 24.8 Difficulty
Easy, Normal and Hard change only four knobs: **AI aggression and skill**, **costs and prices** (build, raise, upkeep, loan interest), **luck spread**, and **warnings and help** (Easy shows odds and previews; Hard hides some). Normal is the calibrated baseline (D6).

### 24.9 Platform and verification
- **Desktop only** (Tauri), mouse and keyboard; minimum window 1024×768; **no touch and no phone layout** (this removes the touch-friendly line in SPEC_HUD).
- **Verification**: every rule has a **numbered check** in `scripts/check` with fixed seeds and deterministic reruns. The project rules in HANDOVER still apply on top: real screenshots from the running game for visual slices, and a before/after performance measure in each slice.
- **Definition of done for a slice**: (1) the rules of its spec sections implemented, no invented numbers (read the dictionary table); (2) its numbered checks pass and the full suite shows no new failure; (3) save version bumped and load message correct; (4) plain-words scan passes on every new string; (5) performance measured before and after, no frame over 500 ms; (6) BUILD_PLAN status updated and decisions logged; (7) pushed.
