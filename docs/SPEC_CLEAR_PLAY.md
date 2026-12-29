# Spec: clear play

Written 2026-12-28, on the owner's words of that day: *"it is fun but confusing. there are so many stuff we need to fix ... find more such fixes required. make a spec and ask instead of assuming"*.

**Status: approved by the owner on 2026-12-28 ("Start building"), built, in `main` since 2026-12-29 on the owner's word. All 16 slices are built.** The findings come from reading the code (0.11.0) and from the owner's own save (Pakistan, turn 122, at war with India), which was only read.

One rule runs through all of it: **every job has one starting button, one place on the screen, and says what happens next.**

---

## 1. What the owner chose

| Question | Answer |
|---|---|
| Who fights in an attack? | **Only the units in the small zone attacked.** |
| When does a province change hands? | **When its main town falls.** |
| How strong is a brigade? | **By what it is**, not by its country's budget. A rich country has more and newer units. |
| How are group attacks made? | **Land, air and naval separately.** Pick the target first; what can reach it lights up; confirm. |
| What does a factory make? | **Whole units.** One bar, "14 of 23 turns". |
| How does a factory look? | **C, the family tree** (`docs/mockups/factory/`), with a Build and a Research tab. |
| What does research cost? | **It follows the country's income.** A poorer country pays less a turn and takes longer. |
| Missile launchers? | **Made in the missile factory, placed on any free land.** |
| Power? | **One national grid**, not stored. Short: the owner chooses who is cut first. |
| Who needs Power? | **Works and towns.** |
| Prestige? | **Standing stays; each turn it brings Influence points, and acts cost Influence.** |
| Acts that also cost money? | Gifts and aid, exercises and shows of force, summits and exchanges, asylum and rebuilding ties. All of them small, but for gifts and aid. |
| Imports? | **Only what we order.** Find a seller, buy an amount once or sign so much a turn for a number of turns. Selling is the same the other way round. What comes in by trade counts as a plus; break-even shows 0. |
| Paying for things? | **Everything is paid turn by turn**: factories, research, buildings, repairs, bases. |
| Money or goods run out? | **No borrowing by itself.** What cannot be paid pauses, and a notice says so. The treasury may go below zero. |
| Pay, welfare, offices, interest below zero? | **The owner chooses what stops**, from a list. |
| Going on again? | A notice, and **the owner presses Continue**. |
| We refuse a demand? | **Steps before war**: words, sanctions, troops at the border, war. Each takes turns, is shown, and can be talked down. |
| Old enemies? | **Friends in time, by a peace path.** Each finished step lifts the old hatred for good. |
| How often war? | **Rarely, and with a reason** one could see coming. |
| Does trade make friends? | **Yes, both ways**, each turn a deal runs, and between the other countries too. |
| An embargo? | Ends **every deal**: trade agreement, goods, arms, loans, investments, bases and passage. **Close allies may join it.** |
| How are trades made? | **On one trade table, within the same turn**, like Civilization 6: anything for anything, they say yes or no at once, and can be asked what they want. |
| How does it look? | **C, the contract** (`docs/mockups/trade/C.png`), made easier: rows can be taken off, amounts typed. |
| What price? | **At least what it costs to make**, for them and for us. Above that, as much as the other accepts. |
| Orders from other countries? | **The owner accepts or rejects**, and picks the factory. Its own work pauses and **goes on by itself** afterwards. |
| A finished unit? | **Recruit or Sell.** Recruit: choose a base; from then on it costs upkeep. Sell: to the arms market. |
| Arms market? | Every country puts there what it wants to sell. Units of ours too; they leave us **when sold**. **The owner accepts or rejects each buyer.** |
| Unit names? | **In the country's own style, filled in**, with a **Shuffle** button and free typing. The units one starts with too. |
| Intelligence? | **Agents per country, paid by the turn.** Being caught costs relations and Standing. **Our own service catches theirs.** |
| Work on the map? | **Paper tags** (`docs/mockups/map/bars.png`, A), **with an own, fitting icon for each thing**. |
| Units on the move? | **The line with an arrowhead** (`docs/mockups/map/arr.png`, A). |
| First turn? | **Real import deals are already signed.** |
| Cotton, gold, gems? | **Each its own use**, no new good. |
| Works that share a building? | **Same building and model, own name and own numbers.** |
| Building over a raw resource? | Asks first. **The resource is lost while the building stands.** |
| Enemy bases? | **Always marked.** What stands on them must be found. |
| Country card? | ~~Tabs.~~ Since 2026-12-28: **the drawer is an overview only; every act happens in a two-sided view like the trade table, opened with Interact** (section 9) |
| The running campaign? | **Start fresh.** 0.11.0 is kept beside the new version for the old saves. |

---

## 2. What was wrong, and why

| What the owner saw | The cause |
|---|---|
| Cotton cannot be developed | Cotton, gold and gems have no works. Cotton is 67 of our 282 deposits. |
| Goods of one kind are all alike | Every food works has the same price and gain, and every works says "half as much again". |
| Oil and gas earn zero | An automatic order buys exactly what we lack each turn. We make 1,451 oil, use 3,582, and buy 2,129: the bar shows 0 and hides both the wells and the bill. |
| Damaged bases cannot be repaired | They can, but the only button is on the base's own card. The card of the zone and of the province shows other damage and leaves bases out. |
| The odds are always against us | **All 18 of 18** targets in India read "Hopeless". The odds add 70% of the enemies next door and a guess at hidden ones, though the real battle counts neither. And one Indian infantry brigade defends **3.6 times** as hard as ours. |
| Only one enemy air base seen | India has **18**. The map marks only our own. |
| Units cannot attack together | They can: Shift and drag a box. Nothing on the screen says so. |
| Nothing can be recruited | Of about 40 kinds, **2** were ready. The rest need a full heap first (90 tanks, 18 jets), and changing the design leaves half heaps: 12 of 90 tanks, 8 of 18 jets. |
| No missile launchers | They are made in the *tank* factory, 18 for one unit, and raised only at an air base. Nothing says so. |
| Diplomacy costs money | Of 35 acts only war takes prestige. "Improve relations" with China costs $413M; we had $658M. |
| The country card is too much | 35 acts in 3 groups, most of them grey, and 3 more sections under them. For India at war: 35 acts, none possible. |

### Found on the way

| # | Problem | Fixed in |
|---|---|---|
| 1 | **11 of our buildings already stand on raw resources**, 7 of them on cotton. Nobody was told. | 3 |
| 2 | **Electricity never matters.** Our stations give 2 GW, all we built needs 0.6. Only 35 of 282 countries have a station at all. | 4 |
| 3 | A strike passes over anything under construction, and over anything already damaged. | 7 |
| 4 | 48 of our 50 places for land units were taken. Nothing showed it until recruiting failed. | 8 |
| 5 | Steel, aluminium, electronics and explosives stood full at 300, so their works ran for nothing. Nothing said so. | 5, 8 |
| 6 | Several factories stood idle with no reason given. | 8 |
| 7 | Dozens of nearly equal strike notes; the credit note flips between B and BB within days. | 10 |
| 8 | A phosphate mine counts as food but is called an iron mine. A sea fishery is listed under Power. | 3 |
| 9 | The list says "Airfield" and "Port" (they earn money) beside "Air base" and "Naval base" (they carry units). | 10 |
| 10 | What the odds promise is not worked out the way the battle is. | 6 |
| 11 | **Research was out of reach.** Stealth fighters: $698M a turn for 43 turns. Our whole treasury was $658M. | 8 |
| 12 | **The game borrows by itself in three ways:** bonds cover every gap in the budget, an empty treasury is turned into debt, and after a quarter below zero the world fund steps in. | 5b |
| 13 | A factory short of money or goods works on at half speed. A building takes its whole price on the first day. | 5b |
| 14 | **India always comes to war by one old rule.** It sends demands to the owner's country alone. Refused, and with any reason for war at hand, it is war that same day. How cautious the country is and whether it can win are not asked. The newer, careful rules sit beside it, unused for this. India is a *cautious* country in this save. Both campaigns ended so: turn 143, and turn 118. | 9b |
| 15 | **India can never be won over.** With no history between us it stands at −73 in this save. All friendly acts together give 30 at most, and half is gone in a year. That is enough for a promise not to attack, never for a trade agreement: it lacks 37. | 9b |
| 16 | **Buying and selling goods does nothing for relations.** Only a delivered arms order does. | 9b |
| 17 | An embargo ends the trade agreement, our goods deals and arms orders, but not loans, bases or passage. | 9b |
| 18 | The trade table's engine exists: nearly everything can be put in one bundle, and they name what is missing. But answers to larger deals take 1 to 4 turns, and the page does not show how much is possible. | 5c |
| 19 | An accepted arms order goes to a factory by itself. We are neither asked which one nor told what it holds up. | 8b |
| 20 | How well we see a country comes from the defence budget alone. The owner cannot raise it for one country. | 9d |

**Not traced:** growth went from +18.6% a year to −9.2% within months in this save. It may be the war. Slice 16 finds out before anything is changed.

---

## 3. Every resource has its works, and its own reason

**Rules**
1. Every raw resource on the map can be worked. Three new works: **Cotton farm, Gold mine, Gem mine**.
2. Works that share a building take the resource's name: "Tea plantation", "Nickel mine", "Phosphate mine". The 3D models stay. Cotton uses the plantation's, gold and gems the mine's.
3. No two resources give the same. Each has three figures: how much of its good, how much money, and **one thing only it does**.
4. The card shows the three figures *before* building.

"Good" is against the plain one of its kind (1.0). Money follows the values already in the game.

| Resource | Good | Money | Only this one |
|---|---|---|---|
| Wheat | Food 1.0 | low | Keeps: food depots hold more |
| Rice | Food 1.2 | low | Most jobs; needs wet ground |
| Maize | Food 1.1 | low | Feeds ranches near it: they give more |
| Livestock | Food 0.8 | middling | People live better |
| Fish | Food 0.9 | middling | Cannot be struck flat like a field |
| Sugar | Food 0.6 | low | A little Energy from the cane |
| Phosphate | none itself | middling | All farms in the country give a little more |
| Tea | Food 0.1 | good | Calmer towns |
| Coffee | Food 0.1 | high | Sells dearest abroad |
| Cocoa | Food 0.2 | good | Buyers like us a little better |
| Cotton | none | good | Jobs, and infantry costs less |
| Iron | Materials 1.0 | middling | Steelworks need less of it |
| Copper | Materials 0.7 | high | The grid loses less Power |
| Bauxite | Materials 0.8 | low | Smelters give more aluminium |
| Nickel | Materials 0.5 | good | Tanks and guns are finished sooner |
| Zinc | Materials 0.7 | middling | Buildings and bases take less upkeep |
| Tin | Materials 0.5 | good | Electronics plants give more |
| Timber | Materials 0.7 | low | Homes and civil buildings cost less |
| Rubber | Materials 0.4 | good | Vehicles use less oil |
| Rare earths | Rare 1.0 | high | Missiles need less |
| Lithium | Rare 0.8 | high | Solar and wind farms give more |
| Cobalt | Rare 0.7 | high | Aircraft are finished sooner |
| Titanium | Rare 0.7 | high | Aircraft and submarines cost less |
| Oil | Oil 1.0 | high | as now |
| Gas | Energy 1.0 | high | Burns cleaner |
| Coal | Energy 1.2 | low | Cheapest to start, dirtiest |
| Uranium | Uranium | high | Feeds nuclear stations and the bomb |
| Gold | none | very high | Steadies credit and prices |
| Gems | none | very high | Crime and unrest around the mine |

Every "only this one" has an upper limit for the whole country, so that ten nickel mines do not make tanks free. The limits are measured in the slice, not guessed here.

**Building over a resource.** Placing anything else on an unworked deposit stops and asks:

> **This ground holds nickel.** A nickel mine here would earn $41M a year and speed up our tanks. While a Police station stands here, the nickel cannot be worked.
> **[ Pick another zone ]  [ Build here anyway ]**

Pulling the building down gives the resource back. Zones with a raw resource are outlined while a place is being picked.

---

## 4. Energy and Power

- **"Gas and coal" becomes Energy**: fuel, stored, bought and sold as before.
- **Power is new**: electricity in GW, made and used the same turn, never stored. The bar shows **"Power 14 of 16"**.

**Who makes it**

| Station | Burns |
|---|---|
| Coal station | Energy (coal), the most, and dirty |
| **Gas station** (new) | Energy (gas), half as dirty, quick to build |
| Nuclear station | Uranium, a little every turn |
| Dam, wind, solar, offshore wind | nothing |

No fuel, no Power: a coal station without Energy stands still and says so. The gas station is a new building; it uses the coal station's model until the owner approves one of its own.

**Who needs it:** factories, steelworks, smelters, electronics, mines, bases, radar, shields, and **the towns**, by their people and wealth.

**At the start** a country's old stations cover its towns, with a margin that follows the real country. They burn Energy like any other. So nobody starts in the dark, and growth and new factories need new stations.

**When it is short**
1. A notice one turn ahead: *"Next turn we need 17 GW and make 16."*
2. One choice, kept until changed: **cut first: towns, civil works, or arms works.**
3. What is cut works in proportion to what it gets. Its card says *"Half speed: short of Power"*. Cut towns grow angry and earn less.
4. A neighbour with a trade treaty can sell us Power by a deal, so much a turn. War or a closed border ends it.
5. Bombing stations now hurts. So does losing a coalfield.

The other countries build stations by the same need.

---

## 5. Buying and selling

The automatic order goes. The market, the posts and the contracts that exist today become **one page for each good**.

**To buy oil**
1. Click Oil in the bar, then **Buy**.
2. The countries that would sell, cheapest first: flag, price delivered, how much they have, when it arrives, how they see us.
3. Pick one, then **Buy once** (an amount) or **So much a turn** (an amount, and 4, 13, 26 or 52 turns).
4. The page shows the bill and what the bar will read afterwards: *"Oil: from −120K to +4K a turn. $38M a turn."*
5. **Sign.** A country that wants more says what: a better price, or closer ties.

**To sell** it is the same page: **Sell**, choose an amount once or so much a turn, name a price. Countries come forward at the end of the turn, each with an amount once or an amount a turn. Pick one or several.

This goes for every good, and for Power between neighbours.

**The bar**
- The number is **made + coming in by trade − used − sold**. Break-even is 0.
- Hover or click opens the four lines and the bill: *Made 58K. From Saudi Arabia +85K, 9 turns left. Used −143K. Net 0. Bill $38M a turn.*
- A small mark on a good that lives on imports, so that a 0 made of our own wells and a 0 made of a foreign deal never look alike.

**Nothing runs out silently**
- Notice when a deal has 3 turns left, with **Renew**.
- Notice when a depot will be empty within 5 turns, with **Find sellers**.
- A deal ends when the seller is at war with us, bans us, or its ships cannot get through. The notice says which.
- A full depot says so: *"Steel is full. The steelworks rest. Sell some, or build a depot."*

**Turn 1:** every country's real shortages are already covered by deals with likely sellers (nearness, regard, who has it), ending on different turns. The other countries go on buying by the same market as now.

**Negotiate** stands beside every seller and buyer, and opens the trade table (5c).

---

## 5b. Money and goods, turn by turn

**Everything is paid as it is made.** Factories, research, buildings, repairs, bases, wonders: each takes its share of money and goods every turn until it is done. The start costs one turn's share, not the whole. Every button shows three figures: **a turn, how many turns, in all**. *"$39M and 90 t of steel a turn, 77 turns, $3B in all."*

**Before a start** the button says what it does to us: *"After this we have money for 14 turns."* It may still be pressed.

**What a turn pays, in this order**
1. The running of the country: pay, welfare, offices, interest, loans. This alone may take the treasury below zero.
2. Goods bought by deals.
3. What is being made and built, the oldest first, as long as there is enough.

**When something runs out**
- **A good runs out:** only what needs it pauses. *"Paused: short of steel."* Buttons: **Find sellers**, **Make steel**.
- **Money runs out:** what cannot be paid in full pauses, the newest first. Below zero, all of it does.
- Paused means it stands still, costs nothing and loses nothing. There is no half speed. (Power is the one thing that is shared out: section 4.)
- One notice for the turn, not one for each: *"6 things have paused: no money."* It opens the list **Waiting (6)**, which also lies on the table until it is empty.
- A warning comes first, 5 turns before: *"At this rate the money is gone in 5 turns."*

**Below zero**
- The bar shows it in red: **−$2.1B**.
- **Nothing is borrowed for us.** The three ways found above are taken out. The world fund may still *offer*.
- A letter opens with what still comes due each turn. Each line has a switch, and says what stopping it does:

| Stop paying | Saves | What it brings |
|---|---|---|
| Soldiers' pay | about half of the army's cost | units lose morale each turn; in time some leave, and officers plot |
| Welfare | up to all of it | people grow angry, the poor provinces first |
| Offices | up to half | taxes come in slower, building takes longer |
| Interest | all of it | the credit rating falls at once; after 13 turns it is a default |
| Nothing | none | the hole grows, and costs interest at today's rate |

- It may be changed on any turn, under Money.

**Getting out**, all in one place, **Get money**: sell goods, sell bonds, a loan from a country, the world fund, taxes, cuts. Each says how much and how soon. Bonds become an order like any other: an amount once, or so much a turn for a number of turns.

**Going on again**
- As soon as the money or the good is there for at least one of the waiting things: **"We can go on: 5 things wait."** Once, not every turn.
- The list shows each with its price a turn, a **Continue** button, and at the top **Continue all, $210M a turn**. It says how long our money lasts with what is ticked.
- What is not continued stays paused as long as we like.

**The first turn.** Many real countries live on borrowing every year. A new campaign opens with that borrowing already signed, as a bond order for 52 turns that we may change or stop. So the United States does not stand below zero in its first week, and nothing is hidden.

The other countries pay turn by turn and pause by the same rules. They decide for themselves when to borrow.

---

## 5c. The trade table

![The contract](mockups/trade/C.png)

**One place for every bargain with a country**: from its card, from a good, from the arms market, from an order, from a letter.

**On the paper**
- Two people sit at it: our foreign minister and theirs, the same faces as in the rest of the game. The other's face and words change with the offer.
- In the middle the agreement writes itself: *Pakistan gives*, *Turkey gives*.
- At each side, what can be put on it: **money, goods, units, make to order, knowledge, land for a base, passage, a loan, a vote, treaties**. A click adds a row and puts the cursor in its amount.
- **Every row:** type any amount, choose *once* or *a turn for N turns*, **×** takes it off. **All we can spare** and **All they can spare** fill it in. **Undo** and **Clear**.
- What they lack is marked red among our goods, if our agents know it (9d).
- What cannot be given is grey and says why.

**Talking**, all in the same turn
1. Every change is answered at once, in a sentence and on the bar: *good for them, fair, good for us*.
2. **What would you want for this?** They fill in their side with what they need most.
3. **What would make it work?** They add the smallest thing that is missing.
4. **Sign and offer.** Yes or no, there and then. Nobody "asks at home" for some turns any more.
5. Signed, it holds at once: the bar at the top of the screen changes, and running parts go to the list of deals.

**The price**
- The table shows **what it costs us** (money and goods together), what we get, and the difference.
- Neither side sells below cost. An older unit costs less, by its age and damage. Giving something away goes by **Gift**.
- Above that it is a matter of need, friendship and purse: a country short of steel pays more for it. We may ask what we like; they may refuse.
- Payment is a row like any other: at signing, each turn, on delivery, or in goods. For work to order the table first proposes a third at signing.
- Paying in electronics or oil counts by what it is worth **to the one who gets it**.

**They come to us** in the same way: a letter with **Accept**, **Reject** and **Negotiate**. Other countries trade among themselves by the same scales.

---

## 6. Attacking

**The rules**
1. An attack is on **one zone**. Only the units standing in it defend. An empty zone is walked into.
2. Winning takes the zone. Up to 3 units move in; the others stay where they were.
3. Taking the **main zone** (the town; the biggest zone where there is none) takes the province. It wears a small star. Defenders left in its other zones are cut off: no supply, and they must break out, or give up after 3 turns.
4. **A brigade is worth what it is:** its kind and model, strength, training, supply, morale, the ground and the bunkers in that zone. The country's budget no longer enters. Budgets buy more units, newer models and better training.
5. **The odds are the battle.** One reckoning serves both, so what is promised is what happens, but for luck, and the range of luck is shown.

6. **No budget gap (owner, 2026-12-28).** A US brigade counted as 42 of Pakistan's. Now it is worth what it is: about 2 to 2.5 of ours, by equipment and training. Masses of cheap brigades do not beat it either: a zone holds 3, and only so many can attack it at once. A check holds the gap inside realistic bounds.
7. **Damage is seen with the fight (owner, 2026-12-28).** A unit's strength on the map and its card drops while the fighting plays, or after it, never before.

8. **The enemy can be hit wherever he stands (owner, 2026-12-28).** Attack, strike and shell work on every zone an enemy stands on: on his land, on ours, on an ally's. "That province is not held by an enemy" is never an answer while he stands there.
9. **Lost ground looks lost (owner, 2026-12-28).** A province the enemy has taken is enemy ground in everything: orders, supply, colours, border line and card ("Kasur. Ours, held by India"). The line of the front runs round it. A single zone he stands on inside a province that is still ours is marked as held by him, too.

**What is not known is said, not guessed.** Odds count the units we see. If the zone has not been looked at lately: *"Last seen 3 turns ago: there may be more"*, with **Send a scout flight**.

**The flow**
1. Click an enemy zone, then **Attack**.
2. Choose **Land**, **Air** or **Naval**. Each shows how many of ours can reach it; one that nothing can reach is grey and says why.
3. Those units light up on the map and stand as a list, the best picked already. Click to put one in or out.
4. The odds move at once:

> **Attack Firozpur** (main zone)
> Ours: 3 brigades. Theirs: 1 brigade, dug in.
> **Good chance: about 7 in 10.** Likely loss: 1 in 5 of our strength.
> For us: more men, better supply. Against us: river, trenches.
> **[ Confirm attack ]  [ Cancel ]**

5. **Confirm.** Lines show who goes. The order can be taken back until End turn.

- One plan holds one arm only. A strike first and a land attack after it are two orders in one turn: shots land at once, battles are fought at the end of the turn, as now.
- The box drawn with Shift stays as a quick way and ends in the same bar.

**How many units a country has** must now carry what the budget carried: India has 90 brigades to our 48, and reckoned by budget it was six times as strong. Slice 8 measures every country's strength before and after, and sets opening numbers and models so that the order of the great armies stays, within what the map can carry at full speed.

**Enemy bases** are marked on the map for every country we can see, in its colours. The mark shows the kind. What stands on it appears only when radar, spies or a flight have seen it, with its age: *"6 jets, seen last turn"*.

---

## 7. Damage and repair

| Hit while it is | What happens |
|---|---|
| Whole | Damaged, as now |
| Under construction | **Lost.** The site is gone, and what was paid with it |
| Damaged | Worse, down to destroyed |
| Under repair | **Back to damaged.** The repair stops, and what was paid is lost |

It holds for every building and base, ours and theirs. A strike's preview says it: *"This is still being built: a hit ends it."*

**The flow**
- Anything damaged wears a mark on the map. A click opens it with one button: **Repair, $521M, 3 turns**, and a bar while it runs.
- The same button stands on the card of the zone, the card of the province and the base.
- **Damaged (6)** beside the works list shows all of it, worst first, each with its button.
- When it cannot be repaired the button says why: *"The enemy holds it"*, *"Short of 40 t of steel"*.
- Several at once: tick them, one price, one confirm.

---

## 8. Factories, and placing a unit

**A factory does one of two things: make a unit, or research one.** It comes with one basic design unlocked, so it can work from its first day.

| Factory | Starts with | Makes |
|---|---|---|
| Tank and gun | Cast-turret tank | tanks, guns, carriers |
| Aircraft | Ground attack jet | aircraft, helicopters, drones |
| Shipyard | Corvette | ships, submarines |
| Missile | Cruise launcher and cruise missile | **launchers** and missiles |
| Weapons | Anti-tank kit | kits for the infantry |

**The board** (the owner's pick of three, 2026-12-28; clickable in `docs/mockups/factory/index.html`)

![The factory board](mockups/factory/C-family-tree.jpg)

A click on a factory opens a wide sheet over the map.

- **Top line, always seen:** the factory's name, what it does now, one long bar, "11 of 18", "7 turns left", what it costs a turn and the Power it takes.
- **Two tabs, Build and Research, on the same board.** Every unit this kind of factory can ever make is a photograph from the game. Lines show what leads to what.
- **Build:** what we know is in colour, with turns and price. The rest is grey: *"Research it first"*, and a click goes to it under Research.
- **Research:** what we know says *Known*. What can be started is in colour, with turns and price a turn. The rest is grey and says why: *"Needs the stealth fighter"*, *"Opens in 113 turns"*.
- What is being made or researched has its bar on its own picture too.
- **At the right:** the picked unit, large: what it is for, turns, price, goods and Power, and **one button**: *Build a squadron* or *Start research*. If it cannot be pressed, the reason stands there with the button that solves it.
- On a small window the board scrolls sideways; the pictures keep their size.
- The missile factory's board holds launchers in one row and their missiles beside them. The weapons factory's shows the infantry kits.

**What research costs.** A turn of study takes a share of the country's income, the same share for all. A poor country works longer at it, up to about three times as long as a rich one; two factories at one study halve the time, as now. The share is measured in the slice, so that one study never eats a healthy budget.

- **Then**, on the top line, is one of: another one, a number, rest; after research: build it.
- Changing the design keeps the bar of the old one. Nothing is lost.
- Missiles come in salvos: "10 cruise missiles, 6 turns".
- It rests only for a stated reason: *no order, short of steel, short of Power, no money, damaged*. Each with the button that ends it.
- **On the map** a small bar stands over every factory with a sign of what it makes; full, it turns to the ochre accent. The board shows the same bar with the detail.
- **All factories** is one list: name, what it does, bar, reason if it rests. The idle stand first.

**The pace stays.** About 72 turns from nothing to a first own squadron, as the owner chose on 2026-12-27. A unit takes as long as its heap took before; only the counting changes.

**Placing a finished unit**
1. A notice, and a **Ready (2)** button on the table that stays until used.
2. **Place it.** The map goes to our land. Zones that may take it light up; the rest are grey.
3. Hover a zone: *"Room for 2 more. 3 zones from the border."*
4. Click one, then **Confirm**. It stands there next turn. A finished unit waits as long as we like, for a small upkeep.

| Unit | Where |
|---|---|
| Infantry, tanks, guns | any free zone of ours joined to our supply, up to 3 units in a zone |
| **Missile launchers** | **any free zone of ours** near a road or a town |
| Aircraft | our air bases with room; those with room in reach of the front first |
| Ships | our naval bases |

- The army's limit of places becomes a line that is always seen: *"Land army 48 of 50. An army base adds more."*
- No place left: *"Every air base is full"*, with **Build an air base**.
- What needs no factory (rifle brigade, militia, air defence) is on the same page under **Recruit**: price, turns, then the same placing.

**Missile launchers, start to end:** missile factory → Build → *Cruise launcher* → bar → Ready → place on any lit zone → it loads by itself from our missiles → click an enemy target → Attack → Air → confirm. If there are no missiles, its card says so, with **Make missiles** and **Buy missiles**.

**Recruit or sell.** A finished unit always asks, on its notice and on **Ready**:

| Button | What follows |
|---|---|
| **Recruit** | choose where it stands, as above; its name is filled in; from that turn it costs upkeep and fills one of the army's places |
| **Sell** | name a price, or take the one proposed; it goes to the arms market (8b) |

Before either it costs only a small storage fee.

"How to get it" (SPEC_WORKFLOWS) stays, with its steps cut to: factory, research, make, place.

---

## 8b. Orders, the arms market, and names

**An order from another country**
1. A letter: *"Turkey wants 1 multirole squadron. Pays $2.0B: $420M at signing, $38M a turn."* It shows our cost and what is left over. **Accept, Reject, Negotiate.**
2. **Accept** opens our factories that can make it. Each says what it does now and what the order would do to it: *"Lahore: making a tank brigade, 11 of 18. **It would pause for 41 turns.**"* *"Karachi: idle."* The idle one stands first.
3. Confirm. The factory's bar carries the buyer's flag and *"for Turkey"*.
4. Done, it is handed over, the money comes, and **our own work goes on by itself** where it stopped. A notice says both.

- Each turn of making costs us money and goods as always (5b). If it pauses, the letter says how late we shall be.
- Calling it off gives back what was paid at signing, and costs trust.
- Only what we can make is asked for. No factory free or fitting: the letter says so, with **Build one**.
- We order from others the same way, by the trade table.

**The arms market**, a page under Trade
- **What is for sale:** photograph, name, age, state, seller's flag, price, how they see us. Filters: land, air, sea, missiles. **Buy** at the price, or **Negotiate**.
- **What we sell:** ours on the list, with price, days on it and who has looked. **Change price**, **Take back**.
- Any unit of ours has **Put on the arms market** on its card. **It stays ours and may fight until it is sold.** Sold, it leaves the map, and its people come home.
- A buyer comes as a letter: who, what for, the price, whom it would anger. **Accept, Reject, Negotiate.**
- The second-hand list of ships and aircraft that exists today becomes part of this page. Land units and missiles join it.
- The others put up what they have too many of, and buy what they lack.

**Names**
- A new unit's name is filled in **in its country's own style**: *"No. 9 Squadron, Griffins"*, *"12th Cavalry, Sword of Honour"*, *"PNS Tariq"*. Its model stands under it.
- Beside it: **Shuffle**, and the field can be typed in. The same on the card of any unit, at any time.
- **The units every country starts with get such names too.** No two in one country are alike.
- The great armies have lists of their own; the others get a style by language and tradition.
- A sold unit takes a new name with its new owner. The old one stays in its record.

---

## 9. Influence, and the country card

**Two numbers**
- **Standing** (0 to 100, called Prestige today): our name. Deeds move it: wars won or lost, treaties kept or torn, votes, growth, default. No friendly or ordinary act takes from it.
- **Influence**: points that come in every turn and are spent on acts. It holds up to 100.

**Where Influence comes from**, each turn (opening numbers, to be measured on a dozen countries in the slice):

| Source | Points a turn |
|---|---|
| Every country | 2 |
| Standing | 1 for each 20 points |
| Countries that like us (over +30) | 0.5 each, at most 5 |
| Allies | 1 each, at most 4 |
| Treaties in force | 0.25 each, at most 3 |
| A joint exercise under way | 1 each, at most 2 |
| A landmark or wonder of ours | 0.25 each, at most 2 |
| A seat that counts in a world body | 1 |
| Sanctions laid on us | −0.5 each, at most −4 |
| A war with no good reason | −2 |
| Missed debts | −1 |

By this table Pakistan in the owner's save earns about 8 to 9 a turn: enough for one real act a turn, or a great one every third.

A click on Influence shows this same table with our own figures, and under it **How to earn more**: three things that fit our country today, each a button.

**What acts cost**

| Act | Influence | Money |
|---|---|---|
| Improve relations, open a border or sky, share intelligence | 3 | – |
| Envoy, cultural exchange | 4 | small |
| Joint exercise | 3 | small, fuel |
| Summit | 6 | small |
| Trade deal, passage, non-aggression | 5 | – |
| Defence pact | 10 | – |
| Alliance | 15 | – |
| Gift, crisis aid | 1 | **we name the sum**; more warms more |
| Rebuild ties, asylum | 4 | small |
| Denounce, expel diplomats, close border or sky | 3 | – |
| Bans on goods, sanctions | 6 | what the lost trade costs |
| Embargo, cutting ties | 8 | – |
| Show of force | 6 | small, fuel |
| Lobby a vote | 5 | – |
| Lift a sanction or a ban | 0 | – |

"Small" is well under 1% of a turn's income, never the $413M of today. War keeps what it costs now, in **Standing**, by how good its reason is.

The other countries earn and spend Influence by the same table.

**Joint exercises** get their tile under Friendship in the meeting: choose a unit, 2 turns. Until now it was only on the unit's own card.

**The drawer: overview only** (owner, 2026-12-28)

A click on a zone of another country opens the drawer. It tells and does nothing: flag and leader, how they see us with the 3 biggest reasons, treaties and sanctions in force, friends and rivals, their size and army as far as we know. One large button: **Interact**. The same button stands wherever a country is shown (list of countries, letters, the war). No act towards a country is left anywhere else.

**The meeting: one view for everything between two countries**

> *"make the diplomacy view like the trade one as well, so that it is easier and pretty … actions should happen only through this new view … and actions/personalities should automatically update based on what we do"* (owner, 2026-12-28)

The same stage as the trade table (5c): two people at one table, a paper between them.
- **Left**, our foreign minister, our Standing and Influence. **Right**, their leader or minister: name, office, character in two words, and how they feel about us now, on the face and in a sentence.
- **In the middle, the paper**: where we stand (friendly +47, the step of the quarrel), and the acts in four groups:

| Group | Holds |
|---|---|
| **Friendship** | gifts, visits, exercises, treaties, asylum |
| **Trade** | opens the trade table with the same two people: no second way in |
| **Pressure** | demands, denounce, sanctions, borders, embargo |
| **War and peace** | reasons for war, show of force, declare. At war: ceasefire and peace; the view opens here |

- An act is a tile: sign, name, price, and *"They would sign"* or *"They would refuse: too cold, +15 more"*. A click lays it on the paper: what it costs, what it changes on both sides, and **Do it**.
- **They answer there and then**: the face, the sentence, the figure and the list of acts change at once. What an act makes possible appears, what it rules out goes. The last few things done lie on the paper with their effect: *"Gift of $200M: +6"*.
- **They remember.** Character and mood follow what we did: a proud leader takes a gift worse than a summit; one we threatened last month is cold; a new leader starts from the country's memory, not from nothing.
- **What is impossible is not shown.** One line at the foot, "9 more, not now", opens the list with a reason each. What makes no sense is never shown at all. At most 9 tiles in a group.
- It is built with the trade table (slice 5), with the prices of today; Influence comes into the tiles in slice 13.

---

## 9b. War, peace and trade between countries

**One engine for all.** The old rule of finding 14 is taken out. Every demand, to us or to others, goes by the careful rules: the country's temper, its reason, its chance to win, and what it would lose in trade.

**The quarrel.** Between two countries it stands on one of five steps, shown on the country card with the reason:

| Step | What happens | What calms it |
|---|---|---|
| **Calm** | nothing | |
| **Strained** | a demand is refused, or harsh words | a visit, a gift, an answer to the demand |
| **Sanctions** | goods banned, perhaps an embargo | talks, giving way in part, a third country hosts |
| **Crisis** | troops at the border, reserves called | pulling troops back on both sides, a summit |
| **War** | only from Crisis | ceasefire and peace, as now |

- One step up takes at least 4 turns, so from a refusal to war at least 12. A letter comes at each: *"India moves to Sanctions. Reason: we refused to pay. If nothing changes: Crisis in 4 turns."* Buttons: what would calm it.
- A country goes a step up only if it wants to **and** thinks it worth it. Most stop on the way, and the quarrel cools by itself.
- To go from Crisis to war it needs a good reason, a fair chance to win, and a government bold enough. A refused demand alone is not a good reason.
- Answering an attack, or a call from an ally under attack, does not wait for the steps.
- We may still attack whom we like. Skipping steps costs Standing, and the world sees it.

**The peace path**, for old enemies. A strip on the card's first tab, five steps, the next one with its button:

| Step | Needs | Lifts the old hatred by |
|---|---|---|
| 1. Talks | no war, not in Crisis | 10 of 100 |
| 2. A promise not to attack | step 1, kept for 13 turns | 15 |
| 3. Border and trade opened | step 2, kept for 26 turns | 20 |
| 4. The old dispute settled | step 3, one year of trade; land, money or a drawn line, agreed at the table | 30 |
| 5. Friendship | step 4, one year of quiet | 25 |

- What is lifted **stays lifted**. It does not fade.
- Breaking a promise throws us back two steps. A war throws us back to the start, but half of what was lifted stays.
- The others walk the same path with each other. Their leaders decide by temper; some never will, and the card says so.

**Trade makes friends**
- Each turn a deal runs, both sides like each other a little more. Bigger deals count more, measured by what they mean to each side. Selling somebody what they lack counts double.
- It has its own limit, beside the 30 for friendly acts, and fades slowly once the trade stops.
- The card says it: *"Buys oil from us: +6."*
- Trade that has run for a year counts for the peace path.
- A country thinks twice before a war that costs it its trade.
- It is the same between all other countries.

**An embargo** ends all of this between the two, at once unless it says otherwise:

| What | How |
|---|---|
| Trade agreement, goods, arms orders | end at once |
| Loans | no new ones; the lender may call the old one back, to be paid in 13 turns |
| Investments | frozen: no income, no sale, until it is lifted |
| Bases and passage | end after 4 turns, so that units can go home |
| Allies | each close ally of the sender decides for itself whether to join; the letter names who did |

- **Before we press it**, the card lists what *we* lose: each deal, loan and base by name, and which partners may turn on us.
- **When it hits us**, one letter lists what ended, with **Find sellers** and **Talk to them**.
- Lifting it does not bring the deals back. They must be signed again.
- An embargo throws the quarrel to Sanctions, not further.

---

## 9c. The map shows the work, and the marches

**Paper tags** (picture: `docs/mockups/map/bars.png`, A)
- On every site and factory at work: **icon, name, bar, turns left**. Amber for work; the health bars stay green.
- Paused: grey bar, the reason in red: *"No steel"*, *"No money"*, *"No Power"*.
- Three kinds, told apart by the icon: **building or repair**, **unit**, **research** (the unit's shape with a flask at its corner).
- A click opens the card of the site or the factory.
- Zoomed out: **one tag for each province**, with the count and the bar of what is done next. A click flies there. Farther out still, only what is paused or done next turn stays.
- Tags never lie over each other or over a unit: they move aside, and then gather into one with a count.
- One switch in the map's menu hides them. An enemy's work is shown only when we can see it.

**Icons.** The house in the picture was only a stand-in.
- **Every building, works, base, factory, wonder and unit kind has its own icon**, in the game's one-ink style: a runway with a plane for the air base, an anchor and pier for the naval base, a cotton boll for the plantation, a wall and water for the dam, cooling towers for the nuclear station.
- The same icon everywhere: tag, list, card, notice.
- A check fails if two things share an icon or one has none. **All of them are shown to the owner on one sheet before they go in.**

**Marches** (picture: `docs/mockups/map/arr.png`, A)
- The line through the zones stays, **stronger, with a dark edge and an arrowhead**, and a small tag with the turns at its end. This week's part is solid, the rest dashed, as now.
- **Red** for an attack, **amber** for a march. Ships and aircraft the same.
- Seen at every zoom. Several units on one way share one line with a count.
- No broad arrows.

---

## 9d. Intelligence

**Agents in a country.** On its card, tab **Relation**: **Agents: level 2 of 5**, what we pay a turn, plus and minus. More money climbs faster; without money the level slips back, one step in some turns.

| Level | We know |
|---|---|
| 0 | what everybody knows: treaties, wars, where its bases are |
| 1 | how rich it is, how large its army is |
| 2 | **what it lacks** and what it has too much of. Marked on the trade table |
| 3 | **new purchases**, deals with others, what its factories make and study |
| 4 | **targets**: what stands on its bases, air defences, depots, where its brigades are |
| 5 | **plans**: whom it means to threaten or attack, and how far a quarrel will go |

- A closed state and a strong service there make it slower. An embassy, a border and allies who share make it faster. All of it is shown.
- What we learn comes as **one report a turn**: *"India bought 18 jets from France."* Old news is marked with its age.
- An attack on a target we know well goes better than one on a guess.

**Being caught**
- Before we pay, the card says the danger: *"About 1 in 30 a turn."* A higher level and a hurry make it greater.
- Caught: **relations fall, Standing falls**, the level drops by two, and an open quarrel may climb one step (9b).

**Our own service**
- One figure under Government: **Guard**, money a turn. It catches agents working against us, and makes theirs slower.
- Caught, a letter with a face: *"An Indian agent in the ministry."* Choose: **expel**, **make it public** (they lose Standing), or **hold for a trade** (it becomes a row on the trade table).
- A page lists what we believe others know of us.
- The others spy on us and on each other by the same rules.

What exists already (theft, sabotage, uprisings) stays, and needs a level: the higher, the safer.

---

## 10. The rest

1. **Notes are gathered.** One line for each kind and turn: *"India struck 7 times: 2 bases damaged"*, which opens the strike report. The credit note speaks only when a rating has held for 4 turns.
2. **Names.** The earning "Airfield" and "Port" become **Civil airfield** and **Trading port**. The sea fishery moves to Resources, the refinery and the offshore rig to Energy.
3. **Growth.** Find out what took it from +18.6% to −9.2%; show the reasons in one list. Change numbers only if it proves a fault.
4. **Words.** A refusal always holds the button that solves it. A check walks through every refusal of building, recruiting, repair and attack.

---

## 11. Building it

Each slice ends with its checks green, pictures from the running game, and the progress chart. After slices 5, 8 and 11 the owner plays before the next begins.

| # | Slice | Done when |
|---|---|---|
| 1 | **Money and goods, turn by turn** (5b) | no country gets a loan it did not ask for; what is paused costs nothing and loses nothing; the sum of the turns is the price; nothing starts again unasked; every country lives through its first year |
| 2 | **Repair and second hits** (7) | every damaged thing has its button in all three places; a site hit is gone; a repair hit is damaged again |
| 3 | **Resources** (3) | all 29 resources can be worked; no two give the same; nothing is built over one without the question |
| 4 | **Buying and selling** (5) | no purchase happens without an order; the bar equals what the turn does; no country runs dry on turn 1 |
| 5 | **The trade table, and the meeting with a country** (5c, 9) | no act towards a country is left outside the meeting; every act is answered at once, and face, words and tiles follow it; every kind of row can be added, typed and taken off; every offer is answered in the same turn; what they ask for, they accept; nobody ever sells below cost; what is signed is what happens |
| 6 | **Energy and Power** (4) | the grid adds up in every country; none starts dark; each cut hits what was chosen |
| 7 | **Enemy bases** (6) | every base in the world has its mark; nothing on it is told unseen |
| 8 | **Zone battles and brigade strength** (6) | the odds match 1,000 fought battles within 5 points in 100; the order of the great armies stays; the others attack and defend by zones |
| 9 | **The attack flow** (6) | target to confirm in 4 clicks, for each arm |
| 10 | **Factories and placing** (8) | from a new factory to a placed unit without leaving the flow; the launcher from start to end; the pace of building is as before; every country can pay for one study; the board as in the picture |
| 11 | **Orders, the arms market, names** (8, 8b) | an order from letter to delivery, and the paused work goes on by itself; a unit on the market fights until sold; no two units of a country share a name, at the start or later |
| 12 | **The map shows the work, and the marches** (9c) | every job has its tag and every tag its job; no two icons alike; no tag over a unit at any zoom; as fast as now with 200 jobs |
| 13 | **Influence** (9) | every act costs what its tile says; no country is without Influence for long or drowns in it; no dead tiles |
| 14 | **War, peace and trade between countries** (9b) | no war without the steps; India at peace can be reached by the path; an embargo leaves no deal standing; wars counted over ten whole campaigns, before and after, and shown to the owner |
| 15 | **Intelligence** (9d) | each level shows what it says and nothing more; being caught costs what the card said; the others are caught too |
| 16 | **The rest, the guide and the first campaign** (10) | the guide and the first steps teach the new ways; a whole campaign played by clicks alone |

**Limits on every slice**
- Speed as now. Zone battles (6) are the danger: they are timed first, on the greatest war the game can hold.
- The others play by the same rules.
- What a card promises, a check proves.
- Paper look, map table of fixed height, no new 3D piece without the owner's yes.
- Saved rules go up once, at the first slice that needs it; the last playable 0.11.0 stays in `release/`.
- Into `main` only on the owner's word.

---

## 12. My own choices: strike what you do not want

The owner was not asked about these.

1. A **gas station** is added, because Energy has gas in it and only coal had a station.
2. Units cut off in a fallen province give up after **3 turns**.
3. Changing a factory's design **keeps** the old bar.
4. A factory does one job at a time: while it researches it builds nothing, and the bar of the unit waits.
5. War costs **Standing**, not Influence.
6. Prestige is renamed **Standing** on the screen, so that the two numbers are not mixed up.
7. Finished units may wait unplaced for a small upkeep.
8. "Only this one" of each resource (section 3) is my list.
9. A poor country needs at most about three times as long for a study as a rich one.
10. The world fund's rescue came from an earlier word of the owner ("no silent bankruptcy"). It becomes an offer that must be accepted.
11. Going below zero with everything still paid is not free: it costs interest at today's rate.
12. A new campaign opens with the country's real borrowing already signed.
13. A deal to buy pauses with the rest when there is no money. The seller waits 3 turns, then it ends.
14. The steps of a quarrel, their 4 turns each, and the five steps of the peace path are my own shape for the owner's words.
15. A war throws the peace path back to the start, but half of what was lifted stays.
16. Trade also makes a country think twice before a war with its customer.
17. A loan called back by an embargo must be paid in 13 turns; bases and passage end after 4.
18. "At least the cost" holds for us too: the table refuses an offer under cost, and says to use Gift.
19. A unit on the arms market stays on the map and may fight until it is sold.
20. The first payment for work to order is proposed at a third; it can be changed on the table.
21. The five levels of agents and what each shows, two levels lost when caught, and the three answers to a caught agent.
22. Own name lists for the 30 greatest armies first; the others by style.
23. All numbers of sections 3, 5b, 9, 9b and 9d are first numbers; the slices measure and move them.
24. The meeting is built together with the trade table in slice 5, not in slice 13: they are one stage.
25. Stopping the offices costs 3% of the taxes and makes building 25% slower.
26. Buyers take bonds up to 5% of a year's output at once, once a turn, or up to 0.4% of it every turn.
27. A new campaign's opening bond order ends after 52 turns; a letter says so.
28. **Gold** lowers the interest we pay. The game has no prices that rise, so it cannot steady them.
29. Most of the one things a resource does have a limit for the whole country, so that a large country does not get it all for nothing (`config/ores.ts`).
30. The new works borrow the drawings of works alike (a nickel mine looks like a copper mine) until the owner approves new pieces.
31. A deal we signed waits when our money is short, and goes on by itself when there is money again: it is one paper already signed, not a new work.
32. A new campaign opens with up to three sellers for each good we buy, on terms of 18 to 52 turns, so that they do not all end at once. Our people and firms go on paying for what they use.
33. A country that dislikes us (regard under −30) sells us nothing. A cool one asks up to a quarter more. This holds alike on the market page and at the table; uranium still comes only from close friends.
34. So much a turn is sold only out of what a country makes beyond its own use.
35. A good costs us 70% of its world price in our own books: under that, the bar on the paper turns red.
36. Lines signed on one paper stand and fall together. Ending one ends all, and what we had for nothing is paid back.
37. A gift warms by its worth against a usual gift, and never more than twice as much.
38. An ultimatum and a private demand are answered across the table at once, not a turn later.
39. Asylum stands under Pressure, because it angers them. The blockade of their ports is a tile under War and peace; it can still be ordered at sea as well.
40. Until slice 15 "Our agents there" in the meeting holds the page of the secret service as it was.
41. Power starts from what each country really used and made: 3,385 GW in the world, Pakistan 18.3 of 19.1. What a country could make beyond that stands idle at first, a little where the real country is short, more where it is not.
42. When it is short and nothing was chosen, works and mines go without first; then arms works; the towns last.
43. New stations: gas (new: quick, half as dirty as coal, 28K t of Energy a turn a GW), coal (40K t), nuclear (one uranium a turn), sun, wind, dams, wind at sea. Power nobody needs burns nothing, and clean Power spares the Energy of the old stations.
44. Dark towns: up to 0.8 unrest a turn in every province. Idle works: up to 12% of the country's output. Radar and shields go blind under half their Power.
45. Power is bought at the table by the gigawatt, about $11M a turn each. It takes a trade treaty and land that touches; at most three tenths of what a country needs may come from abroad.
47. Every base has a slip of paper in its country's colour with the sign of its kind; ours too. The number beside the sign is how many units stood there when we last saw it; it fades after a turn and goes after eight. Submarines are never told.
48. We see a base from our own ground beside it, by radar (aircraft and ships, not camps), by a drone or a flight, from orbit and through agents (the last two as good as our intelligence on that country).
49. **Send a flight to look** stands on every base of others: a drone or a jet, once a turn each, at once. Each battery that covers the place brings it down 2 times in 10, together at most 6 in 10; in peace they mind it (3 points, 6 when they shot it down).
46. The gas station uses the picture and the model of the coal station until the owner has seen its own.
50. A brigade's worth is compared by what it is (its models, its training, what it is paid), not by the whole budget shared among fewer brigades. The widest gap between two brigades of the same kind is about 2 times; it was 42.
51. An army has at least the brigades its size of country needs, so that no great economy stands there with a handful.
52. In a fight the side that is beaten breaks off after losing about a third; a stormed town is held to the half.
53. Dug-in defenders have an edge of about a third. Two against one on open ground is no sure thing.
54. The others attack when they reckon on about 8 in 10, take the thinnest place first, and leave in the towns only what an enemy beside them calls for.
55. Provinces with more than 1.5 million people in one town: the town must be ringed or stormed.
56. A garrison shut in with food keeps its town. After a week, when it is clearly stronger than the thinnest part of the ring, it goes out against that, and one brigade minds the town. With nothing left to eat it breaks out.
57. Missiles are kept back when an aircraft would hit about as well: a missile fired is gone.
58. The main zone of a province has a small star; whoever takes it has the province.
59. No peace of ours is signed without our own signature, also when all our allies have agreed.
60. A shot from afar lands at once and cannot be undone; an attack by land or a sailing can be taken back until the turn ends.
61. A heavy week of war may use half of each picture's time (it was four tenths), so that it does not take longer to watch.
62. A missile factory makes missiles by the salvo of 10 (interceptors too), so that a bar always ends in something you can fire.
63. Soldiers, guns and launchers may be placed on any free zone of ours that our supply reaches; ships and squadrons go to their bases.
64. Research in a factory costs 8% of what the country earns, at a pace of 0.6 to 1.8. Pakistan's longest is 96 turns, stealth bombers and supercarriers, about $101M a turn.
65. The board shows goods and bases as steps only while one is missing; what is there needs no words.
66. The crew of a new unit takes one turn: it stands the turn after it is placed. A unit waiting in the store costs a tenth of its upkeep.
67. "Then" on the board has a third choice, Without end, for missiles and ammunition.
68. Orders are for whole units: nobody makes one tank.
69. Naval reactors have a card of their own on the shipyard's board, so that the way to submarines can be seen.
70. The small bars over the factories on the map come with slice 12, with the rest of the tags.

**From building slice 11**

71. An order pays a third at signing, the rest in equal parts while the factory works on it.
72. A lent factory goes back to its own work without setting up again: its tools were only put aside.
73. An order whose factory is lost is taken over by an idle one of the same kind; with none idle a notice asks us.
74. Called off by us, all they paid comes back to them. If they stop paying, we wait 13 turns, then keep what was paid at signing.
75. The price of what we put up is ours and does not fall by itself. The others' prices fall by 1.5% a turn nobody comes, down to 60%.
76. A buyer finds a thing worth 90 to 120% of its fair price, 15% more if he has none of the kind; up to 1.35 times that he bids lower, above it he only looks.
77. One buyer writes a turn at most. Told no, he asks for the same thing again after eight turns at the earliest.
78. Whoever is at war with the buyer, or his rival, thinks 5 less of us for the sale. The letter names them.
79. The market is not empty on the first day. At most four things of one kind are on it at once.
80. A buyer's letter, and an order for our factories, lie open on the table like any question. Other offers lie together in the pile.
81. A country whose list of names runs out goes on with its towns, then with "Barak II". Militia and satellites have no name of their own.
82. The new icons are in the game (in `main` with the rest) only, so that they can be judged in the game. The sheet is `docs/img/clear-play/12-icons.jpg`: strike any and it is drawn anew before `main`.
83. A great project keeps the mark it had; its ring turns grey with a "!" when it waits.
84. A factory that is being set up for something new shows that on its own tag. What the universities study hangs at the capital.
85. An enemy's march is a dark line with a red edge, so it is never taken for ours. The odds of our attack are a strip of colour on its tag.
86. While a zone is being picked in a province, that province's tags stand back.
87. A notice about one thing carries that thing's icon. A card that holds several keeps the icon of its kind.
88. A campaign begins with 30 Influence, and no country earns less than 1 a turn, however the world treats it.
89. What the table does not name: hand people back, stop recognising, press the smugglers, and every demand (asked quietly, with a threat, or an end to a programme) 3; ask for help 4; recognise and host peace talks 6. A pretext: a claim 3, a border quarrel 4, a staged incident 8.
90. A treaty is paid by whoever proposes it, and only when it is signed. Agreeing to what others ask costs nothing.
91. The other countries keep about 40 back and spend the rest on courting those they want on their side, by our acts, prices and rests. Without it nearly all sat at 100 all year; with it 1% of the time.
92. A country counts as a friend at over +30; the others recount theirs every fourth turn, ours is counted at once.
93. A government that means war carries its quarrel through by itself, a step every four turns at the fastest, waits while the odds, the trade or a pact speak against it, and gives the war up when the quarrel cools. One that only dislikes us goes on by how much, how bold it is, what it would lose, and how far we have come on the way to friendship.
94. A Crisis is only between neighbours or old rivals. Sanctions by a crowd, or by a country no army could come from, are no quarrel of their own.
95. What calms a quarrel also makes the other side leave it alone for 13 turns; one that cooled by itself rests for 26. Between two others a kind word is lost on one that is set on war.
96. A refused demand alone is no reason for war, but it does not wipe out a better reason that was there before it.
97. Skipping costs us 4 Standing for each step, and the world thinks 2 less of us for each.
98. The way to friendship is open between countries with an old rivalry on record or whose alliances stand against each other. The steps cost 6, 5, 5, 6 and 6 Influence. A very bold and cold leader never agrees, and the card says so.
99. The old dispute is settled by drawing the border as it is, by money, or by one province of ours beside them. The card names the sum that would be enough.
100. Trade warms by its share of what a country makes in a turn, up to 15 on top of everything else; a third is left a year after it stops.
101. On an embargo, close friends of the sender join if they like it well (45), do not like us, and would lose almost nothing. They never bring in their own friends.
102. A base of ours on their land: we are told to leave in 4 turns, and staying gives them a reason for war, as before.
103. One danger for everything our agents do: from about 1 in 300 a turn at level 1 to about 1 in 30 at level 5 against an ordinary service; hurrying them makes it greater. Both are on the page before you pay.
104. The first four levels take 3, 5, 8 and 12 turns and the fifth 18, longer in a closed country and against a strong service. Money buys the level, and one level further hurries it.
105. Secret operations need a level: lies 1, an election 2, stolen knowledge, bribes and rebels 3, sabotage and killings 4, a coup 5.
106. What we once saw stays on the page with its age; nothing is made up for what we do not see.
107. A prisoner can be sold back to anybody, also to a country that will not deal with us in anything else: against money, or one of ours for one of theirs.
108. The older engine that drew caught spies by chance is gone. It also sent agents of ours nobody had ordered. There is one engine and one list now.
109. A unit nobody has seen cannot be aimed at: level 4, a radar, a satellite or troops beside it show it. Strikes on a country where we are at level 4 or deeper land 15% harder, theirs on us too.
110. The credit note comes when a new rating has held for four turns. The strikes of one turn on one side are one line, ships included.
111. **Growth, +18.6% to −9.2%: no fault, no number changed.** Traced in your save: the high figure was belts of factories, a boom in exports and credit for farms together; then India attacked, and a war takes about 14 points at once. The list "What moves our growth" now adds up to the figure.
112. A refusal stands beside one button. Where only time or another unit helps, the button says so ("See how far it is", "Pick another unit").
113. Five first steps instead of three: a figure, a place, a factory, a neighbour, End turn. Two short lessons more, each once: the first finished unit and the first war. All of it can be turned off in Settings.
114. Everything that makes fuel or electricity stands under the tab Energy.
115. An alliance is a promise to fight for somebody: each one a country has makes its next one harder to give. Without it, 149 pairs were allied after eight years; now 36.
116. The other countries court each other every other turn, and count anew who likes them once in twelve turns. That is a saving of time; nobody will see it.
