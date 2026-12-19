# Backend view -> screen (2026-12-16)

| View | Where it is |
|---|---|
| zones, developmentsAt, buildOptions, build, repair | District panel > Buildings; map |
| growthOf, portView | District panel > Buildings |
| riverPortView, buildRiverPort | District panel > Buildings |
| roads, rail, canals (quote, lay, districtWar) | District panel > War, Roads rail and canals |
| placeOnZone | Unit bar > Stand on a zone |
| relationView | Foreign district panel > Where we stand |
| unFloor (open votes) | World drawer > Alliances and UN |
| economicZones, buildingEffectsView, reputationOf, legacyView, newspaper, transitionView | People drawer > Standing and reputation |
| objectives, dilemmas, warnings | Inbox drawer > Decisions for us |
| techTree, startResearch, researchRate | Build drawer > Research |
| securityView, setDial, setLaw, crackdown, terrorView, espionageView, contaminationView | People drawer > Security and plots |
| investments, bases, fear, trade routes, economyView, portsShut, refugeesOf | World drawer > Trade and abroad |
| timeline | History drawer > Timeline and wars |
| people, coups, plotters, commanders, peopleEvents | Army drawer > Commanders; People drawer > Government and ministers; notices |
| makePledge / keepPledge | **no screen** (no player action yet) |

Top bar, second row (`features/hud/ResourceRow`): the six resources, held and gained or lost a turn. Click opens the trade panel (`features/state/TradePanel`, on hold until `docs/SPEC_MARKET.md`).
On the map (`features/map/BaseMarkers`): a gold button on each of our barracks, air bases and yards opens recruiting there, with money, resources and turns per unit.

The left-rail drawers that replaced the Statecraft panel and the Your state screen:

| Drawer | Sections |
|---|---|
| Nation | Summary, Budget and tax, Debt and lending, Policy, Government, Living standard, Industry and markets |
| Army | War (losses, peace, nuclear release), My forces (by type), Recruit and buy, Strength, Commanders, Nuclear |
| World | Countries (picking one opens its card), Friends and rivals, Alliances and UN, Trade and abroad |
