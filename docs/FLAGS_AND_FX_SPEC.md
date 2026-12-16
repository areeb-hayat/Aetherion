# Flags, insignia and strike FX — spec (approved direction, not yet built)

Status: decided with the owner. Build in game, no more mockups needed for the flag maker.

## 1. Flag and insignia maker

Goal: very customisable, no faults, in the Calm Brutal style (docs/DESIGN.md).

**Colour**
- A real colour picker: hue/saturation square, hue slider, hex input, eyedropper, recent colours.
- Palette presets (Calm Brutal day/night, historic national colours, pan-Arab, pan-African, pan-Slavic, etc.) as shortcuts only.
- Every colour slot is free-pick. Contrast warning when charge and field are too close.

**Layouts (fields)**
- Large library (target 60+): stripes (h/v, 2-9 bands), cross, nordic, saltire, canton, chevron, diagonal, quarters, pale, bordure, bend, pile, per-fess, per-pale, per-chevron, checkered, sunburst, gyronny, plus stripe-count and ratio controls.
- Optional pattern overlay on any field: stripes, dots, diamonds, checks, rays, waves, stars, stippling, each with its own colour and opacity.
- Aspect ratio choice (1:2, 2:3, 3:5, 1:1, 5:8).

**Emblems (charges)**
- Library (target 150+): stars (3-24 points), crescents, suns (rays 6-32), circles/rings, crosses (many forms), animals (eagle, lion, bear, wolf, horse...), weapons, tools, plants (laurel, wheat, palm, oak), buildings, shields, crowns, stylised maps and letters.
- Each emblem can be **multi-colour**: every emblem is built from named layers (fill, outline, detail, shadow) and each layer takes its own colour.
- Multiple emblems per flag (up to 8), each with position, size, rotation, mirror, layer order and colours.
- Border/outline per emblem, optional drop shadow, emblem repeat patterns (ring, row, grid).
- Optional text/motto (limited fonts).

**Insignia (units)**
- Shield shapes, echelon mark (X, XX, III, II, I, dots), rank chevrons, plus any emblem from the library, with multi-colour layers.
- Shown on the unit token **on hover and while selected** (pinned on click), and in the order-of-battle list. Hidden at far zoom like other tokens.
- Assigned to units, formations, vassals and our own nation.

**Approval and unhappiness (flag changes)**
- Units/formations: free.
- Vassals: the vassal must consent (autonomy-weighted), otherwise loyalty drops.
- Own nation: size of change decides the path: decree (small), assembly (medium), referendum (large). Bypassing a required vote adds legitimacy loss.
- unrest = change x (0.35 + 0.65 x tradition) x (0.5 + nationalism) x (1 - process relief), decaying ~18 months; process relief decree 0, assembly 0.5, referendum 0.8. Constants live in `src/config/`.

## 2. Strike and battle FX direction (owner, 2026-12-16: geometric paper; replaces the 3D sprite plan)
Rules:
- **Geometric paper**, same language as the paper theatre: flat polygons, 2px ink outline, hard offset shadow. No gradients, glow or 3D sprites.
- **Contained in the province.** Everything is clipped to the target province polygon plus a small margin.
- **Ground battle:** unit blocks in the two nations' colours advance and give ground, paper starbursts between them.
- **Air strike:** paper jet crosses, bomb falls, burst, scorch stays.
- **Missile:** warning ring, paper missile on an arc, burst, scorch.
- **Nuclear:** flash, ring wave, paper mushroom cloud, wasteland fills the province.
- Also needed: artillery, naval bombardment, drone, terror attack, unrest and coup.
- Telegraph, travel, impact, aftermath; about 5 s at speed 1; reduced-motion shows the aftermath only.
- Alerts follow DESIGN.md.

## 3. Map data

> Update 2026-12-15: the globe is back; map terrain/city art now comes from the licensed painted tile pack ("Hex and Tile Samples 1.0.1"), baked per province. Natural Earth is still the source for coast/rivers/lakes data. The flat Equal-Earth notes below are historical.

- Coastlines, rivers and lakes from Natural Earth (public domain).
- Rivers cut into thin navigable "reach" provinces where large enough; navy can enter; +defence on adjacent provinces (spec in WAR_MODEL.md terrain section).
- Province count reduction pass: see the province-merge task (target about 8-12k provinces world-wide instead of ~49k, following natural borders).
