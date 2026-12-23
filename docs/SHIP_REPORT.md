# Ship report (darth, 2026-12-21)

Played by real clicks: **USA 60 turns** (31 at war), **Estonia 60 turns**, **India 60 turns** (all at war). Builds `759dab7` (USA turns 1-11) then `20b69b8` / `b07c517` (same game code). Viewport 1707x791 only: Chrome would not give me 1024x768 or 1440x900 (see "Not tested" in `docs/PLAYTEST_LOG.md`). Every claim below has a row and a screenshot in `docs/img/playtest/` named in `docs/PLAYTEST_LOG.md`. Nothing was edited in the game.

## 1. Verdict
- **Can we ship? No.** The first hour (build, trade, recruit, move) is close to good, but a player who starts one war loses the game silently, and in 60 turns I found no way out.
- **What blocks it:** a war I could not end or win quietly drives stability to 0, after which a whole country can break away with no notice (India: 655 provinces); empty stockpiles and the collapse itself are never announced.
- **Single biggest improvement:** make the game tell the player what is happening and why: a real end-of-turn account, and visible, answerable warnings when something is running out, failing or lost.

## 2. Blockers
**B1. A whole nation can secede and the game says nothing.** Seen on: India campaign; Nation drawer, a province card, the map.
Steps: new game India; World > Pakistan > War, War (turn 1); play End turn to turn 15 (stability 60 > 16 > 7 > 0). From turn 15 to 60 open Nation: "Insurgencies 655". Click any Indian province (Agar): "BREAKAWAY REGION, insurgent control 100%, the region functions as a de-facto state". The map still paints all of India in one colour, the top bar shows nothing, no notice came, the reign did not end.
Shots: `ind-t60-nation-insurgencies-655.jpg`, `ind-t60-random-province-breakaway-100pct.jpg`.
**B2. A war I started wrecked the country and I found no way to end it.** Seen on: USA (Cuba), India (Pakistan); World card, Army drawer > War.
Steps: World > a country > War, War. Prestige -35 at once; stability 68 > 33 after one turn (USA), 60 > 16 after one turn (India); then 0 within 15-50 turns. I asked for peace three times (USA turns 16 and 27, India turn 23); Cuba and Pakistan gave no answer in 30-60 turns and both wars were still on at turn 60. I could not reach either enemy with land troops, so I also had no way to win. Growth read -22.3% a year for a war with a 2.6M-person island I could not even reach.
Shots: `usa-t14-war-turn1-stability-33.jpg`, `usa-t18-nation-growth-minus-22-war.jpg`, `usa-t60-stability-2-war-still-on.jpg`, `ind-t23-war-panel-exhaustion.png`.
**B3. Stockpiles reach zero in silence.** Seen on: USA, India; top bar. Rare materials 0 at turn 31, materials 0 by turn 35, oil 0 by turn 37 (USA): no notice, no visible effect, no mention in the Nation panel's "holding you back" list, for 25+ turns. Either the shortage matters and the player is blind to it, or it does not matter and the resource is decoration.
Shots: `usa-t32-rare-materials-zero-no-warning.jpg`, `usa-t40-nation-no-mention-of-shortages.png`.
(Not a blocker but must be fixed with these: an unlabelled one-click **nuclear release** sits first in the war panel as "Tactical strike". A confirm with strong wording saved me. `usa-t14-tactical-strike-is-nuclear.jpg`.)

## 3. What needs fixing, ranked by player pain
Each: problem, how often and how bad, what the player should be able to do instead.

1. **The game does not say when something goes wrong.** Every turn, worst in war. Stock at 0, stability collapse, province loss, peace approach lapsed, deal ending without renew (Denmark oil), head of state changed (Estonia): none announced. *Player should see, the turn it happens, what changed, why, and what they can do about it.*
2. **Money does not add up on screen.** Every turn. Top bar says -$9.6B/turn; treasurer card says "+$207M" or "-$42.63B"; the real treasury moved -$42.6B once and about -$1B a turn the rest of the time (USA). "Why?" says "390 turns of treasury left" (later 373, then 90). Estonia: bar said -$932K while cash rose +$7.5M. *Player should be able to answer "why did my money move this turn" in one look, and trust the bar.*
3. **War is blind.** Declaring costs 35 prestige and a stability crash that the confirm ("Click again to confirm") never mentions. One click orders an attack with no odds, no cost, no word "attack" ("Marching to West Sanghar"); a single brigade sent blind lost ("Defeat at Southeast Khairpur"). An order to an unreachable place is silently dropped (no reason). The front reads "+0". The battle panel is cut off by the top bar. Land troops cannot reach an island enemy at all. *Player should see the price and the stakes before declaring, odds and cost before ordering, a plain reason when refused, and who is winning.*
4. **Notices are noise and the important ones are buried.** 8 after a quiet first turn; 10, 13, 25, 38 stacked later. The foreign minister adds 5+ suggestions a turn ("Malta: Impose Sanctions", "Libya...", "Belarus: Denounce"); intelligence adds 3 "We expose X's fund a coup" every turn; two January toasts stayed 45 turns; toasts also appear bottom-right over the legend. An alliance offer sat under three "factory ready" lines. Time-limited decisions ("Crowds in the capital, 1 turn left") were only in the Inbox. Clicking a stack footer expands instead of opening. "Decide" opens an Inbox that says "Nothing to decide". *Player should get few, sorted notices; what needs an answer on top; anything they cannot act on in a log only.*
5. **Notice cards leave out what you need to choose.** Trade offer card: no term, no per-turn or total, no regard effect (the Offers tab has all three). Alliance card: six buttons including red **Denounce**, no word on what an alliance obliges. Decision reply ("Aid with strings: Accept"): never says what the strings were. Briefing and treasurer lines fill a whole portrait screen for one sentence. *Player should see terms and consequences on the card, and a plain result after.*
6. **Actions that spend a lot with no price.** Fund counter-insurgency took $27.0B (15% of India's treasury) in one click. Clicking a deposit zone with "Army base" picked built a $248.8M Wheat farm and the zone card then offered another; I could not tell if I paid for one building or two (the other build path, the bar, did the right thing). *Player should see the price before any click that spends, and get what they picked.*
7. **Recruiting is hard to start and to read.** Army drawer > Recruit and buy lists bases by bare district names ("Cook 2", "Central", "Sri Potti Sriramulu Nellore") with "0/1"; choosing "New York" opened a panel on the **air base, full**, then ~30 greyed air and naval tiles, with the Army section at the very bottom; no confirmation (only the top bar moved). Every air base and naval yard starts 3/3 full (USA, India), so no aircraft or ship can be raised without first building a base. *Player should raise a unit in about 3 clicks, see where, and see that it worked.*
8. **Build screens disagree.** Build drawer says "Nothing under way" while a farm is building and does not list finished markets. The B-key bar is icons only (no name, cost or tooltip) and reorders. Tile names cut off ("Informal s...", "Central ba..."). Zones are bare numbers; unavailable zones hatched with no reason on the zone. "Click a lit zone" is jargon. *Player should read every tile and trust one list of what is being built.*
9. **Earnings that arrive late and unexplained.** Five markets: card promised +$2.4M/turn each; nothing showed for 7 turns, then +$8.9M/turn total. No word about the ramp. *Player should be told when earnings start and what they will be.*
10. **Onboarding teaches the wrong game.** Tutorial and How to play say "Time runs in real time. Space pauses; 1/2/3 set the speed" on a turn-based game; never says what a turn is, what End turn does, or the goal. The goals live in the Inbox. No year-end moment. *New player should know in the first minute: what a turn is, what to click, what the goal is.*
11. **Every turn freezes the screen.** Median 5.2 s (Estonia), 4.7 s (India), 5.4 s (USA) with the page frozen in 0.5-1.4 s chunks (377 frames over 500 ms in Estonia, 271 in India; worst 1,417 ms). Map drag/zoom: frames of 55-125 ms. *Player should be able to scroll, read or click while a turn runs, and know how long it will take.*
12. **Text and contrast.** 333 of 2,534 text items are under 11 px; base text is 11 px, only 2 items above 12; some labels are cream on cream (development rows, tile names). Tab does not move through the interface; it jumps the camera to the next idle unit. Only Enter (when nothing has focus), Esc, L and B worked by keyboard. *Player should read everything and reach every button without a mouse.*
13. **State shown is sometimes wrong.** After load the turn label changed ("14 Jan 2026 - End turn 4" saved, "End turn 2" loaded). Autosave list mixes USA, Estonia and India. A one-line Chronicle after 60 turns (3 entries; 1 in Estonia). Title of a renewed deal still says "ends in 2 turns".
14. **A small nation starts with nothing and says so nowhere.** Estonia: army LAND 0, AIR 0, NAVAL 0, no bases, top bar "TROOPS 7.0K". A base costs 10% of the treasury. Meanwhile stability climbs to 100 and nothing asks anything of you for 40 turns.

## 4. Redesign calls
- **End of turn becomes one account.** Replace the pile of toasts, portrait one-liners and the log with a single "what happened" for the turn: money in and out by cause, stocks that crossed a line, orders that finished, things you can answer now, then the rest. Quiet turns say so in one line.
- **Stability gets visible steps.** The player should see it dropping, why, and what each band costs (unrest, lost provinces, lost government), and the map should show a province that is lost. Nothing should change a whole country in one silent step.
- **War is a flow, not a button.** Declare: show stakes first (who joins, what it costs me and them, what winning looks like). Order: pick units, see only places they can reach, see odds and cost, one confirm. Always answer why an order was refused. Show who is winning at a glance. Peace offers get an answer. The price should follow the size of the war.
- **Owner idea, "click troops, see only provinces with troops, Recruit lists bases":** **Yes as the general pattern; not as the only door.** It fits what already works (pick a zone and see what can stand there; pick a nation and see actions; pick a unit and see where it can go). For recruiting: pick a unit kind or a stack, the map lights the bases that can raise that kind and shows free slots, one confirm. Two cautions from play: a nation with no units (Estonia) has nothing to click, so recruit must also start from a base or a place; and air and naval need the same flow with their own bases. Same pattern belongs in: attack (pick units > reachable targets with odds), buying a resource (pick the resource > sellers), shortage warnings (pick the short resource > buy or build here), and deals (pick the country > what they will trade).
- **One Trade screen reachable from the left rail.** Today deals hide behind clicking a resource in the top bar, and "Trade and abroad" in World is about investing and foreign bases. Offers, deals and market should be one place; ask before signing should quote a price.
- **Shortages that bind.** Either an empty stock does something the player sees (stalled units, slower building, unrest) with a button to fix it, or the resource should not be in the top bar.
- **Peace needs a reason to play.** In 60 turns of Estonia nothing was asked of me after turn 21; USA and India turned into a standing war. Goals with visible progress and events that land on the player are missing; the question "why play turn 100" has no answer yet.

## 5. Click-and-time table (as played; target in the last column)
Clicks counted from the map with nothing open; seconds are my real time for a first try.

| Job | Clicks | Seconds | Notes | Target |
|---|---|---|---|---|
| Start a campaign (from menu) | 5 + typing | 25 | search, pick, Begin, Skip | 3 clicks |
| Recruit land (Army drawer path) | 6 + 3 scrolls | 60 | camera flies away, army at the bottom | 3 |
| Recruit land (province path) | 3 + 3 scrolls | 30 | Recruit, scroll, tile | 3 |
| Recruit air / naval | not possible at start | - | all bases 3/3 full; needs a new base first | 3 |
| Move troops to a province | 2 | 5 | good | 2 |
| Attack | 2 | 5 | no odds, no cost shown | 3 with odds |
| Understand the result | next turn, 1 toast | 8 | "Defeat at X" only | in the turn account |
| Build a market (drawer) | 4 | 25 | 2 more per market with the B bar | 3 |
| Build a farm | 2 | 8 | no price shown | 3 with price |
| Build a base | 5 | 30 | outcome unclear (farm also started) | 4 |
| Build an oil field | not done | - | no oil zone reached | - |
| What a building earns | 3 | 10 | expand the row: excellent | 2 |
| See a shortage / act | 1 / 3 | 5 / 20 | no warning at 0; Trade via top bar | warn + 2 |
| Accept / refuse a deal (notice) | 2 | 8 | card lacks terms | 2 |
| Accept / refuse (Offers tab) | 3 | 10 | terms clear | 2 |
| Make a deal | ~7 | 60 | form + counter-offer | 4 |
| Renew a deal | 3 (notice) | 10 | clear | 2 |
| End a deal | 4 | 15 | two-step, clear | 3 |
| Know what a deal does to relations | - | - | only "ends cost 6 regard"; no current regard shown | 2 |
| Answer a notification | 2 + Noted | 8 | | 2 |
| Research | 3 | 15 | second pick silently replaces the first | 3 |
| End the turn | 1 | 5.2 (median) | frozen screen | 1, screen live |
| Know what happened | - | - | no single account | 1 look |
| Save | 3 | 10 | "Saved to slot 2." | 3 |
| Load | 3 | 10 | exact state; no "loaded" note; turn label changes | 3 |
| Why the treasury moved | - | - | cannot be answered | 2 |
| Who is winning a war | 2 | 10 | exhaustion % and "+0" only | 1 |

## 6. Balance and exploit findings (numbers I saw)
- **Markets pay and look spammable (extrapolated).** Estonia: five Markets cost $156M and lifted revenue $10.05B > $10.77B a year (+$8.9M/turn), payback ~17 turns, after a 7-turn ramp, with no stock shortage. Carried to ~85 zones that would be +78% revenue; I did not play it. In the USA a $24.9M Market card says +$15.1M/turn (payback under 2 turns) but is lost in a $140B-a-turn economy.
- **War is all cost and no payoff.** USA vs Cuba: prestige -35, stability 68 > 33 in one turn, growth -22.3%/yr, materials -1.4K, oil -258, rare -240 a turn, for no progress. India vs Pakistan: stability 60 > 0 in 15 turns, then 655 provinces in revolt.
- **Nothing binds at 0.** Oil, materials and rare materials at 0 for 20+ turns (USA) with no visible effect; treasury barely moved ($3.79T > $3.64T over 60 turns).
- **Treasury is lumpy.** USA: +$0.2B on most turns, -$4.1B (t10), -$42.6B (t12); the bar's -$9.6B matches neither.
- **Counter-insurgency is priced for one province.** $27.0B (15% of treasury) for one of 655.
- **Trade deals are close to market price** (Canada 380 oil for $648M vs $684M at market; Denmark 5 oil for $8.0M vs $8.5M) and meaningless to the USA's scale; regard cost of ending: -6.
- **Costs.** USA Militia $10.69B, Rifle brigade $42.74B, tank $76.9B; Estonia army base $459.8M (10% of its treasury); a lithium zone, a Market tool and a Rare metals tile all compete for the same zone.
- **Research** perks are small (-10% building cost, 0.4-0.7 "years"); one slot; I did not see one finish.
- **Dominant lines I saw:** peace plus markets (Estonia) beats everything; any war loses.

## 7. Copy and consistency list
- Tutorial slide 2 and How to play: "real time", "Space pauses", "1/2/3 set the speed" (turn-based game). Menu hint also lists Space/1 2 3.
- Mixed time words: "turn" (buttons, deals), "day" ("31 days", "45 days to take it up"), "year" (research "0.4 years", objectives "8 years left", Ballot "2.6 yr"), "week" (hidden), "/yr" next to "/turn" in the Treasury panel.
- Ids and codes shown: "ALB +6" on decision chips; district names as place names ("Cook 2", "Suffolk 2", "Pennington 2", "Central").
- "Minister of Defence: ..." headline said by the "Minister of the Interior and Police"; body repeats the headline.
- Unlabelled tag next to warnings ("likely, 63%"); unlabelled "4" ammo marker; two small numbers under every recruit price; "holding 100%" after a peace approach; "Turn 1 +5 in 1d" on a battle panel; "Show (1 off)"; "Sovereignty" button.
- "Marching to" for an attack; "Invading Cuba +0"; "Tactical strike" for a nuclear release; "Decide" that decides nothing; "Reject" / "Decline" / "Refuse politely" for the same act; "Noted" as the only close on every card; War and Denounce buttons coloured green, Trade/Ally pink.
- "Turn 1: 3 built, +$160.9M" (3 starting ammunition factories, never named). "Deal with Canada ends in 2 turns" after it was renewed. "Troops 7.0K" with no units. "No base here..." and "Full. Move a squadron..." are good.
- Tile names truncated; "lit zone" is jargon; hatched zones have no reason.
- Typos: none noticed (I did not proofread every screen).

## 8. What is already great (do not break)
- **Build menu and zone list:** tiles with cost, turns and "+$M/turn"; zone list with reasons ("Already built on", "Rapid City stands here"); invalid zones hatched; camera goes to the province.
- **Finished building card:** "+$15.1M/turn, upkeep -$24K, living standards +30, net". Best card in the game.
- **Trade panel (Market / Deals / Offers):** plain words ("we hold 6,450 of 21,116, we burn 812 a turn and make 320"), terms on the Offers tab, two-step cancel ("End it" / "Keep"), counter-offer loop, empty states.
- **Inbox decisions:** effect chips, a deadline, and the default stated ("Else: Meet them halfway").
- **Moving:** pick, click, path drawn, "Marching to Conejos: 2 turns left"; combined-arms card on the unit.
- **Save and load:** 3 clicks each, exact state (game hours and treasury to the dollar), works mid-war; reload keeps the campaign.
- **Nation panel:** "Holding you back / Carrying you" in plain words (except it misses shortages).
- **Insurgency card** (when you see one): says what it is and gives an action.
- **"No base here. Land units need an army base..."** with the build tiles right there.
- **Nuclear confirm text** is honest and strong; **war entry** is two-step; **sue-for-peace text** changes with the channel ("deniable" vs public).
- **New-game dossier** (resources, terrain, treasury, credit) and the Offers/Deals empty states.
- **Turn length is steady** (4.6-5.7 s) and the sim is deterministic: the same loaded turn gave the same result twice.

## 9. Ship checklist
- [ ] A war the player starts can be ended or won by clicking (I could not in 60 turns), and the cost and stakes are shown before declaring.
- [ ] Declaring war on a small neighbour no longer wrecks the country in one or two turns; price follows the size of the war.
- [ ] Stability 0 does not silently turn a whole nation into breakaway regions; a lost province shows on the map and in a notice.
- [ ] An empty stock is announced, has a visible effect, and can be fixed from the warning.
- [ ] One end-of-turn account answers "what happened and why my money moved"; the top bar balance matches reality.
- [ ] Every button that spends shows its price first; the tile the player picked is the thing that gets built.
- [ ] "Tactical strike" says what it is.
- [ ] Attack orders show odds and cost; refusals say why; the front shows who is winning.
- [ ] Notices: few, sorted, answerable on top, nothing stale; time-limited decisions announced.
- [ ] Trade offer and alliance cards show terms and consequences; deals reachable without clicking a resource.
- [ ] Recruit in about 3 clicks for land, air and naval, with free slots visible and a confirmation; air and naval can be raised at the start or the player is told how.
- [ ] Tutorial describes the turn game and the goal; no "real time" text anywhere.
- [ ] Turn runs with a live screen; no frame over 500 ms in a turn; map drag under 50 ms.
- [ ] Text no smaller than 11 px, contrast on cream labels, Tab reaches the interface.
- [ ] Verified once on 1024x768 and 1440x900 (not possible in my setup).
- [ ] A small nation's start explains its empty army; peace turns still ask the player something.

## 10. Owner decisions (answered 2026-12-21, after the playtest)
The ten open questions from the playtest, answered by the owner. Quoted words are the owner's.

| # | Question | Decision |
|---|---|---|
| 1 | What should stability 0 do? | **Provinces fall away one by one.** |
| 2 | How should war cost and war ending work? | "**Scaled costs** and there should be **countries trying to mediate** (we can mediate others' wars as well) and **proper talks where we can decide peace and ceasefires**." |
| 3 | What should an empty stockpile do? | **Hurt visibly, with a fix.** |
| 4 | Is "markets everywhere" the best peacetime plan? | **Limit by demand.** |
| 5 | What should the top bar's money figure show? | **The real change next turn.** |
| 6 | Should a small nation start with an army and bases? | **Everyone starts with a force.** |
| 7 | What should happen to "Tactical strike"? | **Rename and separate** (named for what it is, in its own section). |
| 8 | How many notices per turn, and should old ones expire? | "We should **only see notifications for our countries**, I don't want to know about unrest elsewhere and stuff. And they should be **clubbed together reports**: if 10 markets were made on a single turn, I should see all 10 in the same notification as if they were a report." |
| 9 | Land troops across the sea? | **Yes, with ships.** |
| 10 | Reason to keep playing in peace after turn 20? | **Events and rivals over time.** |

What each answer settles in this report (so the checklist in section 9 reads against it):
- **1** settles blocker B1: a lost province is shown on the map and in a notice, one at a time. It replaces "all 655 at once".
- **2** settles blocker B2 and redesign call "War is a flow": war cost follows the war; there are third parties who offer to mediate; the player can also mediate other countries' wars; peace and ceasefire are decided at a table, not by a silent button.
- **3** settles blocker B3: a shortage must be seen, must cost something the player can see, and must come with a fix.
- **4** answers the balance finding in section 6: a Market earns what the province's demand supports. Re-measure the Estonia five-market run after it changes.
- **5** settles money finding 3.2: the top bar shows the cash change the player will actually get, lumps included.
- **6** settles finding 3.14 and the recruiting finding that every air base and naval yard starts full: every nation starts with units and bases, with room to raise more.
- **7** settles the nuclear hazard: it must be named for what it is and kept apart from ordinary war actions.
- **8** settles finding 3.4 (noise). Only the player's own country produces notices; a turn's events of one kind arrive as one report (for example all markets finished or started in a turn). This means the foreign-minister suggestions about other countries and the intelligence "We expose X's fund a coup" lines, which I saw every turn, fall outside what the owner wants to see.
- **9** settles the overseas-attack finding: a landing by sea exists, using the navy, and follows the same flow as other orders (pick, see only valid places, odds and cost, one confirm).
- **10** answers the "reason to play turn 100" gap: peace turns must receive events and rivals that grow over time.

Checklist additions from these decisions:
- [ ] A country's lost provinces appear one at a time on the map, each with a notice.
- [ ] A war has a mediation path (third parties offer; the player can offer) and a talks screen where ceasefire and peace terms are chosen.
- [ ] Notices are about the player's own country only, and same-kind events in one turn arrive as one report.
- [ ] A sea landing can be ordered and refused with a plain reason.
- [ ] Every nation starts with a force and free berths.
- [ ] A Market's earnings visibly depend on local demand.
