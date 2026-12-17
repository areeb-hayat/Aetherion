# Aetherion

A real-time geopolitical grand strategy game on a 3D globe. Pick a nation, hold its economy together, work the diplomatic table, and decide when to go to war. There is no winning: you rule until you are overthrown, voted out, conquered or left with no province — then the game scores your reign.

Built with **Vite + React + TypeScript + Three.js + Zustand + Tailwind**. A Tauri desktop shell is optional (browser play needs no Rust).

- **Player guide:** [`../docs/MANUAL.md`](../docs/MANUAL.md)
- **Taking over the code?** Read [`../docs/HANDOVER.md`](../docs/HANDOVER.md) first.
- **Other reading:** [`../docs/DESIGN.md`](../docs/DESIGN.md) (UI), [`../docs/SCREENS.md`](../docs/SCREENS.md) (backend view → screen), [`WAR_MODEL.md`](./WAR_MODEL.md) (war simulation), [`DECISIONS.md`](./DECISIONS.md) (why things are the way they are), [`../docs/FLAGS_AND_FX_SPEC.md`](../docs/FLAGS_AND_FX_SPEC.md) (flags).

---

## Quick start

```bash
pnpm install      # install dependencies
pnpm dev          # run in the browser at http://localhost:1420
```

Open **http://localhost:1420**. The generated map data lives in `public/data/`, so a fresh clone can skip straight to `pnpm dev`. (`pnpm etl` regenerates it; see below.)

## Scripts (run from `codebase/`)

| Command | What it does |
| --- | --- |
| `pnpm dev` | Vite dev server (browser) on port 1420 |
| `pnpm build` | Typecheck + production web build |
| `pnpm typecheck` | TypeScript only (`tsc --noEmit`) |
| `pnpm check` | Run the whole simulation headlessly and assert its invariants (long; `--only <text>` runs one section) |
| `pnpm etl` | Download map sources and rebuild the vector map (`public/data/`), memory-heavy |
| `pnpm etl:build` / `etl:coast` / `etl:sea` / `etl:res` / `etl:sov` / `etl:elev` / `etl:adj` / `etl:ter` / `etl:zones` | Individual map-data steps |
| `pnpm etl:art` / `etl:contours` | Art and contour layers |
| `pnpm tauri dev` / `pnpm tauri build` | Desktop app (needs Rust on PATH) |
| `pnpm desktop` | Build the desktop `.exe` and refresh the shortcut |
| `pnpm shortcut` | Rewrite the desktop shortcut only |
| `pnpm release` | Installer + portable folder + shareable `.zip` |

Map-data rebuilds have an order: `etl:build`, `etl:adj`, `etl:sea`, `etl:ter`, `etl:res`, `node scripts/etl/build-reaches.mjs`, then `etl:contours` and `etl:zones`. Do not run git commands while an ETL runs.

---

## What is in the game

- **Front of house** — main menu (Play / How to play / Settings), New game setup (pick any nation on the globe or by search; Fog of War and Ironman switches; Gentle / Standard / Grim difficulty), Continue, Load game.
- **Onboarding** — a 5-page How to play guide at the start of a campaign, and the First hour checklist that ticks itself off as you play.
- **Map** — a 3D globe with provinces, urban zones, rivers, cities, unit markers, isometric code-drawn works, war theatres, and 11 live overlays (sovereignty, diplomatic alignment, coalitions, GDP, population, industrial capacity, military strength, resources, intelligence coverage, terrain, nuclear fallout).
- **Statecraft dashboard** (left rail) — Overview, Budget, Forces, Relations, UN, Summit. Covers the economy, government legitimacy and coups, population anger, sovereign finance, procurement, active wars and peace talks, the UN and world-war escalation.
- **Around the map** — Diplomatic Post (offers, ceasefires, ultimatums with deadlines and stated costs), Briefing, rolling Event Log, and the province panel (buildings, war, where we stand).
- **Big screens** — Command (generals and units), Governments and people, Your state (Decisions, Research, Standing, Security, Abroad), Chronicle (Our history, World history, Wars), Statistics (Economy, Forces, Rivals, War).
- **Flag and insignia maker** — 97 field layouts, 250 code-drawn emblems, motto text, 8 border styles, contrast warning, saved designs; old saved flags still open. Insignia can be shown on units.
- **Sound** — WebAudio only, no audio files: clicks, build and research completion, alerts, war declarations, battles, victories, and soft day/night ambience. Volume, mute and test buttons in Settings → Sound.
- **Saving** — 6 manual save slots, 3 rolling autosaves (every 3 minutes), F5 quick save, resume-paused on refresh.
- **Settings** — theme (day/night), map graphics and map art, how-to-play toggle, sound, and rebindable keys.

## Controls (defaults)

| Input | Action |
| --- | --- |
| Drag / scroll | Pan / zoom the map |
| Click | Select a province, river, or unit marker |
| `H` | Hide / show the interface |
| `B` / `P` / `L` | Briefing / Diplomatic post / Event log |
| `Space` | Pause / resume |
| `1` `2` `3` | Sim speed 1 / 2 / 3 |
| `Esc` | Deselect / close; with nothing selected, opens the game menu |
| `F5` | Quick save |
| `F10` | Game menu |

All shortcuts can be rebound in Settings → Keys (central map: `src/config/keybindings.ts`).

---

## Project layout

```
scripts/etl/         Map data pipeline (download → provinces → coast → sea → terrain → resources → zones → contours)
scripts/check/       Headless simulation checks driven by scripts/check.mjs
scripts/art/         Contour and tile-art builders
public/data/         Generated map data (world.json + binary layers + flags)
src/
  config/            Single source of truth: tokens (colours, motion), game constants, overlays,
                     keybindings, flagParts (flag layouts/emblems), UI defaults, unit/tech/economy configs
  types/             Shared TypeScript shapes
  lib/               Pure helpers (colour, geo, format, save slots)
  sim/               Pure simulation logic (economy, growth, trade, war, diplomacy, peace, politics, regime, UN, wwpi, …)
  store/             Zustand stores (session, ui, world, sim, economy, diplomacy, politics, regime, units, notifications, …)
  engine/            Tick worker + client (SharedArrayBuffer world-state buffer)
  map/               Three.js globe: shaders, scene, overlay controller, picking, map controls
  features/          UI features: menu, hud, district, war, diplomacy, state, theatre, chronicle, flags, audio, fx,
                     map overlays, units3d (isometric SVG works/units), notifications, stats, cursor, frame, map
  ui/                Reusable primitives (Panel, Button, Slider, Toggle, Tabs, Modal, Flag, Logo, …)
  main.tsx / App.tsx App shell, keyboard handling, screen routing, front overlays
src-tauri/           Optional desktop shell (Rust)
```

### Where to change things

- **A colour or motion timing?** → `src/config/tokens.ts` (feeds Tailwind classes, CSS variables and shaders).
- **A map overlay?** → `src/config/overlays.ts` — one entry per view.
- **A game constant (clock, start values, saves, difficulty)?** → `src/config/gameConfig.ts`, `src/config/ui.ts`.
- **A shortcut?** → `src/config/keybindings.ts`.
- **Flag layouts, emblems, motto fonts, borders?** → `src/config/flagParts.ts`.
- **A sound?** → `src/features/audio/engine.ts`; headline → sound mapping in `src/features/audio/events.ts`.

---

## Regenerating map data

```bash
pnpm etl           # download sources + build the full vector map (once; memory-heavy)
pnpm etl:build     # rebuild the vector map only
```

ETL sources include geoBoundaries ADM2 districts (CC-BY), Natural Earth rivers/lakes/cities (public domain) and NASA Blue Marble (public domain). Tuning lives in `scripts/etl/config.mjs`. The generated files are committed under `public/data/`; a save records the map `dataVersion` it was made against (`src/config/ui.ts`), so bump it when the province set changes.

---

## Desktop build (optional)

Needs Rust on PATH (`%USERPROFILE%\.cargo\bin` on Windows; verify with `cargo --version`). Generate icons once with `pnpm tauri icon path/to/1024.png`, then:

```bash
pnpm tauri dev      # native window with hot reload
pnpm tauri build    # native installer
pnpm desktop        # .exe at the repo root + desktop shortcut
```

The Tauri config carries the same COOP/COEP headers as the Vite dev server so the simulation's `SharedArrayBuffer` works in both.
