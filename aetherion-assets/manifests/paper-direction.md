# Paper-cut direction (owner request, after stage 3)
Replaces the flat black prototypes (kept in assets/original/ for reference). Built like the theatre characters:
- Flat polygons only; each piece = hard offset shadow + base + one shaded lower-right side + lit top edge. No outlines, no gradients.
- Hand-cut edge: seeded wobble on every edge (same idea as `cutPath` in PaperMaterialSystem.tsx). Grain: one feTurbulence speckle filter over the whole unit.
- Dice-roll variety: each unit type is a seeded pick from pools (turret, gun muzzle, skirts, stowage, camo, palette, hull, mast, tail, gear...). Same seed = same unit.
- Colour: olive/sand/grey/dark for land, slate/grey/green for air, haze/steel for navy, black/navy for submarines; side colour is NOT baked in (the game draws the side strip).
- Source: tools/paper.mjs (renderer), tools/units.mjs (pools + roster), `node tools/build.mjs` -> assets/paper/**.svg + manifests/paper-roster.json.
- Tight viewBox per asset (not 512x256), so the game can fit each to its icon box like `k` in unit-art.mjs.
Known weak spots: helicopter fuselage is a blob; the three destroyers share one hull; the grain filter costs render time and may be dropped for 48 px map use (a flag would be easy).
