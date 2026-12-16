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
