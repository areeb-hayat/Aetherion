# Geometric Paper Theatre

The message stage: a named person, drawn as a flat geometric half-body figure, delivers a message in front of layered cut paper. Brief: `PAPER_THEATRE_BRIEF.md`. Code: `codebase/src/features/theatre/`.

## Playground (dev only)
Run the app's dev server and open `/dev/theatre`. It does not load the world. Pick department, person, variant, expression, pose, paper; sliders for figure, depth, shadow, grain, speed, colours. `View: sheet` shows every expression, pose and several people.
URL parameters: `theme, dept, variant, expression, pose, view, ui=0` (hide controls), `still=1` (no entrance, for screenshots).

## Construction standard (keep it when adding anything)
- Figure frame 480×480 (x −40..440), centre x = 200, cut at the bottom; the desk edge hides the cut.
- Polygons only. One light, upper left: each major form is a base shape plus **one** shade facet right/below. No gradients, no outlines on the figure, no glow.
- Every piece of paper: hand-cut edge (`cutPath`), hard offset shadow, grain. Nothing floats without a job: decorations say something about the office.
- Frame and buttons use the game's own 2px ink / hard shadow language.

## Parts
| File | Job |
|---|---|
| `types.ts` | `Personality`, `PaperMessage`, `MessageAction` |
| `stubData.ts` | **The only file to change when darth's personalities land** (P-021): `speakerFor`, `roster` |
| `CharacterRegistry.ts` | look from the person's seed and traits (face, skin, hair, age lines, glasses, build) |
| `ExpressionResolver.ts` | 10 expressions as brow/eye/mouth/head geometry |
| `PoseResolver.ts` | 8 poses as arm joints, hand shapes, props |
| `CharacterRenderer.tsx` | draws the figure; rank shows on epaulettes, cap, medals |
| `DepartmentRegistry.ts` | 9 departments: outfit, headgear, palette, backdrop motif, default pose |
| `PaperMaterialSystem.tsx` | 6 materials (day/night), cut edges, grain, `Piece` |
| `PaperScene.tsx` | board, sheets, department decorations, desk edge |
| `MessageThemeResolver.ts` | variant staging; game event → department, variant, mood |
| `AnimationController.ts` + `theatre.css` | entrance timeline, idle breathing/blink, reduced motion |
| `MessageRenderer.tsx` / `MessageActions.tsx` | composition and choices |

## Variants
`briefing, alert, major, decision, routine, diplomatic, dialogue`. A decision lists each choice with its consequence; dialogue pages through lines with Continue.

## Adding things
- Department: one row in `DEPARTMENTS` (+ a motif in `PaperScene` if new).
- Expression or pose: one row in its table.
- Message: build a `PaperMessage` and hand it to the stage. Actions run your function, then the stage closes; closing with ✕ or Esc changes nothing.

## In the game
- **Notices** (top right): a bust from the office concerned; click still dismisses, `Hear them` opens the stage.
- **Diplomatic Post**: `Receive envoy` stages an offer; its choices call the same handler as the card. `Not yet`, ✕ and Esc leave it pending.
- **Briefing**: `Hear it`. **Event log**: click any entry.
- While the stage is up time is stopped (restored on close) and game shortcuts are held. Where there is more than one choice, focus starts on ✕ so a stray Enter decides nothing.
- Nothing opens by itself.

Wiring: `gameMessages.ts` (store shapes → messages), `paperStore.ts`, `TheatreHost.tsx`.

## Screenshots
`img/theatre/`.

## People

A face is one pick from each pool in `faces/library.ts`, dealt from the person's
seed: 17 face shapes, 29 hairstyles per sex, 17 eye sets, 16 brows, 12 noses,
12 mouths, plus beards, moustaches, glasses, scars, age lines and 12 skin tones.
Same person, same face. Adding rows re-deals existing seeds.

`faces/cultures.ts` (stub) sets, per culture, how often each skin tone, hair
colour, texture and dress appears, and holds the name pools. Face shape, nose
and mouth pools are the same for every culture. Turbans and hijabs are worn with
uniforms too; uniformed women wear long hair up.

Browse them at `/dev/theatre?view=faces` (seed, sex, culture, shuffle).

![civil](img/theatre/faces-civil-day.jpg)
![military](img/theatre/faces-military-women.jpg)

## People screens (real sim data)

The theatre reads the sim and computes no game figures.

| Screen | Where | Sim source |
|---|---|---|
| Command | game menu, unit order bar badge | `store/command.ts` |
| Governments and people, coup pressure | game menu | `store/peopleViews.ts`, `store/coups.ts` |
| Person file: covert options, dismiss, appoint | open a person | `store/shadow.ts`, `store/peopleViews.ts` |
| News of a person | notice or event log → the person delivers it | `peopleEvents` |

`people.ts` is the adapter (sim person → portrait). `stubData.ts` now feeds
only the dev playground and the face browser. Time is paused while a screen or
message is open; every covert order and dismissal is confirmed first.

![command](img/theatre/game-command-day.jpg)
![people](img/theatre/game-people-coup-day.jpg)
![covert](img/theatre/game-covert-day.jpg)
![news](img/theatre/game-appointment-night.jpg)
