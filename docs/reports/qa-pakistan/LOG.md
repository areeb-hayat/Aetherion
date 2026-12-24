# QA log: Pakistan campaign (Daisy Doctrine 0.9.0, commit 8c30127)

## Where I am (update often)
- **Session started** 2026-12-24 15:04. App window maximised, 1536x794 CSS px, scale 1.25, RTX 5050 laptop.
- **Saves:** `.scratch/qa-pakistan/saves`. **Port** 9333 (reading only). Helper: `.scratch/qa-pakistan/q.sh "shot NAME" read`.
- **How I click:** computer use, full control, real cursor. Screenshot coords x 1.055 = CSS px (minus 23 px title bar).
- **PAUSED by the owner at turn 52** (24 Dec 2026 in the game, no orders given this turn). Kept by the autosave `week-...-00052.save` (menu > Load > "Where we left off, turn 52"). Named saves: "QA t8 before Afghanistan", "QA t28 Afghanistan beaten", "QA t44 before India".
- **State:** $4.11B, -$161M a turn, unrest 99, support 0 (foreign lies -76), 33 provinces in revolt, India holds Narowal, Kasur and Sialkot; peace with India signed on t51 ($86.08B over 10 years), in ratification ("ceasefire 96% sure").
- **Plan:** People > Security: look for a defence against foreign lies; survive the unrest; wait for the ratification and see whether the three provinces come back. Then economy, and see if Kashmir can be tried again. Bangladesh not begun. Afghanistan: coup runs to t54, truce to t79. Still to test: load a save, keyboard, camera, night, small window. Nuclear strike page seen (170 warheads), not used.

| # | Goal | State | Turn | Proof |
|---|---|---|---|---|
| 1 | Stabilise economy | was partly there (unrest 29 on t39), lost again by the war: unrest 99, support 0 | 52 | 50-support-zero |
| 2 | Build and sell jets | reached: 54 fighters, 72 helicopters, 4 ships signed | 7, 23 | 14-first-jets-sold |
| 3 | Self-sufficient | not started | | |
| 4 | Export-led, rich | not started | | |
| 5 | Punjab and Kashmir | tried, not reached: war t44-t51 with China, defeat at Amritsar, 0 provinces taken, 3 lost | 44-51 | 39-defeat-report, 45-india-offers-86-billion |
| 6 | Bangladesh | not started | | |
| 7 | Afghanistan, vassal | partly: beaten, 24 provinces annexed; the game closed the war before I could set vassal terms | 28 | 28-war-ended-by-itself |

## Findings as they happen
(kind: BUG / BAL / SPEED / HUD / CTRL / UI / GOOD)

| Turn | Kind | What I did | Expected | What happened | Shot |
|---|---|---|---|---|---|
| film | GOOD | Mouse click during the film | ends it | ends it, menu in under 4 s. Text says "Press any key" only, a click works too | 00-home |
| menu | UI | New game > More choices | box opens, rest stays usable | box covers the "Any other country" search field AND the last lines of the country card ("Very hard start. For those who know the game.") | 01-pick-country-overlap |
| menu | HUD | Look for Pakistan on the globe | name on it | no label on Pakistan until zoomed; clicking works and flies there | - |
| 1 | GOOD | Start | loads | playable in under 3 s; "One evening", Standard, goal Conquer | 02-turn1-oil |
| 1 | BAL/HUD | First help step: "More oil would sell well" | good first advice | we import 18 of 25 oil a turn, nothing to sell; the lit well costs $181.6M for +1 oil a turn, and lights the +1 place in the far corner, not the +3 one | 02-turn1-oil |
| 1 | BUG | Money card, "Where most is earned, a turn" | parts add up to income | Karachi $984.3M + Lahore 533 + Islamabad 221 + Faisalabad 220 + Swat 165 = $2.12B, but the country takes in $1.26B a turn. The list shows output (Karachi $51.18B a year / 52), not income | - |
| 1 | HUD | Debt > Rescue loan > Request | terms and a confirm before signing | signed by one click; only afterwards: 8 parts, welfare -15%, offices -8%, unrest +7 | - |
| 1 | BUG | Build > Being built, after ordering an oil field and projects | lists them | "Nothing under way" until the turn ends (recheck turn 2) | - |
| 1 | HUD | Projects list | locked ones look locked | "A chip industry" looks open; only a click says "Opens with the age of rivalry, in 78 turns" | - |
| 1 | BAL | Research | useful within a campaign (260 turns) | quickest 146 turns, bombers 679, hydrogen 873, stealth fighters 1455 turns. 53 points a year | 06-research-146-turns |
| 1 | UI | Build > pick building > zone list | free zones look clickable | upside down: "Already built on" rows are raised buttons, "free" rows are bare text | 05-zone-list-inverted |
| 1 | UI | Building tiles | text fits | "+4 electronics a turn" touches the tile's edges; University, School etc. say no effect at all | 04-tile-text-tight |
| 1 | CTRL | Build several in many cities | same tile same place | tiles are sorted anew per province; I ordered a Ranch instead of a City skyline (no confirm; undo exists) | - |
| 1 | CTRL | Clicks for one building | 3 | 4 per building: Build, tile, zone, and the list closes each time | - |
| 1 | HUD | Search "Rawalpindi" | the city | offers only East and South Rawalpindi (countryside); the city lies in Islamabad's province and cannot be found; map ends up with the province half under the control block | - |
| 1 | UI | Orders list | plain words | "Set this tax (Money)", "Request (Money)": button labels, not what was done; the list covers Search and the views | 07-orders-list |
| 1 | BUG | World > Countries list | each once | South Sudan and Western Sahara are listed twice (South Sudan known) | - |
| 1 | BUG? | Border dispute "3 prestige" | taken at once | bar still 34 right after; 31 after the next action | - |
| 2 | SPEED | End turn 1 | <1.5 s | 1.41 s, longest stop 68 ms, 254 MB heap | - |
| 2 | BAL/HUD | Unrest after 1 week | about +9 as announced (loan +7, tax) | 26 to 45 (+18) in one week, no notice says why; unrest card lists classes but no causes | - |
| 2 | HUD | Notice "Waiting for our answer: Afghanistan offers us a gift" | a button to answer | only "Dismiss" is offered; the text line itself is the link and does not look like one. 4 clicks to answer (icon, line, answer, Noted) | 08-letter-gift |
| 2 | HUD | Argentina offers 272 food a turn for $135M | says if we need it | "Accept" is the gold button, no word that our food is steady (6.1K, 0 a turn) | - |
| 2 | UI | Unrest card | main button visible | "Laws and calm" is cut off at the bottom (794 px high window); a click there hits the map | - |
| 2 | CTRL | Policy slider (welfare +1) | price and confirm like the tax slider in Money | acts at once when let go; no price (it cost $94.7M a turn); not counted as an order, so no undo | 09-policy-no-confirm |
| 2 | CTRL | Esc on a letter | closes the letter | closes the letter and the card behind it | - |
| 2 | BUG (major) | Build > Being built with 12 buildings and 2 projects running (province cards show them) | a list with turns left | "Nothing under way. To build, click one of our provinces" on turn 1 AND turn 2. Confirmed twice | 10-being-built-empty |
| 2 | HUD | Notice "Works finished: An industrial belt is forming" | a finished building | nothing was finished; news is in the wrong group and does not say where | - |
| 3 | HUD | Letter "The river is rising" | each choice shows what it costs, as the gift letter does | no consequences shown; hover on "Send the army to the dykes" says only "Sandbags all night."; it cost $94.1M. The gold (suggested) button is the risky "Watch the gauge" | - |
| 3 | BUG | Country > State | one story about the budget | "Each turn -$32.1M" in red beside "Budget in surplus by 0.1% of output... in the black" | 11-country-card |
| 3 | HUD | Growth "+11.9%" | explained and true | only "industrial belt +1.0" is given; yearly output fell the same week, $314.02B to $313.58B | 11-country-card |
| 3 | HUD | Police one step up (security $2.07B to $3.33B a year) | price on the step, money per turn moves | no price; "-$32.1M a turn" did not move | - |
| 3 | HUD | Trade > Ammunition | seller count is true | header "one big seller", Buy says "Nobody has any to sell right now" | - |
| 3 | BAL | Earnings of the same building in small and big cities | differ | same everywhere (airport about $2.4M a turn, skyline about $3M; pays back in about 55 turns) | - |
| 3 | UI | Move from map to a card | place tag goes away | tag keeps the last hovered place ("Kulgam, India") while another card is open | - |
| 3 | SPEED | End turn 2 to 3 | - | 1.47 s, longest stop 78 ms, 257 MB, no page errors | - |
| 4 | BUG | Hover tag of a place while the Trade panel is open | under the panel or gone | tag "West Kohlu" sits on top of the panel and hides the "Waiting. Buyers answer" line | - |
| 4 | HUD | Offer: US sells 315 food a turn for $158M | "45% over the market price" | no comparison shown; it is $501K a unit against $347K on the market, and Accept is the gold button | - |
| 4 | BAL | Sell 400 ammunition at +30% | a buyer, or a hint what sells | "Nobody wants it at this price"; each price step takes a full turn to learn | - |
| 4 | CTRL | Answer a letter | 2 clicks | 4: icon, line, choice, "Noted" on the result page; the next letter does not follow by itself | - |
| 4 | GOOD | China asks for a base | - | clear choice with price, length and risk beside each button; "ask for more" can fail | - |
| 4 | SPEED | End turn 3 to 4 | - | 1.48 s, 265 MB | - |
| 5 | BAL | 105 steel, 110 explosives, 81 aluminium, 31 rare materials on sale at standard price | industrial goods sell | buyers want 2 steel, 3 explosives, 9 aluminium each ($1.4M to $9M), but all 31 rare materials ($34.7M to $38.9M). The suggested amount (105) is far more than the world wants, and the panel never says how much it would take | - |
| 5 | HUD | After selling to every buyer | "all buyers served" | "Nobody wants it at this price. Ask less: -15%": wrong advice, they just bought | - |
| 5 | CTRL | Sell one post to 3 buyers | one click "sell to all" | 1 click per buyer; the list jumps up after each one, so the next click lands on another good | - |
| 5 | HUD | Sell suggestion for rare materials | - | gold (suggested) button is India, "Hostile", because it pays most; no warning about feeding an enemy | - |
| 5 | HUD | Letter "Who built the dykes?" > gold "Build new ones" | price before paying | no price on the button; the result page then says "Paid $315.3M" (18 turns of our whole budget balance). Same with every minister letter so far; foreign letters do show terms | - |
| 5 | HUD | Layers > Resources (also Terrain etc.) | a key for the colours | none: about 8 colours, nothing says which is wheat, iron or gas | - |
| 5 | BUG | Build panel, turn 5 | - | same screen says "Nothing under way" and, on End turn, "6 done next turn". Turn 1, 2, 3 and 5: every time | 12-nothing-under-way-6-done |
| 5 | HUD | Build > Stocks, oil and gas | shows what we make, burn and import | "0 a turn, Not running out" although we import 18 of 25 oil and 74 of 97 gas for about $100M a turn. Self-sufficiency cannot be read anywhere at a glance | - |
| 5 | NOTE | Correction | - | building earnings do differ: West Sheikhpura airport $548K a turn against $2.3M in Multan, Karachi, Lahore. Only the big cities are equal | - |
| 5 | BAL (major) | Goal "self-sufficient": wheat farm | farms can close the gap | we burn 759 food a turn and make 213; a wheat farm ($39.3M) adds +0.5. Closing 546 would take about 1,090 farms, $43B, more than there are wheat zones. Food imports cost $193M a turn, for ever. Source: a farm adds half of one province s wheat (src/config/buildings.ts RES-04) | - |
| 5 | UI | Plant card | - | "+$287Ka turn" (missing space) next to "+$821K/turn" and "-$533K/turn" (two ways to write the same thing) | - |
| 5 | HUD | Peshawar has had an aircraft plant since turn 1, resting | told on turn 1 | nothing says so; the first jets waited 5 turns until I opened the plant by chance. A "plants resting" notice would help | - |
| 5 | CTRL | Build list all greyed (Karachi, no zone left) | reason on the card | only a hover tip on each tile ("At most 1 here"); nothing says "no free zone" | - |
| 5 | CTRL | Search "Gujranwala" | province in the free part of the map | it lands half under the control block, India fills the view | - |
| 5 | GOOD | Projects panel | - | Fast, Cheap, Safe with price, turns and risk side by side, plus what happens if I say nothing. The best choice screen in the game; ministers' letters should copy it | - |
| 5 | HUD | Money per turn after ordering 36 jets ($80M a turn) and six buildings | the top figure moves at once | stays at -$17.7M until the next turn, then jumps to -$106.2M | - |
| 6 | SPEED | End turn 5 to 6 | - | 1.53 s, longest stop 58 ms, 287 MB | - |
| 6 | HUD | Click a coal zone > "Build here" | price and yield on the button | built at once for $130M; no price, no "+1 coal a turn", no turns. It is the fastest way to build (2 clicks) though: GOOD idea | - |
| 6 | CTRL | Manual: "Drag a box to pick several units" | drag picks | plain drag pans the map; the box needs Shift held (src/features/units/BoxSelect.tsx). The manual and the screen do not say so | - |
| 6 | GOOD | Group card: 11 brigades, name it, keep it | - | fast and clear: strength, slowest unit, raid, shell, fire bonus | - |
| 6 | CTRL | Pick a whole stack or several stacks | shown somewhere | Ctrl+click works and is the best tool in the game for armies, but no text on the screen says so; a plain click picks one of seven | - |
| 6 | HUD | Stack number "14" | 14 brigades | only 3 land brigades; aircraft, missiles and drones are counted too, so the map overstates the army four times | - |
| 6 | CTRL | Group picked, click a place that is not lit (one zone too far) | "too far / not ours", group stays picked | group is dropped without a word and a country card opens | - |
| 6 | HUD | Market > Sell rare materials after buying 138 | sell them | "Most: 9" of 147 held; no reason given | - |
| 6 | UI | Confirm box "11 units march to..." | readable | the hover tag of the place sits on top of it and hides the target name and the gold button. The mouse is always there, because that is where one clicks | 13-tag-covers-confirm |
| 6 | BAL | March 11 brigades from north Pakistan to Kurram | 2-4 weeks | "Arrives in 17 turns" (four months) for about 100-300 km on our own soil; no hint which brigade is the slow one | 13-tag-covers-confirm |
| 7 | GOOD | Country > Waiting, "Farmers ask for credit" | - | each choice with price and effect chips (-$314M, growth +0.4), days left, what happens if ignored. The letters with the same kind of question show none of this | - |
| 7 | GOOD | Build > Money > Treasury | - | one clear page: in, out, goods, debt, next turn | - |
| 7 | SPEED | End turn 6 to 7 | - | 1.50 s, longest stop 63 ms, 289 MB | - |
| 7 | BAL | Aluminium price | small weekly moves | up 157% in one week ($951K to $2.4M), no news item or reason; my standing offer followed the price and lost its buyers | - |
| 7 | BUG | Saudi Arabia | one word for how close we are | World > Countries says "Cordial", the deal desk says "neutral to us" | - |
| 7 | HUD | Deal desk: give Saudi Arabia a fighter squadron, "Let them name the price" | price, or the real reason | "No sum of money would settle this." Only after adding money by hand does it say: "must be close to us first: their regard for us is 22 of the 50 it takes" (that text is GOOD) | - |
| 7 | BAL | Diplomacy with Turkey | an envoy is cheap | "Send an envoy" $887.7M, gift $739.7M, improve relations $295.9M, cultural exchange $221.9M: more than a year of a city skyline, or 11 fighter jets, for one envoy | - |
| 7 | BAL (major) | Turkey: offer trade agreement, defence pact, alliance (three free clicks, same turn) | months of diplomacy, a chance of refusal | accepted at once each time: regard +38 to +54 to +73 to +100, "Allied", prestige 33 to 41. No price, no wait, no reaction from Russia. Beside it an envoy costs $888M | - |
| 7 | BAL (major) | China, same three free clicks | - | +36 to +100 in one turn, alliance; prestige 41 to 49. Two great allies in one turn on turn 7 | - |
| 7 | CTRL | "Worth doing now" row on a country card | same act in the same place, a confirm for big sums | the three acts reorder after each click; my next click paid $295.9M for "Improve relations" (+6 regard) with no confirm. Undo exists | - |
| 7 | BUG (major, exploit) | Improve relations with Saudi Arabia ($295.9M), then Undo | money back AND regard back | money comes back ($13.90B to $14.20B), regard stays: +38 to +44, and again +44 to +46 the second time. Free regard. Reproduced 2 of 2. Likely src/store/undo.ts: it keeps references and relies on "no store changes its state in place", which the relations store seems to break | - |
| 7 | HUD | Offer a defence pact (Saudi Arabia, +46) | the chance, or what they need, before asking | nothing; "They decline" and -8 regard, written at the top of the card, out of sight because the button is further down | - |
| 7 | BAL (major) | Goal "sell jets": Turkey (ally) names its price for a squadron of 18 multirole fighters | above the build cost | $770M; our plant pays $80M a jet, $1.44B a squadron. Making jets for export loses 47%. Selling old squadrons is free money. The deal screen itself is GOOD: value in their eyes, closeness, mood | 14-first-jets-sold |
| 7 | BAL | Deal desk, China: one armoured brigade | one price both ways, give or take | China asks $6.01B for one of its own, pays $543M for one of ours; 90 new tanks on the same list are $1.08B | - |
| 7 | GOOD | Deal desk | - | loans (China $12.71B at 6.6%, Turkey $4.61B at 6%), base leases, joint research, arms built to order, with "in their eyes", closeness, mood and "they would sign if we add": deep and readable | - |
| 7 | UI | Deal desk "Add..." | grouped, readable | one native drop-down of up to 45 long lines, no groups, no search, unlike anything else in the game | - |
| 7 | CTRL | War > Recruit > Quetta (1 free) | the list of brigades | opens the province card; Recruit must be clicked again, then scrolled past 11 greyed aircraft to reach the army (5 steps for one brigade) | - |
| 7 | BAL | Rifle brigade | - | $1.46B and 2 turns; same price as 18 fighters. All of Pakistan has room for 5 more brigades | - |
| 8 | BAL (major) | Country > Winning on turn 8 of 260 | nobody near a win | United States: 80% of a diplomacy win, 57% of an economy win (Russia 25%, China 15%, we 3%). News: "United States is close to winning by friendship". The end can come before a new player has built anything | - |
| 8 | SPEED | End turn 7 to 8 | - | 1.52 s, longest stop 58 ms, 269 MB | - |
| 8 | GOOD | Declare war on Afghanistan | asked twice, costs shown | box names the reason, 14 prestige, 2 stability for 26 turns, "No country is bound to help it", "A war ends only by talks" | 16-declare-war |
| 7 | GOOD | Marching confirm box, saved groups, standing orders | - | the confirm box saved a mistaken order; groups can be named; deal desk gives the exact reason for a no | - |
| 7 | HUD | Market, Sell | why I cannot sell what I hold | "Most" counts only our own output; goods bought cannot be resold, never explained | - |
| 7 | UI | Market, "Show all 60" sellers | a long list | an inner list 4 rows high, 60 rows to scroll; prices rounded to $1.0M/$1.1M so sellers look the same | - |
| 7 | BAL | Food offers by letter | worth reading | USA, Kazakhstan, Canada, Argentina, Colombia all 25 to 45% over the market price ($347K); one or two nearly every turn: spam | - |
| 7 | HUD | Opening Build, War or World | map colours stay as chosen | the colouring picked in Layers is changed without a word | - |
| 7 | CTRL | Search a country, Enter | the map flies there | the card opens, the map stays where it was (a province search does fly) | - |
| 8 | BUG (minor) | Deals, China, We give 75 ammunition (or 9 rare materials) a turn for 52 turns, "Let them name the price" | "They do not want this" | "No sum of money would settle this." although we are the ones giving; nothing says why. src/features/trade/NewDeal.tsx:85, one text for every no | - |
| 8 | BAL (major) | Aluminium price | small moves | +157% one week, -61% the next, $951K; 44 sellers, buyers want 1 unit each. Ammunition (1,124 held, +75 a turn, $1.2M): "one big seller", nobody buys, ever. Goods exports cannot carry an economy | - |
| 8 | GOOD | Save game | - | named save with a picture of the map, saves in 2 s, autosave each turn | - |
| 8 | HUD | World > Trade > Arms > "Copy it" (bottom of a very long page) | price, time, risk | none shown; it is free and starts at once. The page is titled Arms but only buys; one grey line says "A unit is put up for sale on its own card. Orders for what our plants make come in under Offers" | 17-copy-it-no-price |
| 8 | HUD (major) | Build panel (bottom left) | start buildings here | it only lists works under way and projects; nothing can be started from it. Each building is: search city, Build, tile, zone = 5 clicks, no way to repeat it in the next city | - |
| 8 | CTRL | Building | big sums ask first | an $809M refinery was bought by one wrong click, no confirm; marching a unit does ask. Tiles move after each building, so the same spot is another building next time. Undo does repair it | - |
| 8 | UI | Zone list, Quetta, skyline | readable rows | the long reason squeezes the zone name to "m..." ("m... City skyline cannot be built on mountains") | - |
| 10 | HUD | "The week" box with two things to decide | answer both | the box is gone after the first button; the second one must be found through the notice icons | - |
| 10 | BUG (minor) | Letter "Minister of Finance: A paper with two signatures missing" | signed by the Minister of Finance | signed Kamran Bilal Awan, Minister of the Interior and Police (same on turns 8 and 9: every "Minister of Finance:" letter comes from the police minister). The effects of the choices are shown under Country > Waiting but not in the letter | 18-wrong-minister |
| 10 | GOOD | Declared war on Afghanistan, attacked Bihsud and Goshta | - | the attack box says odds, losses on both sides ("we may lose about 5%, they about 65%"), turns and ammunition; the map turns the enemy red | 19-attack-box |
| 10 | CTRL | Attack from Mohmand | see which district I aim at | five separate lit patches are all one district (Goshta); I had to click and cancel four times to learn that. Light up a district as one shape with its name | - |
| 10 | BUG (major) | 11th Infantry, Kurram to Azra | box and card agree | the attack box says "One brigade should take it in about 2 turns"; once confirmed the card says "Marching to Azra: 5 turns left". The box leaves out the march (the tank box did say "arrive together in 2 turns") | - |
| 10 | GOOD / HUD (major) | War > Wars > Fronts | - | a general can run a whole front (Hold the line, Push forward, Take a place). This is the best tool in the war, and nothing pointed me to it when war began: I first gave 10 single orders, 3 clicks each. Offer it right after "Declare war", and on the front bar on the map | - |
| 10 | GOOD | Zoomed out during war | - | one bar per front ("22 against ?"), a click flies there | - |
| 10 | UI (cosmetic) | Place names | - | "North South Waziristan", "Northwest Chagai 3", "Northeast Chagai 2" | - |
| 10 | GOOD | Peace table | - | has "become our vassal", reparations, new border, smaller army, change of government, and "China: It would fight beside us" with ask to join. Rich. The boxes are tiny bare checkboxes in a crowded card, unlike the rest of the game | - |
| 11 | HUD | Revolt in Kharan: letter, Show on map | the way to answer it | the letter says "Fight them, or calm the people" but has only "Show on map" and "Noted"; the province card opens with the revolt hidden in a folded "Stability" row; there: Fight the rebels, $147.1M, 7 turns. 4 clicks | - |
| 12 | BUG (major) | Attack on Chahar Burjak, ordered turn 10 | the forecast holds, or says what is unknown | box: "Good odds. We may lose about 5%, they about 55%. Facing no brigade". Report on turn 12: Afghanistan had 2 infantry brigades, odds 1.3 to 1 against us, we lost 1,789 men. Two brigades came while we marched 3 turns; the box never says the forecast may change, or that what we see is only 70% | 21-defeat-report |
| 12 | BUG (minor) | Same report, "Why" | clear | "we had the greater numbers, though the odds were against us": two sentences that fight each other (1 brigade against 2) | 21-defeat-report |
| 12 | GOOD | Battle report | - | before, what happened, losses by unit, prisoners, civilians, ground, why: the best page in the game | 21-defeat-report |
| 14 | BUG (major) | Country > State | a growth figure that can be explained | "Growth a year 27.4%", the causes listed under it add up to about +4 points. Output did go $318.96B (turn 8) to $335.97B (turn 14), +5.3% in 6 weeks: the economy grows several times too fast, or the figure hides its main cause | 22-growth-27 |
| 14 | BUG (minor) | Extra goals | possible inside the campaign | "Grow the economy by a quarter: 405 turns left", "Modernise: 610 turns left"; the campaign has 246 turns left. "Grow by a quarter" shows 0% although output is up 5% | 22-growth-27 |
| 14 | UI (minor) | Output a person | $1.5K | "$1K" (rounded so hard it says little) | 22-growth-27 |
| 14 | HUD | Money went from $11.87B to $13.68B between turns 13 and 14 while the bar says -$142M a turn | the reason | nothing says where +$1.8B came from (perhaps loot or an extra goal) | - |
| 14 | GOOD | Peace table | - | each tick says at once "They would refuse this" / "They would sign this" | - |
| 14 | BAL | Great granaries, $269M | - | +2,300 food at once; the market price of that is about $800M | - |
| 16 | HUD | Map while a general pushes a front | readable | every march is a thick white arrow across the country, 15 or more at once, all the time; the map drowns in them | 23-march-arrows |
| 16 | BUG / BAL (major) | Front order "Push forward" against Afghanistan | uses the troops of that front | the general calls units from everywhere, also from Multan, Karachi and the northern garrisons, while the notice says India is massing forces (82%). No choice of which units he may use | 23-march-arrows |
| 16 | BAL | Revolts | rare at support 94 | six revolts in six weeks (Kharan 2, Kharan 3, Waziristan, Diamer, Hunza, Shigar) with support 81 to 94 and unrest 47; 6 months of peace had none. No text says why these places rose | - |
| 15 | GOOD | Budget | goal 1 | first week in the black: +$16.9M a turn, after taxes +2 and welfare +2 | - |
| 17 | BUG (minor) | Event "Shots on the frontier" | with a rival | it is China, our full ally at +100, "Answer in kind: grounds for war". The event does not look at alliances | - |
| 19 | GOOD | War > Wars > Taken land | - | lists each province taken with its anger, and "Out of our hands": which of ours the rebels hold | - |
| 19 | HUD (major) | 9 provinces held by rebels | one button for all | each needs: find it, open the card, open Stability, Fight; no "fight all" and no notice of the total. After a few weeks "Northeast Kharan 3 now runs itself" | - |
| 19 | BUG (minor) | "Fight the rebels" on a province | plain words | the running work is called "Counter-Insurgency 7 turns left" and "Reintegration Referendum": jargon, not the words on the button | - |
| 19 | NOTE | Province that broke away | - | three clear ways back: let them vote ($36.7M, 13 turns, 18% to return), talk them back ($293.9M, 35 turns, certain), take it by force ($183.7M, 18 turns, certain). My click aimed at "Fight the rebels" hit "Let them vote" (18%) in East Hunza, because that button sits in the same place once the province has broken away | - |
| 20 | HUD (major) | Peace table: "become our vassal" at "ahead by 87" | told what is missing | only "They would refuse this", later "Close: they would answer with less". "Ahead by 87" sounds like total victory, yet a vassal costs 60 points of a hidden sum (config/diplomacyDictionary.ts TABLE, sim/peaceTerms.ts). Show the price of each term and what we have to spend | - |
| 21 | BAL (major) | General ordered to take Kabul, 5 turns | he takes it | no gain in 3 weeks. He sends worn brigades (strength 34 to 35) from Kabul to Chaman, "13 turns left", and others the other way | - |
| 21 | BUG (minor) | Unit card, supply 100 | a good colour | the supply bar is red when full (100) and when low (56) | - |
| 21 | BUG (minor) | Kabul card, "Attack with all 3" | the troops standing next to Kabul | offers only three idle ones 5 to 13 turns away ("Hopeless"); the ten brigades beside Kabul are not listed since they already have an order | - |
| 19 | BUG (minor) | "What our people want" | - | the same three wishes come back again and again (markets, police stations, homes), each "0 of 2", whatever the state of the country | - |
| 23 | HUD (major) | "2 countries want our aluminium" letter, every week since turn 7 | worth a letter | the buyers want 9 and 3 units: $9.1M and $2.9M in an economy of $336B. Four clicks for 0.003% of output, every week, always at the top of the notices | - |
| 23 | BUG (minor) | "The treasury grew +$1.78B" (also turn 14, +$1.8B) while the bar says −$50M a turn | says from what | no reason given | - |
| 23 | HUD | Oil: we burn 45 and make 7, automatic buying is on | keeps the stock level | it buys up to +15% only and the stock still falls 19 a week; the choice "up to +50%" is per good, below the fold, and nothing says the setting is too low | - |
| 23 | GOAL 2 | Arms exports signed | - | Turkey: 72 attack helicopters built new at $43.2M each ($3.1B); China: 4 amphibious assault ships at $1.94B each and 18 coastal launchers ($7.9B); China: 36 fighters out of our ranks for $1.03B | 24-helicopter-export |
| 23 | HUD (major) | Selling arms "built new" | what it costs us to build, when we get the money | the deal shows the price, not our cost, so nobody can tell profit from loss. "The last in 21 turns" is only in the drop-down line, and gone once it is picked | 24-helicopter-export |
| 23 | HUD (major) | Trade > Arms tab | sell arms here too | this tab only buys. Selling is hidden in Deals > New deal > We give > Add..., as line 5 of a 17-line drop-down | - |
| 23 | MISSING (major) | Build new fighters for a buyer | the game's owner wants to sell jets | "built new" offers helicopters, ships and launchers, never fighters; jets can only be sold out of our own ranks. No reason is given | - |
| 23 | BAL (major) | Price of a fighter | roughly the same both ways | China asks $123.7M for one, pays $28.7M for ours (36 for $1.03B); Turkey $119.6M against $42.8M | - |
| 23 | GOOD | Deal desk "They would sign this instead: at $43.2M each" | - | one click to a price they take | - |
| 24 | BUG (MAJOR, confirmed) | "The week" box: "3 battles ended: 3 won, 0 lost" | the truth | that week's reports: 1 victory, 2 defeats. Every week of the war said "0 lost"; the reports list 6 victories and 18 defeats. Cause: src/store/weekCard.ts:49 counts a battle as lost only if its headline has lost/lose/fell, but headlines say "Defeat at ..." | 25-reports-vs-week |
| 24 | BUG (MAJOR, confirmed) | General on Push forward, "Attacks where the odds are good" | learns, or stops | attacked Chahar Burjak 12 times in 12 weeks and lost each time | 25-reports-vs-week |
| 24 | BUG (major) | Peace table: "We are ahead by 89", "War score: ours 69, theirs 54" | one number | lead is 15 by the second line, 89 by the first. The bar (ui/kit/pictures.tsx:87) is another sum than the one the peace table uses (sim/peaceTerms.ts lostBy). A vassal deal that was close on turn 20 is out of reach on turn 24 while the bar never moved | - |
| 25 | CONTROL (major) | Ctrl+click units to group them, zoomed in (units drawn as pieces) | adds the unit | it replaces the selection; Ctrl works only on the flat markers seen from further out (features/war/WarMap.tsx:121). The closest view, where one fights, can only move one unit at a time | - |
| 25 | CONTROL (major) | Clicked a unit | the map stays | the camera glides to it, so the next click, aimed at what was there a second ago, lands on something else | - |
| 25 | BUG (minor) | Zoomed out from the closest view | flat markers only | dark 3D pieces stay on the map among the markers, away from the units they belong to | 26-pieces-over-markers |
| 25 | CONTROL (minor) | Mouse wheel down (2 and 3 notches) from the closest view | zooms out | nothing happened, twice; the minus button worked, and then 5 notches worked | - |
| 25 | GOOD | Group of 4 brigades at Kabul | - | "Good odds. We may lose about 10%, they about 45%. 4 brigades should take it in about 3 turns. They arrive together in 5 turns": exactly what a player needs. For one brigade: "Too few: they will be thrown back. Bring more or soften it up with strikes first" | - |
| 25 | BUG (major) | Trade > Deals right after signing three arms contracts worth $11B | they are listed with what is delivered and paid | "No deals yet." | - |
| 25 | BAL (major) | Trade offers from others and "Suggest one" | better than the open market, or no offer | Australia offers 79 gas and coal for $146M a turn; the deal desk gets the same from Australia for $128M; the open market sold us 76 for $100.5M this very turn. Every offer so far was dearer than the market | - |
| 25 | HUD (major) | Market: "Each turn, buy what we are short of, up to: Off, Standard, +15%, +30%, +50%" | an amount | it is the highest PRICE we accept, not said anywhere; I read it as an amount and set it wrong twice (this corrects the note on turn 23). At +50% it still buys only about half of what we lack (we burn 45, make 7, stock −19 a week) while Iran alone has 63 on sale at the normal price | - |
| 25 | BUG (minor) | Deal desk: 45 oil a turn from Iran, 52 turns, "Let them name the price" | a price or a reason | "No sum of money would settle this." No reason. Saudi Arabia asks $100M (market: $72M) and the term jumped from 13 to 26 turns by itself | - |
| 26 | BUG (MAJOR, confirmed) | Defeat at Kabul, 20 June, ordered by the general ("Attacks where the odds are good") | no attack at bad odds | "We attacked with one infantry brigade under Ejaz Usman Memon. The odds were 15 to 1 against us." 2,213 dead against 19. After "Take command back" his old orders still run | 27-15-to-1 |
| 26 | BAL (major) | Air strike on Kabul, one full strike squadron (18 jets) | hurts | "About 2% of what stands there would be hit". The attack box advises "soften it up with strikes first", but all six squadrons together would do about 12%, 3 clicks each, each turn | - |
| 26 | HUD (major) | 6 strike squadrons, 13 fighter squadrons and 38 missile batteries, 100% strong after 16 weeks of war | told that they stand idle; the general uses them | nothing said so; the battle report only says "Nobody held the sky" | - |
| 26 | UI (minor) | Unit card of an aircraft | a distance | "Reach: 355 provinces", "Works and installations" | - |
| 26 | BAL / HUD (major) | "Fight the rebels", East Jamshoro, $163.4M, 7 turns | the button says what it will do | rebel hold fell from 84 to 75 only; the notice said "The fighting in East Jamshoro is over", as if won. Full price to do it again. 10 provinces are lost by now, one new each week | - |
| 26 | HUD (major) | Why do provinces revolt? | the province card or the notice says so | nowhere. The source says war weariness adds up to 22 points of unrest and a revolt starts at 72 (config/autonomy.ts): a player should read "because of the war" | - |
| 28 | BUG / BAL (MAJOR, confirmed) | War on Afghanistan, week 18: four brigades on the way to Kabul with "good odds", ahead by 99 | I decide when and how it ends; at least a question | the war ended by itself: "The front reached its limit. Afghanistan accepts terms and pays $1.71B. 24 provinces pass to Pakistan". No warning, no choice of terms, no vassal; Kabul was never reached. The Wars card says "The war goes on until terms are signed" | 28-war-ended-by-itself |
| 28 | GOAL 7 | Afghanistan | - | beaten, 24 provinces annexed (people +5.6M), prestige +13, support −11; the rest with Kabul stays free | 28-war-ended-by-itself |
| 28 | HUD (major) | Demand "become our vassal" (country card > Force and below > "Where we stand", folded, 3 screens down) | findable; adds up | no hint anywhere that ultimatums are there. It says "They will refuse (0%)" over +33 −30 +19 +18, which adds up to +40: only the four largest reasons are shown and not the score needed (StatecraftSection.tsx:26 slices to 4) | 29-vassal-ultimatum |
| 28 | HUD (major) | Declare war on India, the question before it begins | tells me both sides have nuclear weapons, their army against ours, whether our allies join | one line: reason, 25 prestige, 13 stability, "No country is bound to help it · A war ends only by talks". Nothing about India's nuclear weapons or army, nor that China and Turkey may join us | 30-war-on-india-box |
| 28 | BUG (text) | Same box: "A war ends only by talks" | true | false: the war on Afghanistan ended two weeks ago by itself | 30-war-on-india-box |
| 28 | BUG (text) | War question against country card, India | agree | box: "No country is bound to help it"; card > Where we stand: "1 of their allies or pact partners may join them" | 30-war-on-india-box |
| 28 | CTRL (minor) | War > Recruit > Army bases > Sukkur "1 free" | the list of units to recruit | opens the plain province card at its first page; Recruit must be pressed a second time, per base | - |
| 28 | GOOD | Forces > Strength | - | says where we stand: number 24 in the world with 204, India number 4 with 1,787, China 5,314. That is the number the war question should show | - |
| 28 | UI (minor) | China's card, our full ally | makes sense | offers "a non-aggression pact" to a country we already have an alliance and a defence pact with | - |
| 28 | BAL (minor) | China's card > Attack without a warning, greyed | nobody backs that | "Parliament would not carry a regional war: 73% back it and it needs 75%": 73% would back a war on our own ally China | - |
| 28 | BAL (MAJOR) | China's card > "Ask for help", marked "Free" | a small loan or aid when in trouble | $11.4B at once ($15.71B to $27.12B), for −3 regard and −2 prestige: more than all our arms sales so far, nine weeks of the state's whole income, while we were rich. The button does not say what is asked for or what it costs | 31-ask-for-help-11-billion |
| 28 | BAL (MAJOR, cause) | "Ask for help" | tied to our need | source: allowed whenever 3 provinces are in revolt or food is short, sum = a share of THEIR output, every 26 turns per friend (store/statecraft.ts:157, 171). So it pays to keep 3 provinces in revolt for ever | 31-ask-for-help-11-billion |
| 28 | GOOD | Group "Kabul" (11 units) > minimap > click near Lahore | - | one box: "11 units march to Sheikhu Pura, arrives in 16 turns", Confirm. 5 clicks for 11 units | - |
| 28 | BAL | same | weeks, not months | 16 weeks for about 400 km inside our own country, and the whole group walks at infantry pace; no "by rail" choice | - |
| 28 | UI (minor) | "Click a lit place to send them" | places light up | nothing on the map looks lit | - |
| 28 | BUG (minor, confirmed) | Top bar money card against Money > Treasury | same names | the same −$160.0M a turn is "Making arms" on the card and "Debt paid back" on the page | - |
| 28 | HUD | Map in Money view | - | income chips on cities (Jhang $44.5M, Multan $149.2M): GOOD, clear | - |
| 28 | HUD (major) | Money > Debt > World lending fund $5.84B > Settle | ends the rescue loan and its terms (unrest +7) | money taken by one click, no question; "Rescue loan running 3/8, welfare −15%, unrest +7" stays. The row does not say they are two things. Undone | - |
| 28 | BUG? (HUD major) | Money > Debt > Loans from other countries > Turkey > Borrow | money or a reason | nothing visible, order counted; only at the very bottom of the scrolled card, in small red: "Turkey is still thinking about our last offer". China's button paid $30.45B at once | - |
| 28 | HUD | Debt > Buy back | how much, what it saves | one click takes $8.39B (5% of the debt) with no amount on the button; next line moves, so a second click at the same height can hit "Settle" of another loan: I paid $5.84B by mistake twice | - |
| 28 | BUG (minor) | Debt > "We owe $167.63B, 45% of a year of output" after borrowing $30.45B from China | $198B | still $167.63B; loans from countries and the fund are not in the total | - |
| 28 | BAL | Lender rates | - | China lends $30.45B (its card says up to 208 turns) at 7.8% to a country with 9% debt and a rescue loan: borrow and buy back is free money, about $0.36B a year | - |
| 28 | UI (minor) | Orders list | what was done | "$105.2M (Afghanistan)" for a coup, "Borrow (Money)" twice; list cut at the bottom by the control block at 8 rows | - |
| 28 | BAL (major) | Build > Projects, with $34B in hand | money can be used | only 2 projects at once and one building per zone: money has no use beyond that; the whole "progress" victory (3 great works) costs only about $0.5B a stage each | - |
| 28 | HUD | Click a project near the bottom of the list | its pace choices in view | they open below the edge of the card, nothing seems to happen; scroll needed | - |
| 28 | HUD | Money > tax slider to +1 | what it does to unrest and support, in numbers | money exact (−$171.3M a turn), people only "Lower taxes please those who pay them" | - |
| 30 | GOAL 1 | Buy back debt six times (borrowed at 6.8 and 7.8%) | - | debt $167.6B to $123.2B (45% to 33% of output), credit B to BB, interest 9.0% to 6.5%, weekly balance −$117M to +$13M with $22.9B in hand | - |
| 30 | SPEED | turns 28, 29 | - | 1441 and 1425 ms, longest stop 297 ms, heap 290 to 334 MB | - |
| 31 | GOAL 1 | Settle the fund's loan, then "Walk away" from the rescue loan | - | unrest 47 to 29 in one week (label said +7, effect −18); balance −$114M (welfare back). The cost of walking away stands only in the hover text | - |
| 31 | HUD (major) | Finding what drives unrest | the unrest card says "rescue loan +18" | had to be guessed; for 30 turns nothing linked revolts to the loan | - |
| 34 | HUD | Notice "United States is close to winning by wealth" | near the end | Winning page says 60% of the way ($32.09T needed). A false alarm that scares; diplomacy (81%) gives no notice | 32-us-close-to-winning-t34 |
| 34 | BAL | Winning > Conquest after taking 24 provinces and 5.6M people | some progress | "0.0% of the world taken, 3.0% needed". Rounds to nothing, so a won war feels worthless | 32-us-close-to-winning-t34 |
| 32-34 | BAL (major) | Taken Afghan land | - | a revolt almost every week in it (Spira, Khost, Shorabak, Dila), one notice each | - |
| 32 | SPEED | turns 31 to 33 | - | 1546, 1480, 1429 ms, longest stop 65 ms, heap 288 to 336 MB | - |
| 36 | BUG (minor) | Oil warning | one number | week box: "Oil is running out, 2 turns left"; notice beside it: "Oil runs out in 4 turns" (stock 36, −18 a turn, so 2 is right; the notice is from an earlier turn and is not refreshed) | - |
| 35-36 | SPEED | turns 34, 35 | - | 1543, 1418 ms, longest stop 74 ms, heap 364 to 395 MB (rising) | - |
| 36 | BUG (HUD major, confirmed 3 of 3) | Trade > Deals > New deal > we get 18 oil from Russia (also Saudi Arabia) > "Let them name the price" | a price, or the true reason | "No sum of money would settle this." The true reason shows only after you add money by hand: "it must be friendly with us first: their regard for us is −25 of the 30 it takes" (NewDeal.tsx:85 throws the reason away) | 33-no-sum-of-money |
| 36 | CTRL | New deal: change the country | keeps the goods I typed | empties the whole deal; must be typed again for each country tried | - |
| 36 | BAL | Standing oil deal | possible with money | not one oil seller likes us enough (30 needed), though all of them sell on the market the same day; so 3 clicks and a screen every 3 weeks for the whole campaign | - |
| 39 | BAL (MAJOR) | Holding the 24 Afghan provinces | hold them with troops, police or home rule for the whole lot | one or two a week revolt and a few weeks later "now runs itself" (Spira, Khost, Shorabak, Dila, Wor Mayi, Qarghayi, Jalrez …). Each needs its own card, 3 or 4 clicks and about $170M; no order for all of them. The conquest melts away in about half a year | - |
| 36-39 | GOOD | The refugee story (bridge, snow, second town) | - | a chain of four letters that remembers my answers; clear prices; the best writing in the game | - |
| 37-39 | SPEED | turns 36 to 38 | - | 1634, 1472, 1439 ms, longest stop 83 ms, heap 311 to 374 MB | - |
| 39 | BUG (text, minor) | Letter "United Arab Emirates wants to be on better terms" | one rule | two lines on the same letter: "If we say nothing we have accepted." and "No answer counts as a no." | - |
| 39 | HUD | Warnings list | those near us | "Armenia is massing forces", "Albania is massing forces, certain, 89%": countries with no border or quarrel with us, told by the same man, with the same three buttons | - |
| 44 | HUD (major) | War declared on India, a nuclear power | a moment: a picture, their answer, who joins | nothing: the card scrolls, support falls 82 to 68, prestige 75 to 50; no notice, no letter until the next turn | - |
| 44 | HUD (MAJOR) | Call our allies into the war | War page > Allies, or at least offered when war starts | "Call on a friend" is hidden inside "Peace table", at the bottom, as small underlined words | 34-call-allies-in-peace-table |
| 44 | BAL | Both full allies (China 72, Turkey 76) asked against India | China, at odds with India, joins | "It would send supplies, not soldiers." No word on what it would take (source: regard and trust, statecraft.ts:619) | 34-call-allies-in-peace-table |
| 44 | GOOD / BAL | China: improve relations, summit, culture, gift, envoy, intelligence in one turn ($3.8B) | - | regard 54 to 69; answer turns into "It would fight beside us", and China joins with one click. A real way in, but nothing in the game tells you this is what it takes, and it all works in one turn | 35-china-joins |
| 44 | UI (minor) | "We attacked India, 1 turn ago" | "this turn" | shown in the same turn as the declaration | - |
| 40-44 | SPEED | End turn | - | t40 1571, t41 1633, t42 1443, t43 1441, t44 1413 ms; longest stop 83 ms; heap 312-331 MB | - |
| 44 | CTRL (major) | Send 6 border brigades (3 stacks) to one target | pick them all, click once | Shift+click on a second stack replaces the selection; with the pager it is next, target, Confirm for each brigade: 18 clicks. A saved group waits for its slowest member (7 turns) | 36-attack-amritsar |
| 45 | BUG (minor) | Answer a letter with the mouse, then press Escape | the letter closes | nothing the first time, closes on the second press (2 of 2: "A foreign firm", "India proposes a ceasefire"). Likely focus falls off the button that disappeared | - |
| 45 | BAL (major) | India, 1 week into the war, 2nd largest army nearby | fights, or threatens | "They have had enough of this war": offers a ceasefire with 0 land lost | 37-week-after-war-on-india |
| 45 | GOOD | World answers the war | - | "World war proximity has reached 106", a coalition, sanctions (South Africa), Swedish parts embargo, cruise missiles on our brigades | 37-week-after-war-on-india |
| 45 | HUD | "World war proximity has reached 106" | 106 of what, and what happens | no scale, no "Open" button that explains it | 37-week-after-war-on-india |
| 45 | UI (minor) | Letter "Deal with Brazil ends in 2 turns" | what the deal is (food, how much, price) | an empty letter with Renew / Noted; after Renew: "Brazil wants a better price now: ask for a new deal", with no button that opens that deal | - |
| 45 | UI (minor) | Market: buy, then click the next seller | the row I aimed at | "Bought 23 materials" line disappears on the click, the page moves up, the click lands on another country and the Buy click on nothing | - |
| 45 | GOOD / BAL | Attack India without cause | a price | 17 countries (US, Ukraine, Taiwan, Vietnam, Sweden, Serbia, Somalia...) sanction us in the same week, "The Security Council meets in emergency session". Strong and clear, though 17 lines in a list you must unfold | - |
| 46 | BUG (MAJOR) | Six brigades sent into Amritsar, each box: "Good odds. We may lose about 5% of what we send, they about 65%. Facing no brigade. One brigade should take it in about 3 turns" | a win, or a warning that fresh troops may arrive | defeat in 2 turns: 3 Indian brigades moved in, "The odds were 1.5 to 1 against us", we lost 11,608 soldiers and 243 tanks, they 1,164 and 17. The box never says that it does not count troops next door, or enemy air | 36-attack-amritsar, 38-defeat-at-amritsar, 39-defeat-report |
| 46 | GOOD | Battle report | - | before / what happened / losses by unit, plain words; weather and air named as causes | 39-defeat-report |
| 46 | LOGIC (minor) | Ground at Amritsar | one word | attack box and province card say "Steppe", report says "Urban ground" | 39-defeat-report |
| 46 | SPEED | End turn | - | t45 1837 (all-new war), t46 1645 ms, stops 81-99 ms, heap 345 MB | - |
| 46 | GOOD | Zoom out in a war | - | each front shows a plate with our and their brigades (15 v 6+ in Kashmir, 14+ in Punjab, China 0 v 8+). The best war picture in the game | 40-front-plates-good |
| 46 | CTRL (MAJOR) | Put 16 fighter squadrons on patrol over one battle | choose all, one order | one at a time: War > Forces > Air > type > squadron > Patrol > move the map back > target = about 6 clicks each, ~100 in all. Ctrl+click in the list and double-click on the 3D piece do not gather them; a patrol is not counted as an order | - |
| 46 | CTRL (MAJOR) | Double-click a unit token (far war view) | - | picks ALL units of that type (19 infantry): the best control in the game and nothing says it exists. On the near view's 3D pieces it does not work, there it steps through the stack | 41-double-click-picks-all-infantry |
| 46 | CTRL (major) | Ctrl+click a token that shows "5" | adds the 5 | adds only the top unit of the stack | - |
| 46 | BAL (MAJOR) | March the infantry from the Afghan border to Kashmir | a few weeks | "Arrives in 30 turns" (7 months). A war is over before the army has crossed its own country; no rail or airlift offered in the box | 41-double-click-picks-all-infantry |
| 46 | HUD (good) | War > Recruit > Call-up | - | call-up, war factories, what we tell the people: clear, with what each does | - |
| 47 | HUD (MAJOR) | War > Forces > Orders: "Say how many to keep" | on the Trade or Stocks page, or offered in the "Oil runs out" letter | keeps oil, materials, food... above a level by itself. I bought oil by hand 14 times in 46 turns before finding it, hidden in the army pages under the word "Orders" (the other "orders" button lists this turn's orders) | - |
| 47 | BAL | War on India, turn 3 | - | India takes Narowal and 2 parts of our Kashmir; it had offered peace 2 weeks before | - |
| 47 | SPEED | End turn 46-47 | - | t47 1516 ms, longest stop 367 ms (highest so far), heap 335 MB | - |
| 48 | BUG (major) | Click the support figure (thumbs up, 51) | a map of support | the map labels put a thumbs-up on 78-99 in the rebel provinces, and "Where it is worst: Northeast Kharan 3, 99, Spira 93": the figure is unrest (or anger), the sign says support | 50-support-zero |
| 48 | BUG (minor) | Wars page | one truth | big text "They are ahead by 26", small text "War score: ours 24, theirs 26" (ahead by 2) | - |
| 48 | GOOD | Support page | - | twelve named causes with bars (government +64, rebels -15, sanctions -10...) | 50-support-zero |
| 48 | BUG (MAJOR) | War > Wars > Battles with China on our side | "China attacks Dibang Valley" | "Dibang Valley: We defend against China", "Zhadaxian: We defend against India" (a Chinese county). The list says "we" for whoever is there and names our ally as the enemy | 43-we-defend-against-china |
| 48 | GOOD | Battle page (War > Battles > a battle) | - | both sides, who is coming and when, one-click "Send 2nd Mechanised Brigade, there in 4 turns" | 44-battle-with-nobody |
| 48 | BUG (minor) | Battle of East Rawalpindi | fighters | "Ours: 0 brigades, 0% strong. Theirs: Nobody left on the field. It hangs in the balance" | 44-battle-with-nobody |
| 48 | UI (minor) | Same page, stance buttons | text inside | "Hold the line", "All-out assault" run over their icons and edges | 44-battle-with-nobody |
| 49 | CTRL (MAJOR) | General told to "Hold the line" while my own march orders stand | keeps to units without orders, or asks | he took the infantry I was massing at East Rawalpindi and sent it to Ghanche ("14 turns left") and Skardu, a front with no enemy | - |
| 49 | GOOD | Held East Rawalpindi and Gujrat | - | two victories; the war can be fought from the defence | - |
| 49 | LOGIC (major) | India's side of Kashmir in week 5 of a war there | defended | 1 brigade at Baramula and 2 at Kargil; Kupwara, Punch, Bandipore, Srinagar empty | - |
| 50 | BAL (MAJOR) | India holds Narowal, we hold nothing of India; week 6 | it presses on | "India asks for peace: India pays $86.08B over 10 years" to us, the attacker. War score 45 v 35: China's fighting counts as ours. One friendly week with China ($3.8B) is worth 22% of our yearly output | 45-india-offers-86-billion |
| 50 | HUD (major) | Same week | one story | the bar says "Neither side is ahead", the peace table "They are behind and would give up a little... ours 45, theirs 35" | - |
| 50 | UI (minor) | Peace table | aligned list | thirteen loose checkboxes of different length in running text; no price of "full reparations" before you send | - |
| 49-50 | SPEED | End turn | - | t48 1628, t49 1673, t50 1568 ms; longest stop 396 ms at t50; heap 323-343 MB | - |
| 50 | HUD (major) | Unrest page (65, +18 this week) | why | lists who is angry (labourers 73, intelligentsia 87...), never why; the Support page next door names twelve causes | 46-unrest-65 |
| 50 | BUG (MAJOR) | People > Policy: one click on a slider | a question, or Undo | the law changes at once, is locked for 9 turns, is not in the orders list and Undo does nothing. The other irreversible acts ask first | 47-law-locked-no-undo |
| 50 | BUG (major) | Civil liberties 0 to +2 | "For: calms intelligentsia and clergy" and no "Against" line | unrest 60 to 67 at once (support 50 to 55). The page does not say it can raise unrest | 47-law-locked-no-undo |
| 50 | GOOD | Taxation Heavy to Customary | - | unrest 65 to 60 and strikes 19% to 12% straight away, visible in the bar | - |
| 51 | BAL (MAJOR) | War on India, week 7 | a slow burn I can react to | unrest 47, 65, 67, 93 in three weeks; support 57 to 32. The two pages say which class, not that it is the war, sanctions or the bread. The country is past saving before the player can find the cause | 48-unrest-93-week-7 |
| 51 | HUD (major) | Letter "India asks for peace: India pays $86.08B over 10 years" | what happens to Narowal, Kasur and Sialkot, which it holds | not a word about land | 45-india-offers-86-billion |
| 51 | BUG (minor) | Letter "The treasury is bleeding" | the number in the bar | "the budget runs 7.2% of output in the red"; bar: -$163.3M a turn = 2.1% of $399B a year | - |
| 51 | HUD (major) | Sign peace with India after 7 weeks of war | a peace page: terms, land back, losses, new map | "Answered: yes" | - |
| 52 | HUD (MAJOR) | I signed India's peace on turn 51 | the guns stop, or the letter says "in N weeks" | week 52: "Enemy strike on our brigades at Sheikhu Pura", "2 battles go on". Only War > Wars > Peace table says: "Ratification, ceasefire 96% sure". No time given | 49-war-goes-on-after-signing |
| 52 | LOGIC (minor) | Italy "demands we lift its sanctions" | sanctions we had set | we never sanctioned Italy; Comply = "Answered: yes" | - |
| 52 | BUG (BLOCKER) | Support 55 to 0 and unrest 65 to 99 in two weeks after the war on India | a limit, and a warning | Support page: "Foreign lies -76" (it was -4 four weeks before). Source: sim/covert.ts:115 effectsOf adds every country's disinformation (-5 support, +20 agitation each) with no cap; 40+ countries turned hostile in one month. No letter names it, no single country is shown | 50-support-zero |
| 52 | BUG (minor) | World > Countries > Abroad, country list | each country once | "South Sudan" and "Western Sahara" stand there twice, "eSwatini" with a small e | - |
| 52 | UI (minor) | Same page | whole names, good grammar | "Large air base in Zi...", "Garrison post in Cha..." cut off; "across a shared border, They hold nuclear weapons, though we have our own" | - |
| 52 | UI (minor) | World > Countries > Abroad | whole names, good grammar | "Large air base in Zi...", "Garrison post in Cha..." cut off; "across a shared border, They hold nuclear weapons, though we have our own" | - |
| 47-52 | SPEED | End turn | - | t51 1564, t52 1512 ms; longest stop 68 ms; heap 328-337 MB | - |
