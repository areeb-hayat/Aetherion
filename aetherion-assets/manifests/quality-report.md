# Quality report: stage 3 (style prototype)

Scored by eye at 40/48/60 px in Chrome (previews/comparison-sheets/stage3-sizes-40-48-60-96-128.png). No numeric scores yet (quality_score is null in the manifest).

| Type | 48 px read | Issue |
|---|---|---|
| MBT | Good: long gun, wedge turret | Track run is a plain pill; fine |
| IFV | Good: tall box, stubby turret; clearly not the MBT | Rear ramp and ATGM box not visible at 48 px |
| Fighter | Good: fin, canopy, pointed nose | Wing is edge-on so looks thin; canard reads as a bump |
| Attack heli | Good: rotor line, tail ring, pods | Tail ring thin at 40 px |
| Destroyer | OK: mast dome and fore gun read | Reads close to a frigate/corvette; needs VLS block and bigger radar to separate later |
| Submarine | Good: sail + cruciform tail | Plain hull; fine |

Consistency: all six are flat single-fill silhouettes, no outlines, one weight, recolour with `currentColor` works (blue swatch test). Sourced candidates do NOT match: the tank is a shaded colour illustration, the sub a blue blob, the destroyer raster is a good flat black silhouette but 500x159 px.

## Recommendation
Go with the original flat-silhouette direction (Class B), with Commons-style solid black as the style anchor. Use sourced art only where it already is a flat side silhouette (e.g. Type 45, Type 26) and only after the owner can verify their licences on the file pages.

## Not verified
- Commons pages cannot be opened (Chrome and shell both get connection resets). Licence data for Rafale, Type 45 and Type 26 came from the en.wikipedia API (extmetadata) and is NOT checked on the file page. Treat as unverified.
- FreeSVG licence is from the page's own structured data; the underlying artist is not named for the tank.
- Mi-17 Commons file name in the brief did not resolve; Tank Line Art 2 (Septianbkp) returned 404 at the guessed URL. Not found.
- No candidates found yet for IFV, attack helicopter (side view, flat). No Inkscape on this machine, so no Inkscape render or SVG validator was run; only Chrome rendering.
- Sourced PNGs live in references/ (not assets/sourced/) until a licence is verified.
