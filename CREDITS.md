# Credits

Everything in the game that other people made, where it came from and on what terms. Software packages are in `THIRD_PARTY_LICENSES.md`.

| What | File in the game | Author | Source | Licence |
|---|---|---|---|---|
| Depth of the sea (a picture of its own, light and dark only) | `public/data/map/sea_floor.webp` | NASA Earth Observatory (Reto Stöckli), *Blue Marble: Next Generation* with bathymetry | https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/ | Public domain; NASA asks to be named |
| Height of the land (for the terrain of each province) | baked into `public/data/map/`, also read for the steps of the land | GEBCO and NASA Earth Observatory | https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/ | Public domain |
| Countries, coasts, cities, rivers, lakes | `public/data/map/`, `public/data/world.json` | Natural Earth | https://www.naturalearthdata.com | Public domain |
| Provinces and districts | `public/data/map/` | geoBoundaries (Runfola et al., 2020), *CGAZ* | https://www.geoboundaries.org | CC BY 4.0; the shapes of some countries come from OpenStreetMap or a government under the Open Database Licence (ODbL 1.0), which asks that a changed copy of that data is shared alike |
| Towns, their names and how many live in them | `public/data/map/towns.json`, names and people of the provinces in `public/data/world.json` | GeoNames, *cities500*, laid on our zones and added up by us | https://www.geonames.org | CC BY 4.0 |
| Flags | `public/data/flags/` | Flagpedia, *flagcdn.com* | https://flagpedia.net | Public domain |
| Drawings of units and buildings | `src/ui/kit/unitIcons.ts` and the map drawings | Lorc, Delapouite, Skoll and others, *game-icons.net* | https://game-icons.net | CC BY 3.0; recoloured, cut and combined |
| Signs of the interface | `src/ui/icons/art.ts` | Pictogrammers (*Material Design Icons*), Google (*Material Symbols*), and game-icons.net as above | https://pictogrammers.com, https://fonts.google.com/icons | Apache Licence 2.0; cut and combined |
| Typeface Inter | shipped with the page | Rasmus Andersson | https://fontsource.org | SIL Open Font Licence 1.1 |
| Music: *Virtutes Instrumenti, Ascending the Vale, Immersed, At Rest, Oppressive Gloom, Lightless Dawn, The Descent, Five Armies, Heroic Age, Dark Times* | `public/audio/music/`, one file each, made smaller and evened in loudness | Kevin MacLeod (incompetech.com) | https://incompetech.com/music/royalty-free/ | Creative Commons: By Attribution 4.0, http://creativecommons.org/licenses/by/4.0/ |
| Ten short sounds (switch, blocks set down, coin, a step) | `codebase/art-source/audio/`; heard inside `click, open, undo, order-build, order-recruit, order-deal, built, coins` in `public/audio/fx/` | Kenney (kenney.nl) | https://github.com/KenneyNL (Starter Kits City Builder, FPS, 3D Platformer, Match-3) | CC0 1.0 |

Made for this game: the country colours, the stepped land and its colours, the paper cards, the portraits, all other effects (drums, brass, bells, guns, paper: `scripts/art/build-sounds.mjs`), and all code and text not named above.
