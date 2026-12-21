# Ink-cut standees: 41 units (UNIT_ART_SPEC.md)

Shipped art: `assets/ink/<id>.svg` (colour) and `assets/ink-silhouette/<id>.svg` (solid ink, for zoomed-out). Lookup: `manifests/ink-roster.json` (id, unitType, tier, view, files). Regenerate: `node tools/ink.mjs`. The older paper-cut set stays in `assets/paper/` for reference.

- viewBox `-6 -8 132 92`, transparent, facing right. Fixed-wing aircraft in plan view, nose right; everything else side view.
- Owner colour: every owner shape has `class="own"`; the file has `.own{fill:var(--owner,#2f7d4f)}`. Inline the SVG and set `--owner`, or string-replace `#2f7d4f`. Same art for every country.
- Tiers on the map at 1x: S 40px, M 50, L 58, XL 68 (see `tier` in the roster).
- Zoomed out: draw `assets/ink-silhouette/<id>.svg` (solid ink figure plus the owner tab) in place of large diagrams or other markers. Zoomed in: draw the colour art.
- Missile launcher: one drawing; game data lists CRUISE and BALLISTIC separately.
- Mortar brigade: no sandbags or ground beneath, per owner.

## Not done
- Game wiring (mapIcons.ts and the zoom switch) is NOT done; assets and this plan only.
- Reference SVGs and `source/units41.py` named in the spec were not in the Downloads folder or repo, so all 41 were regenerated from the spec recipes by `tools/ink.mjs`. They follow the written recipes but are not the spec author's files.
- Silhouette test was eyeballed at 60 px in Chrome, not scripted. Teal check and wing-sweep check: by construction, not scripted.
