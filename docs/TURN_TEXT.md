# Days and months still on screens (brief 3, step 7)

The game is turn-based: a turn is one week and every duration the player reads must be in turns. The stores and the sim now say turns (`turnWord(days)` in `src/lib/turnText.ts`, re-exported by `store/turns.ts`; a check, "turn-based", keeps it so). These screen texts still say days, months or per month. Convert with `turnWord(days)` ("3 turns") or `turnsOf(days)` (a number). Money per month ("/mo") becomes money per turn: the figure is a year's flow divided by 52 (a turn is a week).

Functions that return `days` (`move`, `sail`, `land`, `raid`, `quote`, build options, `attackOptions`, ...) keep returning days; the screen turns them into turns.

Found 2026-12-19 by a scan of `src/features` and `src/ui` (string literals and JSX text with "day", "month", "/mo"):

```
features/district/BuildingsSection.tsx:90  ## days` : ''}
features/district/DistrictDetailPanel.tsx:155  Under construction — completes in # days. The visible works already calm the province.
features/district/DistrictDetailPanel.tsx:185  Build tier # — #, ~# days of construction
features/district/DistrictDetailPanel.tsx:346  A #-day operation — halts insurgent growth while it runs
features/district/DistrictDetailPanel.tsx:399  Fund a #-day police surge — relief builds as units arrive, then decays
features/district/DistrictDetailPanel.tsx:410  Draft a devolution statute — takes ~# months to pass, then calms the province for good
features/district/DistrictDetailPanel.tsx:444  Call a reintegration referendum — # days, #. A content region votes to return (#% today); 
features/district/DistrictDetailPanel.tsx:451  Negotiate reincorporation — ~# months, #. Certain, but leaves resentment among those who p
features/district/DistrictDetailPanel.tsx:458  Retake by force — # days, #. Certain and fast, but the region seethes for years and world 
features/district/ZoneCard.tsx:34  , # days left
features/domestic/DomesticSection.tsx:58   # days
features/drawers/army.tsx:552  # mo
features/drawers/construction.tsx:75  # days left, #
features/drawers/nation.tsx:116  Balance / mo
features/drawers/nation.tsx:453  Fund the movement — support builds over months, and it irritates the metropole
features/drawers/nation.tsx:468  The vote is already scheduled — # days out
features/drawers/nation.tsx:470  Call the vote — it is held # days out; support on the day decides it
features/drawers/nation.tsx:607  Autarky: our factories run on home inputs only — no import shock, embargo or blockade reac
features/drawers/Weapons.tsx:45  Opened the campaign with #; #% of that is built back each month
features/drawers/Weapons.tsx:53  Our access takes # more days to rebuild
features/drawers/Weapons.tsx:57  : odds #%#. If it works the grid is dark for # days. #% it is traced to us and relations s
features/hud/DiplomaticPost.tsx:166  Days before this offer lapses. Letting it lapse is refusing it.
features/hud/SummitTab.tsx:86  held # days · 
features/hud/TopBar.tsx:82  #/mo
features/intel/CovertOps.tsx:44  # days left
features/intel/CovertOps.tsx:86  # Runs # days.
features/intel/CovertOps.tsx:102  not caught in its # days
features/map/FogLayer.tsx:40  Last seen day #
features/map/WorkMenu.tsx:71  Repair #, # days
features/state/AbroadTab.tsx:61  # + #/mo
features/state/DecisionsTab.tsx:30  # days left
features/state/StandingTab.tsx:91  # to #, # months ago. Instability #%.
features/stats/charts.tsx:51  Needs two months of history
features/stats/WarStats.tsx:95  one district, fought out day by day
features/stats/WarStats.tsx:104  Days dug in
features/theatre/demoMessages.ts:6  The bridges are surveyed and fuel is forward. I can begin within three days of your order.
features/theatre/demoMessages.ts:9  12 days to answer
features/theatre/demoMessages.ts:11  Their envoy expects an answer this month.
features/theatre/gameMessages.ts:58  # days to answer
features/units/GroupCard.tsx:35  The last arrives in about # days.
features/units/MinesSection.tsx:21  No money cost. An enemy ship inside the field loses #% a day; the field silts up by #% a d
features/units/UnitCard.tsx:71  Cut off # days
features/war/WarSection.tsx:17  Takes # days; done #.
features/war/WarSection.tsx:52  Slows the taking by about # days
```
