# Wiring plan (not implemented; no game code touched)
1. On approval, copy final SVGs to the game's asset folder; keep ids as `asset_id`.
2. Replace the per-unit drawings in `codebase/scripts/art/unit-art.mjs` / `build-map-icons.mjs` with an import of these SVGs (single path per model, `currentColor` = nation colour, outline drawn by the cut-paper pass).
3. Map model -> file through manifests/assets.json (`unit_type`, `model`). Fallback to today's icon when a model has no file.
4. Mirror at runtime for left-facing; never store left versions.
5. Credits: attribution.csv rows for sourced files only.
