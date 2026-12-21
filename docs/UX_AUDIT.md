# Lag and usability audit (2026-12-19)

Seen in play at 1024×768. One fix per row; take them in order.

| # | Problem | Done when |
|---|---|---|
| 1 | A game-day of world simulation takes 38–45 ms at the 95th day (budget 17–24). The weekly market turn was 23 ms and is now about 13 ms (pair geography and links kept between turns); the rest of the weekly day (opinion, land war, unrest scans) still keeps the check over budget. The frame check (work spread across snapshots) passes. | `performance:` checks pass. |
| 2 | Top bar clips "Stability" under the menu button. | All figures readable at 1024 px. |
| 3 | 8–10 px text in about 17 files. | Nothing under 11 px; recruit and army lists first. |
| 4 | Army drawer mixes recruiting with arms procurement. | Two clearly headed sections. |
| 5 | People and History drawers hold one button each. | The button opens the screen directly. |
| 6 | Legend bar covers map popups and the province drawer's bottom. | It moves or folds while a drawer is open. |
| 7 | Bare numbers on the map while placing a building. | Each has a word (zone 3: oil). |
| 8 | ~~Antarctica is listed as a country.~~ Done 2026-12-21. | Not listed. |
| 9 | Tutorial hint covers the map. | Sits beside, not over, the thing it names. |
| 10 | ~~A trade deal that ends cannot be renewed.~~ Done 2026-12-21. | "Renew" on the ending notice. |
| 11 | Importers refill only when no war or new units burn extra (darth, P-073). | Seen in a played war and its aftermath. |
| 12 | Map drag measured ~35 ms a frame in the preview pane; not measured in a real window. | Measured in Chrome; under 20 ms. |
