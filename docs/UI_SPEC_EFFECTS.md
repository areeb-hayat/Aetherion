# UI spec: battle, strike and crisis effects

**Status: awaiting owner approval. Do not build until approved.**

Screenshots are design mocks drawn over the running game (day theme, 1280x720, one province in Mali), not game code.

## Vocabulary (nothing else)
- **Province:** a 2.5px red outline and a faint red wash. Everything is clipped to the province.
- **Marker:** one square key, 26px, paper or gold, 2px ink border, hard shadow. One glyph per event type.
- **Label:** small flat chip like a city label, under the marker.
- **Movement:** thin dashed or solid line with a paper edge, so it reads on any terrain.
- **Target:** thin rings. **Impact:** a small 8-point red spark.
- Colours: ink, paper, one red, gold for the events that matter most. No smoke, debris, gradients, 3D or large arrows.

## Effects
| Effect | Peak frame | Motion (about 3 s at speed 1) |
|---|---|---|
| Ground battle | ![](img/fx/1-battle.jpg) | front line draws itself, dashes crawl; the arrow nudges the way the front moves |
| Air strike | ![](img/fx/2-air-strike.jpg) | plane follows the dashed path; two rings pulse once on impact |
| Missile | ![](img/fx/3-missile.jpg) | dashed arc draws from the launcher side; reticle closes in |
| Artillery | ![](img/fx/4-artillery.jpg) | arcs draw one after another, each ending in a spark |
| Nuclear | ![](img/fx/5-nuclear.jpg) | three rings expand, then the province turns hatched grey and stays |
| Bombing (terror) | ![](img/fx/6-bombing.jpg) | two rings pulse, marker stays until read |
| Coup | ![](img/fx/7-coup.jpg) | four arrows close on the capital, marker flips to gold |

## Rules
- After the peak, only the marker stays until the event is read; a nuclear wasteland stays for as long as the fallout does.
- Reduced motion: show the peak frame.
- Several events in one province share one outline; markers sit side by side.
- When the province is under about 120px on screen, show the marker only.

## Units on the map
- Every unit shows its type icon; a unit with an insignia flies it above the marker.
- Isometric model sprites are optional and not chosen yet. Without one, the icon stands.
- Attack paths start at the firing unit, base or battery. Picking a unit shows its range, the provinces it reaches and the targets intelligence knows.

Mock source: `docs/fx/mock.js` (needs a temporary `window.__globe` hook in `GlobeScene`).
