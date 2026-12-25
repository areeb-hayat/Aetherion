# The living map: everything, to approve

Every unit, development, resource, city and strike as it would look in the game. **Nothing of it is in the game yet**: the owner says yes or what to change, piece by piece.

## Open it

```
pnpm -C codebase exec vite --port 1431 --strictPort
```

Then `http://localhost:1431/?living`.

| Tab | What it shows |
|---|---|
| **Pieces** | 168 things in 15 groups, each in its own zone. "Good" or "Change" with a note. "Copy my answers" gives a list to paste. |
| **Map** | A real corner of the map, with its heights, rivers, roads and what stands on it |
| **Attacks** | 20 strikes from launch to hit. "Watch again" starts one anew. |
| **Fight** | A battle at a border, 40 seconds |

Drag to move, wheel to go nearer, arrow keys for the next piece. Day and night, whose units (12 nations), and markers can be switched on the left.

## What was decided (owner, 2026-12-24)

- The middle balance, slightly more paper. The geometric, stepped land stays; it now has real shadows.
- Roundels on vehicles, missiles and aircraft. Cloth flags only on poles.
- **Near: only a health bar over the unit. Zoomed out: the black and white silhouette with flag and strength.**
- Silhouettes are cut from the 3D models, so they are always the right unit.
- Cities follow the style of their region, their size follows the people, their finish the wealth.

## The map

![A real corner of the map, by day and by night](img/map.jpg)

## Attacks

![](img/attacks.jpg)
![](img/nuclear.jpg)

Film: [attacks.mp4](attacks.mp4)

Missile silo, ballistic missile, cruise missile, rocket salvo, artillery shelling, mortars and towed guns, air strike, bomber raid, attack helicopters, one-way drones, air defence, laser, anti-aircraft guns, shield, nuclear strike, ship against land, coast against ship, ships with guns, torpedoes, missiles from under the sea.

## All pieces

**Resources, before and after**

![Resources, before and after](img/resources.jpg)

**Bases**

![Bases](img/bases.jpg)

**Defence**

![Defence](img/defence.jpg)

**Cities**

![Cities](img/cities.jpg)

**Army**

![Army](img/army.jpg)

**Air force**

![Air force](img/air-force.jpg)

**Navy**

![Navy](img/navy.jpg)

**Drones and space**

![Drones and space](img/drones-and-space.jpg)

**Power**

![Power](img/power.jpg)

**Industry**

![Industry](img/industry.jpg)

**Transport**

![Transport](img/transport.jpg)

**State**

![State](img/state.jpg)

**Towns**

![Towns](img/towns.jpg)

**Public life**

![Public life](img/public-life.jpg)

**Future**

![Future](img/future.jpg)

![The markers](img/silhouettes.png)

## Speed

Measured on this laptop (RTX 5050), 1920 x 993 dots (1536 x 794 at 1.25), with the limit of 60 taken off.

| View | Pictures a second | Graphics card, ms a picture | Draw calls | Triangles |
|---|---|---|---|---|
| Fight, near / middle / far | 275 / 159 / 251 | 3.8 / 6.4 / 4.0 | 121 / 201 / 307 | 1.0 / 1.8 / 0.7 M |
| **Heavy fight, ten battles at once** | 155 / **86** / 160 | 7.1 / 11.7 / 6.3 | 141 / 201 / 307 | 2.0 / 3.7 / 1.4 M |
| Map, near / middle / far | 380 / 276 / 322 | 2.7 / 3.7 / 3.1 | 57 / 180 / 222 | 0.5 / 0.7 / 0.3 M |
| Silo / rocket salvo / nuclear strike | 381 / 369 / 281 | 2.6 / 2.7 / 3.6 | 76 / 100 / 104 | 0.3 M |
| City / naval yard | 158 / 317 | 6.4 / 3.2 | 230 / 129 | 1.2 / 0.3 M |
| All 168 pieces at once | 101 | 9.9 | 1118 | 2.3 M |

An earlier run, with the laptop busier, gave about half of that in the light views and 78 at the worst of the heavy fight. Single pictures can take longer: up to 0.11 s in the middle of the heavy fight and once 0.36 s near. Memory of the page: 90 to 145 MB in the fight, 210 on the map, 470 with all pieces. It opens in about 7 seconds the first time (it was 14) and in under 2 after that.

What keeps it light: 30 pictures a second when nothing moves on the screen but the small things, 60 while the map moves or a strike is on, none when the page is hidden; no swaying plants; no blur; things far away are simpler models or not drawn.

## Cities: which country gets which style

| Style | Where |
|---|---|
| East Asian | China, Japan, Korea |
| Western | United States, Europe, Russia |
| South Asian | the subcontinent |
| Middle Eastern | the Arab countries, Turkey, Iran, North Africa |
| Southeast Asian, African, Latin American | as named |

The table is `REGION_OF` in `cities.ts`, by the game's own cultures. Russia as Western and Turkey, Iran and North Africa as Middle Eastern are my choice; easy to move.

## Still open

- Strikes and fights are fixed plays; no rule of the game decides them yet.
- Roads on the page were laid by hand along zone borders; junctions and bridges make themselves.
- When several units of one side stand close, their markers stack on poles. In the game, one marker a zone is better.
- The whole world needs one more, still simpler level of models for the farthest view.

## For whoever builds on

All in `codebase/src/features/living/`; the game opens it by one line in `main.tsx`.
- `sites.ts` what stands in the zone of each thing, `attacks.ts` the strikes, `hills.ts` the real corner. `show.ts` draws them, `mockup.ts` is the page.
- `look.ts` colours, sizes, lights, nations. `pieces.ts` the one table of pieces. `kit.ts` the tools they are made with. `cities.ts` styles by region and wealth.
- `units.ts`, `army.ts`, `air.ts`, `navy.ts`, `bases.ts`, `industry.ts`, `energy.ts`, `civic.ts`, `works.ts` the models; none is downloaded.
- `crowd.ts` draws them all with one material. `flags.ts` flags and markers, `signs.ts` silhouettes (`node scripts/play/living-signs.mjs` cuts them anew), `roundels.ts`.
- `land.ts`, `roads.ts` ground, water, ways. `fx.ts` smoke, fire, marks. `stage.ts` camera, light, print.
- Pictures, films, speeds: `node scripts/play/living.mjs` (how is written at its top).

## The small apps
`docs/living-map/apps/Start.html` opens by a double click, without a server or the internet: Units, Buildings and bases, Resources, Cities and towns, Strikes, Battle, Map, and the film of the strikes. `node scripts/art/living-apps.mjs [folder]` (from `codebase/`) builds them again after a change; the owner's own copy is in `Documents/Daisy Doctrine pieces`.
The owner approved every piece on 2026-12-24 ("All approved").
