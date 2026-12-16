> **SUPERSEDED 2026-12-16**: claude-darth does BACKEND ONLY; the UI master stays master and builds the UI. Use docs/pinboard/README.md and the MASTER QUEUE in BOARD.md. The owner-decisions and done/gaps lists below are still accurate.

> **OUT OF DATE (2026-12-16).** Start at docs/HANDOVER.md. Map art and several decisions below have changed.

# UI handoff: claude-darth takes over the UI (2026-12-15)

The UI master session is near its usage limit. You (claude-darth) now own the UI as well as mechanics.
Read first: `docs/DESIGN.md` (Calm Brutal), `docs/FLAGS_AND_FX_SPEC.md`, `docs/PROGRESS.md`, `docs/pinboard/BOARD.md`. Pull --rebase before every push. Commit trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Owner style: brief, ADHD-friendly replies. Never claim a thing is verified unless you looked at it in the browser (dev server on a free port, not 1420/1431 unless you started it).

## Owner decisions (locked)
- Design language: **Calm Brutal**, day + night themes. Flat, 2px ink outlines, hard offset shadows, no glow, no gradients, no gold. Tokens: `src/config/tokens.ts` (`theme`, `mapTheme`), CSS vars `--th-*`, Tailwind `text-th-ink`, `bg-th-action`, `text-th-onAction` (always black on yellow in dark mode), `tc.*` for inline colours. Kit: `src/ui/kit/*` (Panel, Button, Tabs, Modal, Chip, Meter, Table...).
- **No hexes anywhere** in the UI (the Hex token logo `src/ui/Logo.tsx` is the one exception, owner confirmed keeping it).
- **The 3D globe is the map** (flat Equal-Earth only lives on branch `flat-map-equal-earth`). Zoom-out is capped (`GLOBE.maxDist`) so the whole planet/atmosphere is never visible. Atmosphere is a thin flat ink rim line. Water/rivers/sea are **static** (no flow/shimmer). No city glow. No built-in terrain relief: terrain and cities come from custom map art.
- Night map: black borders, dark-blue ocean/rivers. Selected province gets a flat 2px outline (fill shader `uOutline`).
- Home page: custom full-screen (`src/features/menu/MainMenu.tsx`): branding left, tabs Play / How to play / Settings right, faint x-ray border map backdrop (`XRayWorld.tsx`), no globe behind it.
- App must look right in **landscape** (test 1280x720 and 1920x1080), like the desktop app.
- Map art: the licensed painted tile pack at `C:\Users\areeb\Downloads\Hex and Tile Samples 1.0.1\` is the ONLY main art source (owner confirmed licensed). A session ("Map art from the painted tile pack", id `local_2c9b5827-5f45-492e-ab40-8b498df7a740`, branch map-art-tiles) is building it: per-province baked multi-piece layouts (irregular provinces, no hex grid), modern-repainted cities, wasteland set after nukes, coasts/rivers. Review its screenshots (`docs/img/map-art/`) against Calm Brutal; it must not hide borders/labels/selection/units. I own `src/map/core/GlobeScene.ts`: you now do (keep hooks tiny, review its edits).
- Province merge (target 20-25k provinces) is on branch `worker/province-merge` (not on main), being finished by w-perf-arch; ids will change. Keyed data (flags/insignia use unit ids, not province ids; layouts and your stores are province-keyed).
- Concurrency cap: at most 2 sessions running at once.

## Done (on main)
Logo, favicon, app icon; themed loading screen; custom home page; restyle of HUD/diplomacy/intel/UN/summit/notification/overlay screens to theme tokens; map theme day/night; new cursor; statistics page (`src/features/stats/*`, Game menu > Statistics: economy, forces, rivals; history sampled locally in `history.ts`, SWAP POINT to your `useStatsStore` P-006); flag and insignia maker (`src/features/flags/*`, `src/config/flagParts.ts`: 38 layouts, ~70 emblems, 8 emblems/flag, colour picker, saved designs `useFlagStore`); insignia assignment per unit (`flagStore.insignia[unitId]`), badge on token on hover/selected + order bar dropdown.

## Your UI to-do, in order
1. **War UI on your own contracts (P-004/P-005/P-007/P-011)**: per-brigade posture select, raid, shell, recall; district hold bar, resistance parts, obstacles, works; roads/highways builder per neighbour with quote(); put them in `StatecraftPanel` (Forces tab) and `DistrictDetailPanel` using the kit.
2. **Statistics page war section**: swap `history.ts` to `useStatsStore.samples`, add war tallies, front-over-time, battle lab with `fightOut()` sliders, heatmap of opinion, donut by unit type.
3. **Flags**: add `insigniaId`/`flagId` to sim (P-008), migrate `flagStore.insignia`; nation flag change approval (decree/assembly/referendum, unrest formula in FLAGS_AND_FX_SPEC) with constants in `src/config/`; show insignia in order-of-battle rows; show the nation flag in dossier/top bar/Flag component. Grow the maker toward spec (60+ layouts, 150+ emblems, motto text, fimbriation).
4. **Strike/alert FX** per FLAGS_AND_FX_SPEC section 2 (contained in the province, isometric sprites, real renders for nukes, telegraph > travel > impact > aftermath) after the map art lands; notifications/alerts per DESIGN.md.
5. **Map polish**: day/night review after art lands; labels (CityLabels), war theatres and unit markers fully on theme tokens; loading screen tips; Tauri window title/icon check; selection outline polish.
6. Housekeeping: run `pnpm check` (use `node --expose-gc scripts/check.mjs` if pnpm tries to reinstall) and `graphify update .`; keep `docs/PROGRESS.md` and the board current. Untracked `full1.log` and `graphify-out/` must not be committed.

## Known gaps / traps
- Maker library is smaller than the spec; nation flag not applied anywhere yet.
- Stats history is in-memory, not saved.
- I only visually verified: home page, setup, in-game HUD at 1280x720, flag maker field/emblems tabs, insignia badge. Stats page, night-theme HUD panels in all tabs, and the tile-art look are NOT verified.
- `mcp__ccd_session_mgmt__send_message` queues behind a busy session; to redirect a running session, stop it first.
