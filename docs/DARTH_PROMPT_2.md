# Brief 2 for claude-darth: everything pulls on everything (paste this)

Read `docs/HANDOVER.md`, `docs/PLAYABILITY.md` (all sections) and `docs/MAP_DIAGNOSIS.md`. Same working rules as `docs/DARTH_PROMPT.md` (brief answers, ask when a request can mean two things, never invent a decision, real screenshots for anything visual, at most 2 sub-sessions, small commits, `git pull --rebase origin main`, never commit `*.log`, `graphify-out/`, `codebase/vite.local.config.ts`; run no git command while ETL runs).

Owner goal: **the game must make you keep every aspect together.** You must not be able to win by spamming military and capturing others. A good army needs an economy to feed it, people to man it, allies or trade to arm it, and a population that tolerates it. No loopholes, no exploits.

Build the instrument first, then change the game. Never invent a number you could measure.

## Part A. Interlock: find and close the exploits (highest value)

### A1. The instrument: degenerate-strategy bots
Add a headless harness (extend `scripts/check` longrun; same engine, no UI) that plays one nation with a fixed, deliberately lopsided strategy for 10 game years against the AI world, over several seeds and nations (one rich, one poor, one great power, one fragile):
- **Military spam**: recruit and attack constantly, ignore economy and politics.
- **Economy only**: never recruit, build and trade only (does it get invaded? it should be able to, and be able to defend with allies or a small force).
- **Turtle**: defence only.
- **Tax max / spending max / debt max**: push each dial to its limit and hold.
- **Treaty and aid spam**: sign everything, send aid in loops.
- **Build, cancel, rebuild loops**; **buy and sell loops** (trade a good back and forth); **save-scum edges** (what a save/load changes: stocks, blockade, market, see `republishBlockade`).
- **Peace-and-attack cycling**: break and remake treaties to dodge consequences.
- **Capture and ignore**: take provinces and never garrison or develop them.
For each, record per year: treasury, debt service share, GDP growth, prosperity, unrest, legacy score, provinces held, wars started and won, reign end reason.
**Acceptance (the instrument's own premise, prove it first):** a balanced bot (grows economy, builds a proportionate army, keeps treaties) must beat every lopsided bot on legacy score in a clear majority of runs. If it does not, that is the finding. Prove the harness is reproducible against itself (same seed twice, identical output) before trusting any result.

### A2. Close what the bots find
Rank by how much the exploit beats balanced play, fix the largest first. Likely places (verify, do not assume): upkeep of units and bases (`store/recruit.ts`, `config/models.ts`), supply and fuel (`config/warfare.ts`, tankers), manpower and conscription vs the working population (`sim/pops.ts`), war weariness and unrest from conscription, `OCCUPIED.yield` 0.4 (`config/hardWar.ts`) and whether conquered land pays back more than it costs (`config/territory.ts`: unrest on conquered ground, memory, `conquerorStanding`), reparations and tribute, sanctions and trade cut-off on an aggressor (`sim/economy.ts`), debt and inflation from printing for war, allies leaving an aggressor (`config/coalition.ts`), munition and spare-part production needing industry and imports.
Rules for every change:
- Each rule is a visible cause and effect in plain words (no warehouse identifiers shown to players), and the player sees it in the Nation drawer or a notice before it bites ("army upkeep is 61% of revenue; the treasury will be empty in 5 months").
- Prefer soft pressure over hard blocks: costs rise, never a wall the player cannot see.
- No new constant without a measured reason; log the measured distribution it came from.
- Every closed exploit gets a bot in the check suite that fails if it comes back.

### A3. Things that must tie together (verify each exists and bites; add what is missing)
- **Army needs the economy**: upkeep, fuel, munitions, spares paid in money and imported goods; blockade starves them.
- **Army needs people**: manpower from the working population; conscription lowers output and raises unrest; casualties hit pops.
- **Conquest has a bill**: garrison and unrest, resentment, world opinion, sanctions and coalitions, rebuilding cost; conquered land pays only after it is secured and developed.
- **Economy needs security and politics**: trade lanes, ports and reaches need protection; unrest, corruption and elections move output.
- **Diplomacy needs both**: treaties give access and partners only if the nation is credible; allies leave a reckless nation.
- **Time**: nothing is instant; builds, training and ratification take weeks, so choices are commitments.
- Show the player the **balance of their own state** in one place: a short "what is holding you back / what is carrying you" list in the Nation drawer.

## Part B. Open items, all to be done (not optional)

1. **MOVED to the map session (2026-12-18, owner: terrain bound to zones, not provinces). Skip this item.** Was: terrain steps cut per province (cost L, from `docs/MAP_DIAGNOSIS.md`). Clip each elevation step layer to its province (polygon clip in the contour bake, or a province mask in the shader); QA at world, region, province and zone zoom in Day and Night. Keep sharp, flat, no glow. A map re-bake: bump `SAVES.dataVersion` only if ids or geometry change.
2. **Game-day speed check** (p95 19.5 ms vs 17.9, `scripts/check`). Profile the game day, fix the hot spots; do not loosen the limit. Also the 1 s stall on entering zone zoom, and pan speed (was median 35 ms on Intel UHD). Report before/after numbers measured in a focused, un-throttled window.
3. **Desktop build** (`pnpm desktop`, needs `%USERPROFILE%\.cargo\bin` on PATH). The owner does not want it built on the UI computer: do it on your machine, launch it, confirm it opens a new game, saves and loads.
4. **See on screen what was never verified**: the war and captured-ground view (held ground gets cleared by the next sim tick when injected; use a real war), the Night theme at zone zoom, pan speed on a real GPU.
5. **UI for mines, cyber attack, missile stocks and model names on units** (see `docs/HANDOVER.md` 4c). Every button shows its cost, its odds or stock, and confirms before it spends.
6. **Road and rail junctions and traffic along zone borders**; attack effects from the real launcher along the path.
7. **Full tour at 1920x1080**: main menu, new game, flag maker, Chronicle, every drawer; screenshots of anything wrong, fixed.

## Order
A1 (instrument, proves itself) -> A2 (close the biggest exploits, one per commit, each with its bot) -> A3 gaps -> Part B items 2, 4, 5 -> 1 -> 6, 7 -> 3 last (so the build contains everything). Update `docs/PLAYABILITY.md` and `docs/HANDOVER.md` in the same commit as each slice. Final message: brief, lead with which lopsided strategies used to win and what they score now.
