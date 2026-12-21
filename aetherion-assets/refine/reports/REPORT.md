# Unit art refinement report

Scope: 41 units. Branch `claude/unit-art-2c804c`. Game code, stats and identifiers untouched.

## Discovery
- The art is **original generated SVG** (Node generator `tools/*.mjs` -> `assets/paper/*.svg`), not a PDF-only source. `previews/aetherion-units.pdf` is a render of those SVGs, so no vector extraction was needed.
- Originals backed up in `refine/original/` (41 SVGs + old PDF + roster). Improved set: `refine/final/` (same paths, same file names, so references do not change). `refine/working/` is empty: edits were made in the generator source and rebuilt.
- Not wired into the game (by earlier instruction), so there are no application references to check.
- Game data (`codebase/src/config/models.ts`) has **CRUISE and BALLISTIC as separate unit types** (FIR-03 and ADA-04). The catalogue keeps ONE launcher illustration because the owner earlier ordered them merged. Unresolved: decide the game-data side, or ask for a second launcher drawing.

## Changed in this pass
- Infantry (5): vest pouches, helmet rim and strap, belt and holster, knee pads, bedroll and canteen (rifle); rounded ruck, roll-mat, helmet rail (special forces); rounded canopy pack, harness, reserve chute (paratroopers); joint actuators and pistons (powered armour). Militia kept its hat and bandolier.
- Aircraft: fuselage depth 1.2-1.4x for multirole, stealth, sixth-gen, wingman, ground attack, bomber, with fins rescaled.

## Not changed in this pass (reviewed only)
Tanks, IFV, 8x8, MRAP, artillery, air defence, launchers, helicopter, drones, all naval units. They were redrawn in earlier rounds; the 41 items in the brief were NOT each re-worked individually. Per-unit gates below.

## Gate status (honest)
- Side profile, facing right, transparent background: pass (all generated that way).
- Distinct from related units at 48 px: pass for most; **weak:** fighters vs each other (fin and canopy only), corvette/frigate/amphibious ship, rifleman vs paratrooper.
- Visible 48 px check of this pass's changes: infantry and air viewed at large size and in the gallery; the 40/48 px re-check of the new infantry was not re-run.
- Cast-turret roundness, railgun distinctness, SPG, towed howitzer breech/recoil, drone-swarm construction: not individually reworked this pass.
- Outline weight is the generator's offset-shadow style, not dark outlines; not changed.

## Files
Gallery: `refine/previews/gallery.html` (category filters, original/improved toggle, 40-128 px, compare presets). Large-view helper: `refine/previews/cat.html?only=infantry|air|land|naval`. PDF: `previews/aetherion-units.pdf`.
