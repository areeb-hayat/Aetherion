# Graph Report - codebase  (2026-12-15)

## Corpus Check
- 225 files · ~602,470 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2445 nodes · 8201 edges · 135 communities (127 shown, 3 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 31 edges (avg confidence: 0.84)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `10eec996`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- nuclearStore.ts
- marketWatch.ts
- Aetherion — Phase 1 Status & Handoff
- run.ts
- diplomacyStore.ts
- landWar.ts
- App.tsx
- airWar.ts
- sim/terrain.ts
- StatecraftPanel.tsx
- orgStore.ts
- covertStore.ts
- config/units.ts
- regimeStore.ts
- economyStore.ts
- GlobeScene.ts
- build-map.mjs
- NewGameSetup.tsx
- politicsStore.ts
- unitStore.ts
- movement.ts
- navalWar.ts
- sim/diplomacy.ts
- overlays.ts
- sim/dialogue.ts
- simStore.ts
- aiScheduler.ts
- sim/economy.ts
- wwpiStore.ts
- GlobeScene
- package.json
- build-sea.mjs
- aiForeignPolicy.ts
- index.ts
- main.tsx
- armsStore.ts
- sim/pops.ts
- isSovereign
- tauri.conf.json
- util.mjs
- sim/infrastructure.ts
- compilerOptions
- useWorldStore
- flags.mjs
- tradeView.ts
- scripts
- sim/military.ts
- DistrictDetailPanel.tsx
- sim/war.ts
- popsView.ts
- devDependencies
- mapLoader.ts
- OverlayController.ts
- sim/reverse.ts
- sim/arms.ts
- dialogueEngine.ts
- build-resources.mjs
- sim/naval.ts
- batchLane.ts
- engineClient.ts
- OrbitCamera
- growth.ts
- The war model — units on the map (GDD Ch.16, Ch.18, Ch.19, Ch.20)
- Architecture Decision Log
- dependencies
- config/memory.ts
- Aetherion — Phase 1: The World Graph
- devIndex
- MapControls.tsx
- compilerOptions
- smooth.mjs
- CityLabels.tsx
- release.mjs
- memoryChannel.ts
- env.ts
- geography.ts
- check.mjs
- District-level data (geoBoundaries ADM2)
- dependencies
- FLK
- GIB
- IOT
- default.json
- shortcut.mjs
- sovereignty.json
- ABW
- ALD
- ASM
- ATC
- ATF
- BLM
- BMU
- CLP
- COK
- CSI
- CUW
- CYM
- ESB
- FRO
- GGY
- GRL
- GUM
- HKG
- HMD
- IMN
- IOA
- JEY
- KAB
- MAC
- MAF
- MNP
- MSR
- NCL
- NFK
- NIU
- PCN
- PRI
- PYF
- SGS
- SHN
- SPM
- SXM
- TCA
- UMI
- USG
- VGB
- VIR
- WLF
- WSB
- aetherion

## God Nodes (most connected - your core abstractions)
1. `runChecks()` - 159 edges
2. `useDiplomacyStore` - 97 edges
3. `useEconomyStore` - 75 edges
4. `Aetherion — Phase 1 Status & Handoff` - 71 edges
5. `playerActor()` - 69 edges
6. `useWorldStore` - 67 edges
7. `forcesOf()` - 59 edges
8. `useSimStore` - 59 edges
9. `useUnitStore` - 58 edges
10. `getNationStat()` - 52 edges

## Surprising Connections (you probably didn't know these)
- `runChecks()` --calls--> `link()`  [EXTRACTED]
  scripts/check/run.ts → src/sim/aiForeignPolicy.ts
- `runChecks()` --indirect_call--> `legitimacyOf()`  [INFERRED]
  scripts/check/run.ts → src/sim/regime.ts
- `freshCampaign()` --calls--> `resetAirWar()`  [EXTRACTED]
  scripts/check/run.ts → src/store/airWar.ts
- `freshCampaign()` --calls--> `resetLandWar()`  [EXTRACTED]
  scripts/check/run.ts → src/store/landWar.ts
- `freshCampaign()` --calls--> `resetMarketWatch()`  [EXTRACTED]
  scripts/check/run.ts → src/store/marketWatch.ts

## Import Cycles
- 3-file cycle: `src/sim/aiForeignPolicy.ts -> src/sim/dialogueEngine.ts -> src/sim/tradeView.ts -> src/sim/aiForeignPolicy.ts`
- 3-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/store/regimeStore.ts -> src/engine/engineSingleton.ts`
- 3-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/store/covertStore.ts -> src/engine/engineSingleton.ts`
- 3-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/store/armsStore.ts -> src/engine/engineSingleton.ts`
- 3-file cycle: `src/sim/aiForeignPolicy.ts -> src/sim/dialogueEngine.ts -> src/store/nuclearStore.ts -> src/sim/aiForeignPolicy.ts`
- 3-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/store/nuclearStore.ts -> src/engine/engineSingleton.ts`
- 3-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/store/diplomacyStore.ts -> src/engine/engineSingleton.ts`
- 3-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/sim/dialogueEngine.ts -> src/engine/engineSingleton.ts`
- 3-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/store/economyStore.ts -> src/engine/engineSingleton.ts`
- 3-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/store/orgStore.ts -> src/engine/engineSingleton.ts`
- 3-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/store/politicsStore.ts -> src/engine/engineSingleton.ts`
- 3-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/store/unitStore.ts -> src/engine/engineSingleton.ts`
- 4-file cycle: `src/sim/aiForeignPolicy.ts -> src/sim/dialogueEngine.ts -> src/store/armsStore.ts -> src/sim/tradeView.ts -> src/sim/aiForeignPolicy.ts`
- 4-file cycle: `src/sim/aiForeignPolicy.ts -> src/sim/dialogueEngine.ts -> src/store/nuclearStore.ts -> src/sim/tradeView.ts -> src/sim/aiForeignPolicy.ts`
- 4-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/sim/tradeView.ts -> src/store/diplomacyStore.ts -> src/engine/engineSingleton.ts`
- 4-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/sim/aiCovert.ts -> src/store/regimeStore.ts -> src/engine/engineSingleton.ts`
- 4-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/sim/briefing.ts -> src/store/regimeStore.ts -> src/engine/engineSingleton.ts`
- 4-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/store/regimeStore.ts -> src/store/covertStore.ts -> src/engine/engineSingleton.ts`
- 4-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/store/regimeStore.ts -> src/store/diplomacyStore.ts -> src/engine/engineSingleton.ts`
- 4-file cycle: `src/engine/engineSingleton.ts -> src/sim/aiScheduler.ts -> src/store/regimeStore.ts -> src/store/economyStore.ts -> src/engine/engineSingleton.ts`

## Communities (135 total, 3 thin omitted)

### Community 0 - "nuclearStore.ts"
Cohesion: 0.06
Nodes (98): CovertDef, Discipline, DISCIPLINE_ABOUT, DISCIPLINE_LABEL, DISCIPLINES, INTEL, RECON_SATELLITES, DOCTRINE (+90 more)

### Community 1 - "marketWatch.ts"
Cohesion: 0.06
Nodes (73): Good, GOOD_ORDER, GoodDef, GOODS, INDUSTRY, MAKERS, MANUFACTURING_FALLBACK, MANUFACTURING_SHARE (+65 more)

### Community 2 - "Aetherion — Phase 1 Status & Handoff"
Cohesion: 0.03
Nodes (71): Aetherion — Phase 1 Status & Handoff, DONE (2026-06-27) — hard-coded country colours, DONE (2026-06-27) — the GLOBE (the big architectural pivot), DONE (2026-06-27) — the three deferred finishers + a graphics overhaul, DONE (2026-08-27) — desktop app, DONE (2026-08-27) — Italy could not build a port, DONE (2026-08-27) — `pnpm check`: the whole simulation, headless, DONE (2026-08-27) — the commodity market (+63 more)

### Community 3 - "run.ts"
Cohesion: 0.07
Nodes (59): DEEP, digest(), every(), finite(), frame(), freshCampaign(), money(), ok() (+51 more)

### Community 4 - "diplomacyStore.ts"
Cohesion: 0.08
Nodes (60): ACTION_BY_ID, SANCTION_LABEL, TREATY_LABEL, MEDIATION, NEUTRALS, NeutralStance, Channel, PEACE (+52 more)

### Community 5 - "landWar.ts"
Cohesion: 0.06
Nodes (54): RAIL_SEVERED_SUPPLY, CLOSE_ANTI_ARMOUR, COMBAT, COVER, OFFENSIVE, Role, ROLES, SUPPLY (+46 more)

### Community 6 - "App.tsx"
Cohesion: 0.08
Nodes (39): framer-motion, react, SystemButtons(), KEYS, color, CustomCursor(), MapFrame(), BriefingPanel() (+31 more)

### Community 7 - "airWar.ts"
Cohesion: 0.09
Nodes (50): AIR, AIR_ROLE, INFRA_FAILS_AT, INFRA_TARGETS, InfraDef, InfraTarget, MISSILE, MISSILE_RANGE_KM (+42 more)

### Community 8 - "sim/terrain.ts"
Cohesion: 0.08
Nodes (52): AXES, AXIS_ORDER, AxisDef, AxisId, CHOKE, COLS, CREST, NEUTRAL_BAND (+44 more)

### Community 9 - "StatecraftPanel.tsx"
Cohesion: 0.09
Nodes (40): STRIKE_ABOUT, STRIKE_LABEL, ActionRow(), ActiveWars(), balanceColor(), Budget(), CATEGORY_LABEL, CommodityMarket() (+32 more)

### Community 10 - "orgStore.ts"
Cohesion: 0.12
Nodes (43): BODY_RULES, EFFECTS, KIND_LABEL, OrgKind, Programme, PROGRAMME_LABEL, ResolutionKind, Rule (+35 more)

### Community 11 - "covertStore.ts"
Cohesion: 0.11
Nodes (40): COVERT, COVERT_OPS, COVERT_RULES, CovertOp, RiskTier, Answer, answerTo(), COVERT_RUNG (+32 more)

### Community 12 - "config/units.ts"
Cohesion: 0.08
Nodes (40): MissionKind, AWARD_MORALE, AWARD_ORDER, AwardDef, AwardId, AWARDS, BOMBERS, Domain (+32 more)

### Community 13 - "regimeStore.ts"
Cohesion: 0.12
Nodes (39): FAMILY, REGIME, RegimeSection(), BriefingLine, RANK, setGovernmentOverride(), growthRate(), austere (+31 more)

### Community 14 - "economyStore.ts"
Cohesion: 0.11
Nodes (38): CreditRating, YEAR_HOURS, BILATERAL, BOND, IMF, ratingAtOrBelow(), setNetPerHour(), gameYear() (+30 more)

### Community 15 - "GlobeScene.ts"
Cohesion: 0.09
Nodes (33): three, GLOBE, PICK, buildRiverRibbons(), R, supplyTag(), theatrePoint(), theatreScratch (+25 more)

### Community 16 - "build-map.mjs"
Cohesion: 0.13
Nodes (35): addBorderEdges(), addFill(), assignCities(), bboxOf(), buildAdjacency(), buildLakes(), buildMap(), buildRivers() (+27 more)

### Community 17 - "NewGameSetup.tsx"
Cohesion: 0.12
Nodes (28): AUTONOMY, AutonomyTier, CONTESTED, Controls, DEPENDENCIES, DependencyRec, POLITICS, TierDef (+20 more)

### Community 18 - "politicsStore.ts"
Cohesion: 0.09
Nodes (35): DEV_SLOTS, StabilitySection(), OP_TINT, OperationsTray(), Row, gameDate(), nationalPower(), canCallReferendum() (+27 more)

### Community 19 - "unitStore.ts"
Cohesion: 0.09
Nodes (33): INSTALLATION_LABEL, InstallationKind, INSTALLATIONS, RAISE_MONTHS, RAISED_AT, SeaOrders(), anyKnockedOut(), blockade (+25 more)

### Community 20 - "movement.ts"
Cohesion: 0.11
Nodes (29): DETECTION, isKnockedOut(), idFraction(), seenSet(), Spotter, adjacent(), EMPTY, list (+21 more)

### Community 21 - "navalWar.ts"
Cohesion: 0.15
Nodes (35): publishBlockade(), landmass(), isSea(), legHoursAtSea(), plotCourse(), portCell(), capitalProvinceOf(), coverFrontier() (+27 more)

### Community 22 - "sim/diplomacy.ts"
Cohesion: 0.09
Nodes (33): ActionEffect, ActionKind, ActionRequire, BlocDef, BLOCS, DEFENCE_PACTS, OPINION_MAX, OPINION_MIN (+25 more)

### Community 23 - "overlays.ts"
Cohesion: 0.09
Nodes (29): ally, ash, blocCache, burn, coalitionColor(), cold, defs, dipCache (+21 more)

### Community 24 - "sim/dialogue.ts"
Cohesion: 0.13
Nodes (28): COALITION, DIALOGUE, isDeclaredNeutral(), boundToDefend(), coalitionSelfCheck(), coalitionTick(), evaluate(), globalSupport() (+20 more)

### Community 25 - "simStore.ts"
Cohesion: 0.13
Nodes (23): App(), DATA, MAP, PLAYER_NATION, SIM, Engine, EngineOptions, flushSave() (+15 more)

### Community 26 - "aiScheduler.ts"
Cohesion: 0.11
Nodes (27): playCampaign(), BRIEFING, ACTING_POWERS, aiTick(), BUDGET, dailyPass(), fileBriefing(), Job (+19 more)

### Community 27 - "sim/economy.ts"
Cohesion: 0.12
Nodes (27): DEBT, DEV, FALLBACK, GOV_TAX_CAPACITY, govCapacity(), GROWTH, INCOME_LABEL, INCOME_THRESHOLDS (+19 more)

### Community 28 - "wwpiStore.ts"
Cohesion: 0.14
Nodes (24): Band, BAND_ORDER, BANDS, BRAKES, LEVELS, MULTIPLIERS, SUPERPOWERS, fronts (+16 more)

### Community 29 - "GlobeScene"
Cohesion: 0.15
Nodes (8): GlobeScene, internalBorderLayer(), lineLayer(), sphereGeo(), v3(), FlatMapData, Screen, getProvince()

### Community 30 - "package.json"
Cohesion: 0.07
Nodes (26): description, name, private, type, version, autoprefixer, d3-delaunay, earcut (+18 more)

### Community 31 - "build-sea.mjs"
Cohesion: 0.13
Nodes (14): buildSea(), buildShoreField(), classifyTerrain(), decimateRing(), eachPolygon(), loadElevation(), loadVegetation(), pointInRing() (+6 more)

### Community 32 - "aiForeignPolicy.ts"
Cohesion: 0.13
Nodes (24): ActionDef, ACTIONS, aggressionBy(), AiMove, appetite(), blocMates, blocs, chooseMove() (+16 more)

### Community 33 - "index.ts"
Cohesion: 0.10
Nodes (22): DevSlotId, BilateralOffer, mergeLevels(), hotspot(), provinceUnrest(), seasonalDrift(), UnrestContext, ConstructionProject (+14 more)

### Community 34 - "main.tsx"
Cohesion: 0.13
Nodes (18): zustand, injectCssVariables(), kebab(), border, font, fontWeight, mapViz, motion (+10 more)

### Community 35 - "armsStore.ts"
Cohesion: 0.14
Nodes (22): ArmsCategory, CATEGORIES, CATEGORY_ORDER, CategoryDef, Domain, EULA, EXPORTERS, ImporterSeed (+14 more)

### Community 36 - "sim/pops.ts"
Cohesion: 0.21
Nodes (22): POP_ABOUT, POP_CLASSES, POP_LABEL, PopClass, POPS, angriest(), asolOf(), clamp() (+14 more)

### Community 37 - "isSovereign"
Cohesion: 0.14
Nodes (24): OpinionGauge(), Procurement(), RelationRow(), publishArms(), publishSupply(), dirKey(), isRival(), stance() (+16 more)

### Community 38 - "tauri.conf.json"
Cohesion: 0.08
Nodes (23): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+15 more)

### Community 39 - "util.mjs"
Cohesion: 0.17
Nodes (15): download(), buildAdjacency(), buildCsr(), edgeX(), linkAntimeridian(), buildElevation(), PATHS, centroidOf() (+7 more)

### Community 40 - "sim/infrastructure.ts"
Cohesion: 0.15
Nodes (21): DEV_BASE, DEV_SLOT_ORDER, DEV_TIME, DevCategory, DevEffect, DevSlotDef, devSlotList, DevRow() (+13 more)

### Community 41 - "compilerOptions"
Cohesion: 0.09
Nodes (21): compilerOptions, allowImportingTsExtensions, baseUrl, isolatedModules, jsx, lib, module, moduleDetection (+13 more)

### Community 42 - "useWorldStore"
Cohesion: 0.19
Nodes (15): Relations(), StatecraftPanel(), LoadGameModal(), MainMenu(), openingLedger(), startingTreasuryFor(), consumeUserInitiatedPlay(), DEFAULT_OPTIONS (+7 more)

### Community 43 - "flags.mjs"
Cohesion: 0.17
Nodes (17): __dirname, main(), OUT, OVERRIDES, tierFor(), CITY_MIN_POP, __dirname, PROVINCE_SOURCE (+9 more)

### Community 44 - "tradeView.ts"
Cohesion: 0.21
Nodes (17): MANUFACTURES, TRADE_MODEL, sharesAnyBloc(), yearsElapsed(), industryGdpMult(), growthMultiplier(), marketPosition(), nationLedger() (+9 more)

### Community 45 - "scripts"
Cohesion: 0.11
Nodes (19): scripts, build, check, desktop, dev, etl, etl:adj, etl:build (+11 more)

### Community 46 - "sim/military.ts"
Cohesion: 0.15
Nodes (16): IMPORTERS, WORLD_ARMS_TRADE, MacroSeed, fallbackShare(), FORCES, genQuality(), MILITARY, MilitarySeed (+8 more)

### Community 47 - "DistrictDetailPanel.tsx"
Cohesion: 0.22
Nodes (13): resourceColor(), sortedDeposits(), DistrictDetailPanel(), FalloutLine(), OpProgressCard(), ResourceList(), MapTooltip(), pretty() (+5 more)

### Community 48 - "sim/war.ts"
Cohesion: 0.23
Nodes (16): WAR_RULES, projectedLoser(), advanceWar(), belligerents(), burden(), clamp(), coalitionStrength(), effectiveStrength() (+8 more)

### Community 49 - "popsView.ts"
Cohesion: 0.21
Nodes (17): fit(), covertEffectsOf(), governmentFor(), PopFacts, cache, popFactsFor(), popsFor(), familyOf() (+9 more)

### Community 50 - "devDependencies"
Cohesion: 0.12
Nodes (17): devDependencies, autoprefixer, d3-delaunay, esbuild, jpeg-js, mapshaper, pngjs, polygon-clipping (+9 more)

### Community 51 - "mapLoader.ts"
Cohesion: 0.24
Nodes (14): loadWorld(), bin(), binOpt(), binU32(), binU32Opt(), bufOpt(), json(), loadFlatMap() (+6 more)

### Community 52 - "OverlayController.ts"
Cohesion: 0.23
Nodes (10): getOverlay(), hexToRgb(), easeOut(), OverlayController, City, UIState, WorldState, Nation (+2 more)

### Community 53 - "sim/reverse.ts"
Cohesion: 0.27
Nodes (14): DEFENCE_INDUSTRY, RE_MIN_TIER, RE_PHASE_ORDER, RE_PHASES, RePhase, REVERSE, canReverseEngineer(), detectionAt() (+6 more)

### Community 54 - "sim/arms.ts"
Cohesion: 0.28
Nodes (15): armsSelfCheck(), contractPower(), decayRate(), deliveryMonths(), domainOf(), leverFactor(), linkAfter(), linkDecayRate() (+7 more)

### Community 55 - "dialogueEngine.ts"
Cohesion: 0.20
Nodes (14): DemandId, answerProposal(), complyWith(), defy(), demandAgainst(), dialogueTick(), makeProposal(), nameOf() (+6 more)

### Community 56 - "build-resources.mjs"
Cohesion: 0.26
Nodes (12): jpeg-js, areaFactor(), buildResources(), __dirname, generateDeposits(), latFactor(), NATION_BIAS, roll() (+4 more)

### Community 57 - "sim/naval.ts"
Cohesion: 0.22
Nodes (13): AMPHIBIOUS, ASW, NAVAL, NAVAL_AI, NAVAL_ROLE, SAIL_KM_PER_DAY, UnitType, isSub() (+5 more)

### Community 58 - "batchLane.ts"
Cohesion: 0.17
Nodes (8): createLane(), createWorkerLane(), Executor, JobFn, Lane, registerJob(), registry, Ticket

### Community 59 - "engineClient.ts"
Cohesion: 0.26
Nodes (11): createEngine(), EngineCallbacks, currentSpeed(), step(), CTRL, makeViews(), SAB_BYTES, sabSupported() (+3 more)

### Community 61 - "growth.ts"
Cohesion: 0.29
Nodes (13): advanceScar(), cycle(), cycleBound(), DEV_SPAN, growthFactor(), growthSelfCheck(), hash01(), seedDev() (+5 more)

### Community 62 - "The war model — units on the map (GDD Ch.16, Ch.18, Ch.19, Ch.20)"
Cohesion: 0.15
Nodes (12): Domains and unit types, Every type has a job, strengths and vulnerabilities (owner's request), How war is fought, Installations, Slices, The ground (slice 9 — owner's request, 2026-12-15), The map it runs on, The principles it keeps (+4 more)

### Community 63 - "Architecture Decision Log"
Cohesion: 0.17
Nodes (12): Architecture Decision Log, D-001 — Vite + React instead of Next.js, D-002 — ID-texture + data-texture rendering (the map-painting technique), D-003 — Natural Earth Admin 1 for the Phase-1 province layer (GADM deferred), D-004 — Pure-JS rasterizer + PNG encoder for the ID texture (not a native canvas), D-005 — Flat 2D Equal-Earth VECTOR map (replaced the globe + ID texture), D-006 — Rivers, lakes, and cities, D-007 — Terrain via inverse-projected Blue Marble (shader reprojection) (+4 more)

### Community 64 - "dependencies"
Cohesion: 0.17
Nodes (12): dependencies, earcut, @fontsource/cinzel, @fontsource/eb-garamond, @fontsource/inter, @fontsource/jetbrains-mono, framer-motion, react (+4 more)

### Community 65 - "config/memory.ts"
Cohesion: 0.27
Nodes (9): EPOCH_LABEL, EPOCHAL_SEEDS, EpochKind, EpochSeed, MEMORY, RegimeFamily, Epoch, epochalView (+1 more)

### Community 66 - "Aetherion — Phase 1: The World Graph"
Cohesion: 0.18
Nodes (8): Aetherion — Phase 1: The World Graph, Controls, Project layout, Quick start, Regenerating map data, Running as a desktop app (Tauri), Scripts, Where to change things (centralization)

### Community 67 - "devIndex"
Cohesion: 0.31
Nodes (11): devIndex(), priceLevel(), perCapitaFor(), factoryWeights(), localCostFactor(), clamp(), computeForces(), importedFraction() (+3 more)

### Community 68 - "MapControls.tsx"
Cohesion: 0.20
Nodes (5): HINTS, MapControls(), MapCommands, mapControl, registerMapControl()

### Community 69 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, allowSyntheticDefaultImports, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+2 more)

### Community 70 - "smooth.mjs"
Cohesion: 0.50
Nodes (8): buildEdgeOwners(), cutClosed(), eachPolygon(), ekey(), openRing(), smoothMosaic(), STRAIGHT_BY_ITER, vkey()

### Community 71 - "CityLabels.tsx"
Cohesion: 0.36
Nodes (7): CityLabels(), hudRects(), overlaps(), STYLE, CityLabel, LabelState, useLabelStore

### Community 72 - "release.mjs"
Cohesion: 0.25
Nodes (6): exeSrc, out, repo, root, setupSrc, zip

### Community 73 - "memoryChannel.ts"
Cohesion: 0.25
Nodes (7): drainMemory(), epochalOpinion(), live, MemoryEvent, pending, publishEpochal(), shift

### Community 75 - "geography.ts"
Cohesion: 0.43
Nodes (6): cellKey(), LANDLOCKED, medianSpacing(), nationCoastal(), nearSea(), SeaIndex

### Community 76 - "check.mjs"
Cohesion: 0.33
Nodes (4): esbuild, outdir, outfile, root

### Community 77 - "District-level data (geoBoundaries ADM2)"
Cohesion: 0.33
Nodes (5): 1. Download the raw districts (Git-LFS media URL, 550 MB), 2. Simplify (525 MB → ~70 MB, keeps every district), 3. Build, District-level data (geoBoundaries ADM2), Switching back to provinces (faster, lighter)

### Community 78 - "dependencies"
Cohesion: 0.33
Nodes (6): kind, note, sovereign, tier, dependencies, AIA

### Community 79 - "FLK"
Cohesion: 0.33
Nodes (6): FLK, contested, kind, note, sovereign, tier

### Community 80 - "GIB"
Cohesion: 0.33
Nodes (6): GIB, contested, kind, note, sovereign, tier

### Community 81 - "IOT"
Cohesion: 0.33
Nodes (6): IOT, contested, kind, note, sovereign, tier

### Community 82 - "default.json"
Cohesion: 0.33
Nodes (5): description, identifier, permissions, $schema, windows

### Community 83 - "shortcut.mjs"
Cohesion: 0.40
Nodes (3): exe, lnk, repo

### Community 84 - "sovereignty.json"
Cohesion: 0.40
Nodes (4): contested, dependencyCount, generated, source

### Community 85 - "ABW"
Cohesion: 0.40
Nodes (5): kind, note, sovereign, tier, ABW

### Community 86 - "ALD"
Cohesion: 0.40
Nodes (5): kind, note, sovereign, tier, ALD

### Community 87 - "ASM"
Cohesion: 0.40
Nodes (5): kind, note, sovereign, tier, ASM

### Community 88 - "ATC"
Cohesion: 0.40
Nodes (5): kind, note, sovereign, tier, ATC

### Community 89 - "ATF"
Cohesion: 0.40
Nodes (5): kind, note, sovereign, tier, ATF

### Community 90 - "BLM"
Cohesion: 0.40
Nodes (5): kind, note, sovereign, tier, BLM

### Community 91 - "BMU"
Cohesion: 0.40
Nodes (5): kind, note, sovereign, tier, BMU

### Community 92 - "CLP"
Cohesion: 0.40
Nodes (5): kind, note, sovereign, tier, CLP

### Community 93 - "COK"
Cohesion: 0.40
Nodes (5): kind, note, sovereign, tier, COK

### Community 94 - "CSI"
Cohesion: 0.40
Nodes (5): kind, note, sovereign, tier, CSI

### Community 95 - "CUW"
Cohesion: 0.40
Nodes (5): kind, note, sovereign, tier, CUW

### Community 96 - "CYM"
Cohesion: 0.40
Nodes (5): kind, note, sovereign, tier, CYM

### Community 97 - "ESB"
Cohesion: 0.40
Nodes (5): ESB, kind, note, sovereign, tier

### Community 98 - "FRO"
Cohesion: 0.40
Nodes (5): FRO, kind, note, sovereign, tier

### Community 99 - "GGY"
Cohesion: 0.40
Nodes (5): GGY, kind, note, sovereign, tier

### Community 100 - "GRL"
Cohesion: 0.40
Nodes (5): GRL, kind, note, sovereign, tier

### Community 101 - "GUM"
Cohesion: 0.40
Nodes (5): GUM, kind, note, sovereign, tier

### Community 102 - "HKG"
Cohesion: 0.40
Nodes (5): HKG, kind, note, sovereign, tier

### Community 103 - "HMD"
Cohesion: 0.40
Nodes (5): HMD, kind, note, sovereign, tier

### Community 104 - "IMN"
Cohesion: 0.40
Nodes (5): IMN, kind, note, sovereign, tier

### Community 105 - "IOA"
Cohesion: 0.40
Nodes (5): IOA, kind, note, sovereign, tier

### Community 106 - "JEY"
Cohesion: 0.40
Nodes (5): JEY, kind, note, sovereign, tier

### Community 107 - "KAB"
Cohesion: 0.40
Nodes (5): KAB, kind, note, sovereign, tier

### Community 108 - "MAC"
Cohesion: 0.40
Nodes (5): MAC, kind, note, sovereign, tier

### Community 109 - "MAF"
Cohesion: 0.40
Nodes (5): MAF, kind, note, sovereign, tier

### Community 110 - "MNP"
Cohesion: 0.40
Nodes (5): MNP, kind, note, sovereign, tier

### Community 111 - "MSR"
Cohesion: 0.40
Nodes (5): MSR, kind, note, sovereign, tier

### Community 112 - "NCL"
Cohesion: 0.40
Nodes (5): NCL, kind, note, sovereign, tier

### Community 113 - "NFK"
Cohesion: 0.40
Nodes (5): NFK, kind, note, sovereign, tier

### Community 114 - "NIU"
Cohesion: 0.40
Nodes (5): NIU, kind, note, sovereign, tier

### Community 115 - "PCN"
Cohesion: 0.40
Nodes (5): PCN, kind, note, sovereign, tier

### Community 116 - "PRI"
Cohesion: 0.40
Nodes (5): PRI, kind, note, sovereign, tier

### Community 117 - "PYF"
Cohesion: 0.40
Nodes (5): PYF, kind, note, sovereign, tier

### Community 118 - "SGS"
Cohesion: 0.40
Nodes (5): SGS, kind, note, sovereign, tier

### Community 119 - "SHN"
Cohesion: 0.40
Nodes (5): SHN, kind, note, sovereign, tier

### Community 120 - "SPM"
Cohesion: 0.40
Nodes (5): SPM, kind, note, sovereign, tier

### Community 121 - "SXM"
Cohesion: 0.40
Nodes (5): SXM, kind, note, sovereign, tier

### Community 122 - "TCA"
Cohesion: 0.40
Nodes (5): TCA, kind, note, sovereign, tier

### Community 123 - "UMI"
Cohesion: 0.40
Nodes (5): UMI, kind, note, sovereign, tier

### Community 124 - "USG"
Cohesion: 0.40
Nodes (5): USG, kind, note, sovereign, tier

### Community 125 - "VGB"
Cohesion: 0.40
Nodes (5): VGB, kind, note, sovereign, tier

### Community 126 - "VIR"
Cohesion: 0.40
Nodes (5): VIR, kind, note, sovereign, tier

### Community 127 - "WLF"
Cohesion: 0.40
Nodes (5): WLF, kind, note, sovereign, tier

### Community 128 - "WSB"
Cohesion: 0.40
Nodes (5): WSB, kind, note, sovereign, tier

## Knowledge Gaps
- **705 isolated node(s):** `name`, `version`, `description`, `type`, `private` (+700 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 782 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dependencies` connect `dependencies` to `WSB`, `FLK`, `GIB`, `IOT`, `sovereignty.json`, `ABW`, `ALD`, `ASM`, `ATC`, `ATF`, `BLM`, `BMU`, `CLP`, `COK`, `CSI`, `CUW`, `CYM`, `ESB`, `FRO`, `GGY`, `GRL`, `GUM`, `HKG`, `HMD`, `IMN`, `IOA`, `JEY`, `KAB`, `MAC`, `MAF`, `MNP`, `MSR`, `NCL`, `NFK`, `NIU`, `PCN`, `PRI`, `PYF`, `SGS`, `SHN`, `SPM`, `SXM`, `TCA`, `UMI`, `USG`, `VGB`, `VIR`, `WLF`?**
  _High betweenness centrality (0.146) - this node is a cross-community bridge._
- **Why does `zustand` connect `main.tsx` to `nuclearStore.ts`, `armsStore.ts`, `diplomacyStore.ts`, `App.tsx`, `CityLabels.tsx`, `orgStore.ts`, `covertStore.ts`, `useWorldStore`, `regimeStore.ts`, `economyStore.ts`, `GlobeScene.ts`, `politicsStore.ts`, `unitStore.ts`, `dialogueEngine.ts`, `simStore.ts`, `aiScheduler.ts`, `wwpiStore.ts`, `package.json`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **Why does `earcut` connect `package.json` to `build-map.mjs`, `build-sea.mjs`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **What connects `name`, `version`, `description` to the rest of the system?**
  _705 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `nuclearStore.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05836713101745724 - nodes in this community are weakly interconnected._
- **Should `marketWatch.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.061419753086419754 - nodes in this community are weakly interconnected._
- **Should `Aetherion — Phase 1 Status & Handoff` be split into smaller, more focused modules?**
  _Cohesion score 0.028169014084507043 - nodes in this community are weakly interconnected._