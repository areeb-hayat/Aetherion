# Ink-cut standees: 34 units (UNIT_ART_SPEC.md, trimmed by owner)

Shipped art: `assets/ink/<id>.svg` (colour) and `assets/ink-silhouette/<id>.svg` (solid ink, for zoomed-out). Lookup: `manifests/ink-roster.json` (id, unitType, tier, view, files). Regenerate: `node tools/ink.mjs`. The older paper-cut set stays in `assets/paper/` for reference.

- viewBox `-6 -8 132 92`, transparent, facing right. Fixed-wing aircraft in plan view, nose right; everything else side view.
- Owner colour: every owner shape has `class="own"`; the file has `.own{fill:var(--owner,#2f7d4f)}`. Inline the SVG and set `--owner`, or string-replace `#2f7d4f`. Same art for every country.
- Tiers on the map at 1x: S 40px, M 50, L 58, XL 68 (see `tier` in the roster).
- Zoomed out: draw `assets/ink-silhouette/<id>.svg` (solid ink figure plus the owner tab) in place of large diagrams or other markers. Zoomed in: draw the colour art.
- Missile launcher: one drawing; game data lists CRUISE and BALLISTIC separately.
- Mortar brigade: no sandbags or ground beneath, per owner.

## Owner changes after the spec
Removed: one-way attack drone, mine-protected truck, infantry fighting vehicle, drone swarm, anti-aircraft gun, laser air defence, long-range air defence launcher (34 units remain). Redrawn: all 10 naval units (chunky toy-proportion hulls), attack helicopter, stealth flying wing. Silhouettes are now dark die-cut standees: solid ink figure with faint inner lines, the same cream cut border and hard shadow, and the owner flash kept in colour.

## Not done
- Game wiring (mapIcons.ts and the zoom switch) is NOT done; assets and this plan only.
- Reference SVGs and `source/units41.py` named in the spec were not in the Downloads folder or repo, so all units were regenerated from the spec recipes by `tools/ink.mjs`. They follow the written recipes but are not the spec author's files.
- Silhouette test was eyeballed at 60 px in Chrome, not scripted. Teal check and wing-sweep check: by construction, not scripted.

## Border
Paper cut border reduced to dilate 2 (spec: 3.6), ink rim 3.2 (spec: 5), shadow offset (2, 2.5). Edit the filter in tools/ink.mjs and rerun to adjust.
