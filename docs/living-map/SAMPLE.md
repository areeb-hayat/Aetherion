# The living map: a sample to approve

One real piece of Sindh (the Indus at Jamshoro and Hyderabad), drawn by the graphics card, alive for 40 seconds and then again. **Nothing of it is in the game yet.** The owner picks a balance first.

**Film:** [living-map-sample.mp4](living-map-sample.mp4) (39 s, balance B)

## The question: which balance?

Left to right: **A more paper, B middle, C more real.** Same moment, same models, same light.

![The fight in A, B and C](img/three-balances-fight.jpg)
![A general in A, B and C](img/three-balances-person.jpg)

| | What it is | Strong | Weak |
|---|---|---|---|
| **A** more paper | ink edges, deep grain, smoke of torn sheets, flat faces | most like the interface | smoke hides units; busy from far away |
| **B** middle | the same paper, softer light, real smoke and water, faces with a form | still paper, and it looks alive | ink edges are fainter than in the interface |
| **C** more real | little grain, haze, soft focus | prettiest single picture | loses the paper; the slowest |

**I recommend B.** It keeps what you like in the paper people and gives fights and water real weight. The balance is a handful of numbers in one file (`look.ts`), so "B with the ink of A" is also possible.

## What is in it

| | |
|---|---|
| ![](img/oil.jpg) Oil soaks the ground; pumps, rig and tanks stand in it; tanks use the road | ![](img/fields.jpg) Wheat, cotton, farm, power station, river in straight pieces along the borders, a road bridge |
| ![](img/rail.jpg) Coal, a train, a level crossing, a rail bridge, a factory being built | ![](img/strike.jpg) A jet strikes a post; damage, smoke and burnt ground stay |
| ![](img/flags.jpg) **Every unit carries its nation's own flag**, and a marker: flag, sign, strength | ![](img/night-fight.jpg) The same fight by night |
| ![](img/middle.jpg) Middle | ![](img/far.jpg) Far: larger units on a base in the nation's colour |
| ![](img/night.jpg) Night | ![](img/minister.jpg) A minister, made from the game's own paper figure |

## Speed

SPEEDTABLE

## Open it

From the repository, on this branch:

```
pnpm -C codebase exec vite --port 1431 --strictPort
```

Then `http://localhost:1431/?living`. Drag to move, wheel to go nearer. Buttons: the three balances, day and night, near, middle, far, person, fight again, markers, stand still. If Windows is set to show no animations, the page opens standing still.

## Real, and only sketched

**Real:** the zones, the river and the borders (the game's own data); zone colours; flags and map colours of nations; signs on the markers; the paper people (read from the game's own drawing, so all of them work); everything moves on the graphics card.

**Only for the show:**
- Who fights whom. Pakistan, Iran and India were picked to have three flags; it says nothing about the campaign.
- What lies in the middle zones was set by hand, so that all kinds are close together.
- The fight is a fixed play of 40 seconds. No rules of the game decide it.
- Roads and rails were laid by hand along the borders. Junctions, crossings and bridges make themselves from that.
- Land steps are finer than the game's.
- Each piece has a full and a simpler model. The whole world would need a third, simpler still.
- From far, markers of one battle pile up into a column. In the game one marker a zone would be better.
- There is no sign for a helicopter in the game; I drew a plain one.

## After your yes: the whole set

Counted in the game's own files. The sample already has 54 pieces, each from code, none downloaded.

| Order | What | How many | From |
|---|---|---|---|
| 1 | Joining it to the real map: all zones, rivers along borders, day and night, far view, one marker a zone | – | `zones.ts`, map data |
| 2 | Ground of every resource (coal, oil, wheat, iron and cotton exist) | 29 | `resourceCatalog.json` |
| 3 | Roads: road, highway, railway, canal; bridge and tunnel | 4 + 2 | `roads.ts` |
| 4 | Buildings: resources 12, power 8, industry 8, transport 3; each also being built and damaged | 31 | `buildings.ts` |
| 5 | Land units, with missiles and air defence (tank, self-propelled gun, truck, infantry exist) | 32 | `models.ts` |
| 6 | Buildings: military 6, state 6, settlement 4, society 3, public life 5 | 24 | `buildings.ts` |
| 7 | Air 19, sea 12, drones 4, space 3 (one fighter, one helicopter exist) | 38 | `models.ts` |
| 8 | Fights by kind: artillery, air strike, landing, siege, air defence, missile, nuclear | about 8 | `combat.ts`, `nuclear.ts` |
| 9 | People: all of them in the new paper, with their poses | all | `CharacterRenderer.tsx` |
| 10 | Buildings of the future | 10 | `buildings.ts` |

## For whoever builds on

All in `codebase/src/features/living/`; the game opens it by one line in `main.tsx`.
- `look.ts` colours, sizes, lights, balances, nations. `pieces.ts` the one table of pieces. `kit.ts` the tools they are made with.
- `units.ts`, `works.ts` models. `crowd.ts` draws them all with one material. `flags.ts` flags and markers. `person.ts` people.
- `land.ts`, `roads.ts` ground, water, ways. `fx.ts` smoke, fire, marks. `stage.ts` camera, light, film. `sample.ts` who stands where.
- Pictures, films and speeds: `node scripts/play/living.mjs` (how is written at its top). Land: `scripts/art/bake-living.mjs`.
