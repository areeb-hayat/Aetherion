# Prompt for the asset-finding tool: side-profile unit art for Aetherion

Paste everything below the line into the tool.

---

## Who you are working for
Aetherion is a turn-based geopolitical strategy game with a **neobrutalist cut-paper look**: flat shapes, thick dark outlines, limited palette, no gradients, no photo realism. Each military unit is drawn on the map as a **small side-profile silhouette** (a counter you read at 40 to 60 px). Today many units share one icon. Players cannot tell a main battle tank from an armoured car, or a destroyer from a frigate. We need **one distinct, recognisable side profile per unit** (below), all from open-source or openly licensed repositories.

## Hard rules
1. **Find, do not generate.** Never create, redraw, trace with AI, or "improve" art. Every file must come from an existing public repository or collection and keep its author. **Reject anything AI-generated** (Midjourney, DALL-E, Stable Diffusion, "AI icon pack", Freepik AI, Canva AI, Noun Project "AI" tags, anything with no human author or with a plausibly generated look: melted details, wrong wheel counts, garbled markings).
2. **Licence must allow commercial use inside a game, modified**: CC0, Public Domain, MIT, BSD, Apache-2.0, CC-BY (attribution is fine, record it). **Reject** CC-BY-NC, CC-BY-ND, "free for personal use", unclear or missing licences, and scraped-from-Google images. Quote the licence text or the repository's LICENSE file path as proof.
3. **Side profile only**: a true orthographic side view (not 3/4, not top-down, not front). Facing **right** preferred (flipping is fine, say so). Aircraft: side profile, not plan view. Ships and submarines: waterline side view.
4. **Vector first** (SVG). If only raster, it must be 512 px or larger on the long side, a clean silhouette on transparent background, and say so.
5. **One consistent style across the whole set.** Prefer **one pack or a few packs by the same author(s)** that cover many of the units, over a patchwork. Flag any file whose style clashes (outlined vs solid, detailed vs flat). Solid or two-tone flat silhouettes are best, because we recolour them per nation.
6. **Accurate to the unit.** A "Swept-wing fighter" must have swept wings; a "Propeller heavy bomber" must have propellers; a "Corvette" is small, a "Destroyer" is larger. No toy versions. No cartoon versions unless the whole set is cartoon.
7. If a unit has **no real-world equivalent** (marked FUTURE), do not force a poor match: give the nearest real silhouette as a *placeholder candidate* and mark `needs commissioned art`.
8. Do not browse behind logins, do not bulk-download whole sites against their terms, and do not use sites that forbid scraping.

## What to return
**A) A table, one row per unit below** (and per model where the models look different):

| Unit type | Model | Source URL (direct file) | Repository / collection | Author | Licence + proof URL | Format (svg/png, size) | Facing | Style notes | Fit (1-5) | Verdict: use / maybe / needs commissioned art |

**B) Up to three alternatives per unit** when the best fit is below 4/5.

**C) A shortlist of the 3 best "whole set" sources** (packs that cover the most units in one style), with how many of the units each covers and what is missing.

**D) A licence/attribution list** in plain text we can paste into the game's credits: `Title, Author, Licence, URL`.

**E) A rejected list**: files you looked at and why you refused them (AI-generated, wrong licence, wrong view, low quality), so we do not look at them again.

Rank by: (1) licence safe, (2) side profile, (3) matches the real unit, (4) style consistency with the rest of the set, (5) clean enough to recolour.

## Where to look (hints only, verify each one yourself)
Open game-art collections (Kenney, OpenGameArt, itch.io CC0 packs), icon libraries (game-icons.net, Wikimedia Commons silhouettes and "military vehicle silhouette" categories, Openclipart), military-symbol and recognition-silhouette projects on GitHub (search topics: `military-silhouettes`, `vehicle-silhouettes`, `aircraft-silhouettes`, `ship-silhouettes`, `nato-symbols`, `wargame-assets`), open-source strategy games with CC licences (e.g. Wesnoth, OpenRA, Warzone 2100, Freeciv, Battle for Wesnoth-style packs), and aircraft/ship recognition sheets that are public domain (US government works are public domain: check the specific image page).

## The units (32 types, about 80 models)

### Land (brigades)
- **INFANTRY**: Light utility vehicle; Rifle brigade; Militia; Riot police
- **AIRBORNE**: Paratroopers
- **SPECIAL_FORCES**: Special forces; Powered-armour squad (FUTURE)
- **MECHANISED**: Infantry fighting vehicle; Wheeled carrier; Mine-protected truck; Robot combat vehicle (FUTURE)
- **ARMOURED**: Cast-turret tank; Main battle tank; Unmanned-turret tank (FUTURE); Railgun tank (FUTURE)
- **ARTILLERY**: Towed howitzer; Self-propelled gun; Rocket artillery; Mortar brigade
- **SUPPORT**: Cargo truck; Fuel truck; Engineer dozer; Bridge layer; Command post; Radar vehicle; Electronic warfare vehicle

### Air (squadrons)
- **FIGHTER**: Swept-wing fighter; Multirole fighter; Stealth fighter; Sixth-generation fighter (FUTURE); Loyal wingman (FUTURE)
- **STRIKE**: Ground attack jet
- **BOMBER**: Propeller heavy bomber; Jet strategic bomber; Swing-wing bomber; Stealth flying wing; Future stealth bomber (FUTURE)
- **HELICOPTER**: Attack helicopter
- **TRANSPORT**: Tactical transport; Strategic airlifter; Utility helicopter; Heavy tandem helicopter; Tiltrotor
- **TANKER**: Refuelling tanker
- **AEW**: Airborne early warning (radar dome aircraft)
- **SIGINT_AIRCRAFT**: signals-intelligence aircraft

### Drones
- **DRONE_ISR**: Quadcopter
- **DRONE_STRIKE**: Armed surveillance drone; One-way attack drone; Drone swarm (FUTURE)

### Naval
- **CARRIER**: Aircraft carrier
- **DESTROYER**: Gun destroyer; Missile destroyer
- **FRIGATE**: Corvette; Frigate; Drone warship (FUTURE)
- **SUBMARINE**: Attack submarine; Ballistic missile submarine; Unmanned submarine (FUTURE)
- **AMPHIBIOUS**: Amphibious assault ship; Landing craft
- **AUXILIARY**: Fleet oiler

### Missiles and air defence (batteries)
- **SAM_SHORT**: Anti-aircraft gun; Laser air defence (FUTURE)
- **SAM_LONG**: Long-range air defence (launcher vehicle)
- **BALLISTIC**: Ballistic missile launcher (transporter-erector-launcher)
- **CRUISE**: Missile launcher
- **COASTAL**: Coastal anti-ship battery

### Space and recon
- **RECON_SAT**: Reconnaissance satellite
- **COMSAT**: Communications satellite
- **ASAT**: Anti-satellite platform (FUTURE)
- **RECON_TEAM**: reconnaissance team (soldiers with a scope or antenna)

### Also drawn on the map (buildings, only if the same pack has them)
Army base (tent or barracks), air base (control tower), naval yard (dock and crane), missile silo, radar station, air-defence site, ammunition factory.

## Done means
Every unit type has at least one **use** or **maybe** candidate with proven licence, or is explicitly marked `needs commissioned art` with the reason. No AI-looking files in the table.
