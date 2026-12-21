# Paper-cut direction (owner request, after stage 3)
Replaces the flat black prototypes (kept in assets/original/ for reference). Built like the theatre characters:
- Flat polygons only; each piece = hard offset shadow + base + one shaded lower-right side + lit top edge. No outlines, no gradients.
- Hand-cut edge: seeded wobble on every edge (same idea as `cutPath` in PaperMaterialSystem.tsx). Grain: one feTurbulence speckle filter over the whole unit.
- Dice-roll variety: each unit type is a seeded pick from pools (turret, gun muzzle, skirts, stowage, camo, palette, hull, mast, tail, gear...). Same seed = same unit.
- Colour: olive/sand/grey/dark for land, slate/grey/green for air, haze/steel for navy, black/navy for submarines; side colour is NOT baked in (the game draws the side strip).
- Source: tools/paper.mjs (renderer), tools/units.mjs (pools + roster), `node tools/build.mjs` -> assets/paper/**.svg + manifests/paper-roster.json.
- Tight viewBox per asset (not 512x256), so the game can fit each to its icon box like `k` in unit-art.mjs.
Known weak spots: helicopter fuselage is a blob; the three destroyers share one hull; the grain filter costs render time and may be dropped for 48 px map use (a flag would be easy).

## Round 2 (owner: "most are same but recoloured, proportions weird, add infantry")
- Each model is now its own drawing (own hull, turret, wing, mast, sail), not a recolour. Roster: 3 tanks (Leopard-style MBT, T-72-style cast turret, future unmanned turret), tracked IFV, 8x8 carrier, MRAP, 3 fighters (canard-delta, 1950s swept-wing, stealth), 2 attack helicopters, 3 destroyers (tower mast, Cold-War gun, sloped block), 3 submarines, 3 infantry (rifleman, special forces, riot police).
- Proportions re-based on real length:height ratios (tank ~3:1, destroyer hull freeboard low, sub ~8:1).
- Infantry skin tone is a seeded pick from 6 tones.
- Weak spots: fighters still similar at 40-48 px (wings are edge-on in a true side view; fin, nose and stores are the only cues); infantry torso/limbs are stiff; MBT road wheels small; the two helicopters share a rotor.
