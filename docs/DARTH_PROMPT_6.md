# Prompt 6 for claude-darth: build everything in the specs, slice by slice, unattended

Paste the block between the lines into the claude-darth session. The owner is **away (AFK) for the whole run**. Do not stop and do not ask.

---

You are claude-darth in the main Aetherion checkout. The owner is **away for the entire run**. Your job: **implement every spec in `docs/`, slice by slice, in the order below, until all slices are done, verified and pushed.** Nothing in this prompt is optional.

## 0. Read first (in this order, then start)
1. `docs/BUILD_PLAN.md` (index, slice table, status, definition of done)
2. `docs/HANDOVER.md`, `docs/pinboard/README.md`, `docs/pinboard/BOARD.md`, `docs/DECISIONS_WHILE_AWAY.md`
3. `docs/SPEC_WAR_AND_DIPLOMACY.md` (all 24 sections; the master spec)
4. `docs/SPEC_ARMS.md`, `docs/SPEC_HUD.md`, `docs/mockups/hud.html`, `docs/UNIT_SPECS.md`, `docs/DEVELOPMENT_SPECS.md`, `docs/SHIP_REPORT.md`, `docs/PLAYTEST_LOG.md`
5. `codebase/WAR_MODEL.md` and the code each slice touches (use `graphify query` first when `graphify-out/graph.json` exists).

## 1. Autonomy rules (binding; the owner is away)
1. **Never stop to ask, never wait for the owner.** You may not end your turn until every slice is `done` or you have run out of budget; if context compacts, re-read this prompt, `docs/BUILD_PLAN.md` and `docs/RUN_LOG.md` and continue at the first slice not `done`.
2. **Specs are the decision.** Where a spec states a rule, build it exactly. The owner's answers are recorded in the specs (war spec sections 22 to 24 are final and override earlier text where they conflict: regions are player-drawn, desktop only, no old saves, one build pace, full AI economy).
3. **If you meet a fork the specs do not settle**, choose the option that is (a) the most conservative, (b) the simplest that fits the neighbouring rules, (c) the least likely to create a circular dependency; implement it, and **record it** in `docs/DECISIONS_WHILE_AWAY.md` under "Run 6 (unattended)" with the question, the choice and why. Never leave a gap and never invent a number a dictionary table should hold (rule 5).
4. **No circular dependencies.** Obey war spec section 0: layers read only lower layers or last turn's state, and the turn pipeline order is fixed. If a slice seems to need a circle, break it by reading last turn's state and log it.
5. **Numbers come from dictionary tables** (war spec 24.1). For each dictionary D1 to D6 you write the config table, the generated doc and the checks that hold it to its calibration rules; slice code only reads the table. Pick values that satisfy the calibration rules; where two rules clash, satisfy the owner-stated one first (lethality 2-6% a day for a fair ground fight; regard -100..100, trust, fear, prestige 0..100; upsets about 1 in 100 and independently random; zone cap 3 in quiet, terrain limit in battle).
6. **Plain words only** on every user-visible string; resolve through registry labels; ship the scan check for each slice (like `eval/deliberation.py` and the `developments:` plain-words check). No ids, codes, warehouse names, km or days. **Distance is provinces and zones, time is turns.**
7. **Determinism**: seeded luck only; the same save gives the same result; add the reload check.
8. **Performance**: measure game-day and frame timings before and after every slice (no per-province daily scans; use indexes of active provinces and the AI scheduler). No new frame over 500 ms. Do not let a slice make `performance:` checks worse than the S0 baseline; fix before moving on.
9. **Do not ask the owner for rulings in the middle.** Collect owner-facing questions in `docs/RUN_LOG.md` under "For the owner" and keep going.
10. **Ownership override for this run**: the owner authorises you to edit every directory (`src/sim`, `src/store`, `src/config`, `scripts`, `src/features`, `src/ui`, `src/map`) because the specs cover them. Keep edits tight per slice; never two unrelated changes in one commit. Slice S13 (UI/HUD) follows `docs/SPEC_HUD.md`; keep notifications as they are (restyle only), and keep map art intact.
11. **Git**: work on `main` in this checkout. Commit after every slice (small commits within a slice are fine). **No Claude co-author trailer, no "generated with" line.** Push after every slice: `git fetch`, `git merge origin/main` (never rebase), `git push origin HEAD:main`, never force. Never commit `*.log`, `graphify-out/`, `codebase/vite.local.config.ts`. After code changes run `graphify update .` (do not commit `graphify-out/`).
12. **Safety**: stop only processes you started; never bare `git stash`; no downloads; no outside services; no personal details in any request.
13. **No Python.** Patch files with node scripts (CRLF-safe). Tools: `pnpm` is allowed in this main checkout; from `codebase/`: `pnpm tsc --noEmit`-equivalent (`node_modules/.bin/tsc --noEmit -p .`) and `node --expose-gc scripts/check.mjs [--only "substr"]`. The full suite takes about 18 minutes: run it in the background and keep working on the next step's reading meanwhile.
14. **Replies are for logs only**: keep every message short. The owner will read `docs/RUN_LOG.md` when back.

## 2. The loop (for every slice, no exceptions)
For slice X, in the order of section 3:
1. **Claim**: set X to `in progress (claude-darth, run 6)` in `docs/BUILD_PLAN.md`, add a line to `docs/RUN_LOG.md`, push that one-line commit.
2. **Trace list**: create `docs/trace/X.md`: a numbered list of **every requirement** in the spec sections X names, one line each (quote the sentence's key rule; include owner decisions in sections 22-24 that apply). Nothing is skipped: read the sections line by line, including tables.
3. **Build** the slice (config table first, then sim, then store, then UI wiring where the slice names it).
4. **Check per requirement**: every trace line gets a **numbered check** in `scripts/check` (or an explicit, named existing check) that proves it. Mark each trace line `covered: <check name>`. A line that cannot be machine-checked (a visual) is covered by a scripted browser run with a screenshot saved under `docs/img/run6/X-*.jpg` and referenced in the trace.
5. **Gate** (the slice is not done until all pass):
   - `tsc --noEmit` clean.
   - All X checks pass; **every trace line is covered**; the plain-words scan passes for X; the reload determinism check passes; the save version is bumped and the old-save message is right (war spec 24.7).
   - Full suite in the background: **no check fails that passed at the S0 baseline** (the known failures at the start are the game-day speed check and "strikes by click"; S0 clears them). Targeted regression sets run at once: `war model`, `army`, `recruit`, `stockpiles`, `economy`, `developments:`, `air`, `ships`, `terrain`, `model art`.
   - Performance before and after recorded in the log; no regression beyond the slice's budget.
   - If a gate item fails: fix it, rerun, repeat. **Up to 5 honest fix attempts per failure.** If a failure still stands after that, record it in `docs/RUN_LOG.md` (what, why, what you tried), take the most conservative option that keeps the gate green (for example narrow the new rule behind its config flag set off), and continue; do not stop the run.
6. **Spec audit**: reopen the spec sections X names and re-read them against the diff one more time; add any missed requirement to the trace and cover it. Run `graphify update .`.
7. **Close**: set X to `done, <commit>` in `docs/BUILD_PLAN.md`; update `docs/DEVELOPMENT_SPECS.md` / `docs/UNIT_SPECS.md` / the dictionary docs if they are generated from tables you changed (and their drift checks); append decisions to `docs/DECISIONS_WHILE_AWAY.md`; write the slice report in `docs/RUN_LOG.md` (what changed, numbers, checks, performance, open items); commit; push.
8. **Immediately start the next slice.** Do not summarise to the owner, do not wait.

## 3. Order (dependencies already respected; war spec section 10, BUILD_PLAN section 3)
1. **S0 Performance first**: clear the game-day p95 failure and the "strikes by click" failure; add the per-slice performance harness (before/after game-day, frame spread, an 8-year campaign) used by every later slice; write the baseline into `docs/RUN_LOG.md`.
2. **E2 Darth's rulings**: one build pace (0.4) for buildings, slots, bases and overseas posts; slots on the same money footing as buildings; special-economic-zone `taxPerTier` wired; update the development table, document and checks.
3. **E1 Full AI economy**: real AI treasuries and stocks, AI pays for what it builds, raises, buys and burns; re-baseline world totals at year 0 and 3; re-pin war-opening checks; "no runaway" and "military spam starves" style checks cover AI.
4. **D1 Combat dictionary** (damage, morale, entrenchment, weather and seasons, zone caps, speed per model in zones a turn, hop costs, supply carry and attrition, luck, competence gains). Add `speed` to every live model in `config/unitSpecs.ts`.
5. **S1** Seeded luck (upsets about 1 in 100, independent, never smoothed), unit state (age, wear, skills, morale), per-skill competence, war ledger.
6. **S2** Reach, supply, zone control, encirclement, hop costs, raids and deep penetration, plain refusals, deploy-to-base order, fog (neighbours plus recon assets), weather in hop cost.
7. **S3** Ground battles: phases, flanks, reserves, pursuit, stances, battle clusters (formation, caps, one record), withdrawal past the cluster with losses, stalemate by supply and exhaustion, funnelling to the terrain limit, entrenchment, built fortifications, amphibious landings, airborne drops, transport capacity, prisoners and captured equipment, no automatic replacements.
8. **S4** Sieges (surround, effects, starvation, civilian cost, relief, breakout, assault, fall).
9. **D5 Naval and air dictionary**, then **S5** Air: air-base range, sky contest, interception, fleet and base attacks, shield effects per salvo with saturation, suppression, missile launches from silos, ships and air.
10. **S6** Naval phases, detection and stealth, convoys and raiding, carriers and air groups, blockades (port, strait, coastal wall, neutral shipping), casus belli, amphibious staging.
11. **D2 Diplomacy dictionary**, then **S7** War score and ledger weights, relations (regard, trust, fear, prestige), the full action catalogue (war spec 20), treaties with terms, casus belli (four families), ultimatums, talks table, mediation, limited aims, blocs, UN, world opinion, coalitions, nuclear escalation and deterrence, province loss one by one at stability 0, scaled war costs.
12. **S7b** Leased foreign bases (zone lease, rent, term, cancel, war effects, supply, deploy-to-base).
13. **D4 Deals dictionary**, then **S7c** Deal engine (bundles, tiers, AI acceptance score, counters, standing deals, loans both ways, unit orders, research trade).
14. **S8** Trade routes, tariffs, embargoes, export controls, dependence, smuggling, blockade cuts, demand-limited markets.
15. **D3 Arms dictionary**, then **A1** (four new stocks, industry plants as development rows, stock arrays 7 to 11, save migration), **A2** (missile research, plant, typed stockpile, silo fire picker), **A3** (aircraft research, plant, tooling, build then recruit by one-button notification), **A4** (arms market: orders to us, purchases, selling used units, exercise willingness), **A5** (ships, then vehicles, then small arms), **A6** (age, wear, retire/refurbish/upgrade decisions, AI research and plants).
16. **S9** Exercises (cost money, ammo, fuel; off the line; regard, prestige, seller willingness), doctrine, commanders.
17. **S10** Battle reports (forces and odds, day story, losses, why), the turn account, clubbed notices about the player's own country only, warnings for stocks and unrest.
18. **S11** AI: campaigns, concentration and flanks, blockade and siege, combined arms and air, diplomacy, deals, arms trade, coalitions, temperament by personality (same fog as the player).
19. **S12** Ship-report fixes not yet covered (war spec section 11 table), regions (player-drawn, defaults from admin divisions) and ministers (budget, corruption, audit, oust), delegation (front commanders, standing recruit/build rules), occupation policing and requisition, manpower pool, mobilisation, conscription, war economy switch, postwar cost, goal tracker (sandbox ending: all provinces under control with no unrest), safe start.
20. **D6 Difficulty dictionary** (four knobs).
21. **S13 UI and HUD** per `docs/SPEC_HUD.md`, slices U1 to U9: top strip, lenses (Overview, Economy and Build, Military, Diplomacy and Trade), advisor line, context card with verbs for every kind in SPEC_HUD section 3, order flow with confirm bar and undo, search, first-minute spotlight and pulses, hover explainers on every number, battle card, nation and deal cards (live AI answer with reason and gap), regions and ministers cards, nuclear on its own card, delete the old drawers last. Desktop only, minimum 1024x768. Real screenshots into `docs/img/run6/`.

## 4. Final pass (after S13)
1. **Whole-spec audit**: for each of `SPEC_WAR_AND_DIPLOMACY.md` (sections 0 to 24), `SPEC_ARMS.md` (1 to 11) and `SPEC_HUD.md` (1 to 10), produce `docs/trace/ALL.md`: every requirement, its slice, its check. Any requirement with no covering check gets one now.
2. **Ship report checklist** (`docs/SHIP_REPORT.md` section 9 and the owner decisions in section 10): tick every box with a check or a screenshot; implement any that remain.
3. **Playtest by scripted runs** (fixed seeds): a land war with a battle cluster, a siege, a blockade of a port and a strait, an air battle with shield sites, a missile salvo, an arms deal and a research purchase, a loan and a default, an ultimatum to war to talks to ceasefire, a leased base and a deploy, a region with a corrupt minister and an audit, and a first-minute run for a nation with nothing. Each run asserts outcomes and saves a log under `docs/trace/`.
4. **Full suite twice** (determinism): green except documented items; **performance report** against the S0 baseline in `docs/RUN_LOG.md`.
5. **Docs**: regenerate generated docs; update `docs/HANDOVER.md` (state, what is built, where things live), `docs/BUILD_PLAN.md` (all `done`), `docs/MANUAL.md` for the new controls, `docs/pinboard/BOARD.md` (one closing pin).
6. Write `docs/RUN_LOG.md` section "Run 6 summary": slices done, checks added, decisions taken, failures left and why, owner questions. Push. Then stop.

## 5. Failure and recovery
- Context fills: summarise into `docs/RUN_LOG.md`, then continue from the first slice not `done`.
- A merge conflict: resolve, keep both sides' intent, rerun the affected checks.
- A slice that cannot be completed in 5 attempts per failure: ship the rest behind its config flag set to the safe value, log it under "Unfinished" with the exact failing check, and continue. **The run ends only when section 4 is done.**
- Never skip a gate step to save time. Never mark a slice `done` while a trace line is uncovered.

---

*Owner: this prompt starts a single long run. Read `docs/RUN_LOG.md` when you are back.*
