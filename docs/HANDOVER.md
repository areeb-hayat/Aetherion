# Aetherion — handover (start here)

Any Claude can take over from this file. Last updated 2026-12-16.

## 1. What it is
Real-time geopolitical grand strategy on a 3D globe. Vite + React + TS + Three.js + Zustand + Tailwind, Tauri desktop. Code in `codebase/`. Main branch `main`.
Design: `docs/aetherion.md` (game), `codebase/WAR_MODEL.md` (sim), `docs/DESIGN.md` (UI tokens), `docs/PROVINCES_AND_ZONES.md`.

## 2. How the owner works
- Answers: brief, ADHD-friendly, lead with the result, plain words.
- Ask when a request can really mean two things. Never invent a decision.
- Show real screenshots from the running game for anything visual. Never claim unverified.
- At most 2 sub-sessions at once. Keep pushing to GitHub.
- Never commit `full*.log`, `graphify-out/`, `codebase/vite.local.config.ts`. No personal details in outside requests.

## 3. Art direction (latest wins)
- Neobrutalist cut paper, a bit cartoonish, no exaggeration.
- **Sharp everywhere:** square corners, straight border/coast/river segments, no smoothing, glow, blur or flow animation.
- Map: flat pastel country colours; terrain is **elevation-only** stacked layers in the same colour; no tile art (kept behind `MAP_STYLE` in `config/mapArt.ts`).
- Terrain marks, developments and models show only on zoom-in. Calm, never overwhelming.
- Assets are code-drawn isometric SVG (`src/features/units3d`), catalogued with codes in `docs/assets/asset-catalogue.pdf`. No downloaded 3D textures.
- Night theme: black borders, dark-blue water, black text on yellow.
- Older docs that mention the painted tile pack, hexes or "UI stays bare" are out of date.

## 4. State of main
Works: full sim (war, diplomacy, UN, economy, domestic, people, coups, intel, buildings, rail/canal, research), UI for most of it, paper map, roads/rail/canals with traffic, units moving on routes, flag maker, save/load.

2026-12-16 province rebuild: **15,334 land provinces** (realistic per country), 811 river reaches, `dataVersion` 3 (old saves do not load), straight simplified borders.

Checks: **1508/1521**. Failing:
| Check | Likely cause |
|---|---|
| nuclear motive, nuclear way back (Syria/Israel/South Korea) | scenario setup vs new provinces |
| trade dependency (Canada vs USA) | numbers moved with provinces |
| terrain walls (Alps, Andes, Himalaya) | borders re-cut |
| world market (Saudi scenario) | new since straightening |
| ally ships to South Korea over the date line | new since straightening; check sea adjacency |
| painted tile art terrain | tile art is retired: drop the check or re-bake |

Desktop: `Aetherion.exe` was rebuilt from 3441d18. Nobody has launched it since.

## 5. NOT on GitHub: zone work
claude-darth's zone bake and rules (P-042) are **uncommitted in the main checkout** `C:\Users\areeb\Aetherion`: `scripts/etl/build-zones.mjs`, `src/sim/zones.ts`, `src/sim/zoneRules.ts`, `src/config/zones.ts`, `public/data/map/zones*`, plus edits to buildings/units stores, checks, PROGRESS and BOARD. That checkout is also behind `main`.
Do not discard or overwrite it. It was baked on the OLD province ids, so it must be re-baked.

## 6. Next steps, in order
1. **Land the zone work** (darth): in the main checkout, commit, `git pull --rebase`, re-run `build-zones.mjs`, `pnpm check`, push.
2. **Fix the failing checks** above (darth).
3. **River provinces** (darth side session, after 1): navigable rivers get real area; small rivers run along borders. Re-run the whole ETL order (section 7).
4. **Zone UI** (UI): call `setZones()` in `map/data/mapLoader.ts`; draw each development in its zone, sized by its circle; roads/rail along zone borders (`linkZones`); unit on a zone hides its development; build picker shows zones and `zoneWhyNot`.
5. **UI for finished backend** (pins P-036..P-039, P-043, P-019..P-030): buildings with states/repair, rail/canal, research tree, trade routes, timeline and battle names, transition/coup aftermath, objectives, investments/bases, fear. Much has no screen yet; check each pin. Replace `features/units3d/rules.ts` with `config/buildings.ts`.
6. **Realistic conflict** (P-036 ASK, darth): launchers, `reach()`, `targets()`, tankers, air defence. UI then switches range display to them.
7. **Unit types for the asset codes** and an animation feed (P-041, darth).
8. **Play it end to end**: new game, build, fight, save/load in the desktop app; fix what breaks.
9. Ideas not started: victory conditions (ask owner first).

## 7. Commands (cwd `codebase/`)
```
pnpm dev                      # browser; ?net shows sample links, ?fx=1 effects
node --expose-gc scripts/check.mjs        # all checks, ~7 min ( --only "<text>" )
node node_modules/typescript/bin/tsc --noEmit -p .
pnpm desktop                  # needs %USERPROFILE%\.cargo\bin on PATH
```
Map rebuild, in this order: `etl:build`, `etl:adj`, `etl:sea`, `etl:ter`, `etl:res`, `node scripts/etl/build-reaches.mjs`, then `etl:contours` (and `build-zones.mjs`).
**Run no git command while the ETL runs** (autostash moves the data files and corrupts the build).

## 8. Working together
- Rules and pins: `docs/pinboard/README.md`, `docs/pinboard/BOARD.md`. Roles: UI (`src/ui`, `src/features`), backend (`src/sim`, `src/store`, `src/config`, ETL, checks), map (`src/map`). One Claude may do all if alone.
- Own worktree per session; small commits; `git pull --rebase origin main`, then `git push origin HEAD:main`. Never force main.
- Large map-data pushes can drop: retry, or push the big files in chunks to a temporary branch first.
- History of the old worker plan: `docs/PROGRESS.md`.
