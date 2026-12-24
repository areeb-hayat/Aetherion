# Spec: open market, trade contracts, trade blocs

2026-12-19. **Documents first: nothing here is built yet.** Sim = claude-darth, screens = UI session.
Numbers marked **(m)** were measured on `public/data/world.json` with the game's own modules; **(pick)** are our choices, kept in config.
The sim read for this is darth's stockpiles commit `be3df30` (2026-12-19; pin P-069). Open questions for the owner are at the end; the spec follows the recommended answer until they say otherwise.

## 0. The owner's words (binding)
- "whenever we extract them, we gain some per turn and then there would be deductions based on our usage and we would have a maximum storage for surplus and we wont have it exceeding that."
- "suppose there is an oil rich country, it should be able to put its excess oil on the market, and there should be a standard rate (more people putting their stuff on market drives the price low, fewer sellers can mark it up high) and then as a player i would have the option to set rate based on standard, could increase/decrease and then put on market and some ai who needs it would be able to purchase it on that price, i would get money and they would get oil. this goes for all resources."
- "i could also make specialized trades with countries that for a certain amount of money per turn, they would give me certain amount of resource per turn. and if that country puts an embargo on us, the trade deal would end."
- "make a complete plan for the open market and specialized trade and trade bloc logic and start building only after spec is completed and verified."
- Earlier: trade "should cost money or barter". Moving troops and missions cost resources, not money. Provinces consume resources to keep industry going.

## 1. Words used
| Word | Means |
|---|---|
| Unit | What one deposit point makes in one turn (one week). Already in `config/stockpiles`. |
| Depot | A nation's stock of each of the 6 resources. |
| Spare | What can be sold: own-made goods not needed for this turn's use, the reserve, or a contract. |
| Listing | An offer on the open market: resource, amount per turn, price step, length. |
| Buy order | "Keep me supplied": buys what is wanted automatically, up to a top price. |
| Wanted | This turn's gap (use − own making − contracts in) plus 1/8 of whatever the depot is below the 8-turn reserve. |
| Contract (deal) | Two countries, fixed goods and payment every turn, for a fixed number of turns. |
| Standard price | The going price of a resource this turn, the same for everyone. |

Market members are **sovereign states** (`sim/sovereignty.isSovereign`; 228 of 276 map entries (m)). A dependency's making and use count inside its sovereign's depot.

## 2. What happens to today's automatic buying
`sim/stockpiles.computeFlows` now fills every shortfall free from an invisible world pool (`bought`).
- **That free pool is removed.** Nothing arrives without a seller.
- It becomes the **buy order**: real purchases from real listings, paid in money. AI nations always have one. The player's starts **on** (top price standard +15% (pick)) and can be switched off per resource.
- The player's **listings also start on** (all spare, standard price, until stopped). Without this, a Russia that never opens the trade screen would remove 46% of the world's spare gas and coal (m).
- `StockRow.bought` stays, and now means "arrived from the market last turn".
- The world still balances: making equals use at year zero (OIL 3,278 · POWER 7,452 · FOOD 28,862 · METAL 14,377 · RARE 2,028 · URANIUM 688 units; darth's calibration, confirmed (m)).

## 3. One turn, in order
Runs inside `tickStockpiles`, once per turn, for every turn (no batching several turns with one set of flows).
1. **Close** contracts and listings that are no longer allowed (war, embargo, cut ties, state gone, term over).
2. **Extract**: deposits held, as today (occupied ground 0.4, blockade and damage cuts).
3. **Contracts** deliver and are paid, in the order signed. A promise comes before the supplier's own use.
4. **Market**: buy orders are matched against this turn's listings at this turn's prices (section 6).
5. **Burn**: provinces, industry, forces. Take **this turn's own making first**, then imported stock, then own-made stock. (So importing never piles up goods you could sell.) What cannot be met is the shortage.
6. **Cap**: anything over the depot limit is lost, imported goods first.
7. **Shortages bite** and notices go out (darth's rules, unchanged).
8. **Set up next turn**: AI listings, then standard prices (fixed until the next turn), AI offers, term counters.

Between turns the player can list, cancel, buy a listing or sign a deal. A direct purchase moves goods and money **at once**, at the fixed price.

### Storage and overflow
- Cap per resource = `26 turns × max(made, used)` (`STOCK_RULES.capTurns`, pick). Opening stock = 8 turns of use (pick).
- Listed goods stay in your depot and count toward the cap. They are **not** locked: own use comes first.
- Step 4 sells before step 6 trims, so listed stock gets its chance before being lost.
- A purchase larger than the room left is refused. A contract delivery over the cap is still paid for and the excess is lost (the screen warns).

## 4. Listings
| Rule | Value |
|---|---|
| Who | Any sovereign state with spare goods. |
| How many | One listing per resource per nation. |
| Amount per turn | Up to spare = own-made stock + this turn's making − this turn's use − contracts out − reserve. |
| Reserve | 8 turns of use (pick, = `startTurns`). Uranium (no baseline use): player 0, AI its opening stock. |
| Screen choices | All spare · Half · Quarter (stored as a share, so it follows production). |
| Length | 1 · 4 · 13 · 26 turns · until I stop. |
| Cancel | Any time, at once, free. |
| Price | A step on the standard price: −30% · −15% · standard · +15% · +30% · +50% (pick). Follows the standard each turn. |
| Partly sold | The rest stays listed. Nothing is charged for listing. |

A resource is never bought and sold at once: in a turn where it is wanted, or a contract brings it in, its listing offers nothing. (So both defaults can be on.)

## 5. Standard price
```
standard = P0 × clamp( basketIndex × (wanted / offered)^0.5 × (N0 / N)^0.5 , 0.45 , 3.2 )
```
- **P0**, price per unit at the start = world value of the basket's deposits ÷ world points ÷ 52.2 weeks, using `sim/market.marketScale()` (0.4403 (m)), then × **0.28**, the state's cut (`config/economy RESOURCE.royalty`; see question 1).
- **basketIndex** = `sim/market.priceIndex` of the basket's deposits, weighted by world points. War shocks and long-run scarcity come with it for free.
- **offered** = units listed by everyone. **wanted** = everyone's wanted total this turn (section 1).
- Uranium has no everyday use, so its wanted/offered part is always 1; only the seller count and the basket index move it.
- **N** = sellers listing at least 1% of the world's making of that resource (tiny listings do not count). **N0** = the same count on day one, saved with the campaign.
- Exponents 0.5 (pick). Band 0.45 to 3.2 = `MARKET.bounds`. Nobody selling: no price, shown as "No sellers".
- The asked price of a listing **never** feeds the standard.

| | OIL | POWER | FOOD | METAL | RARE | URANIUM |
|---|---|---|---|---|---|---|
| P0 at full world value (m) | $7.59M | $3.58M | $1.25M | $2.03M | $4.68M | $4.05M |
| **P0 used (× 0.28)** | **$2.13M** | **$1.00M** | **$0.35M** | **$0.57M** | **$1.31M** | **$1.13M** |
| N0 (m) | 11 | 7 | 7 | 9 | 16 | 18 |
| Spare world total, units/turn (m) | 2,201 | 3,472 | 11,735 | 7,986 | 1,175 | 681 |
| Short world total (m) | 2,194 | 3,460 | 11,718 | 7,991 | 1,179 | 0 |

### Worked examples: oil (P0 $2.13M, wanted 2,194, N0 11, basketIndex 1)
| Situation | offered | N | factor | price per unit |
|---|---|---|---|---|
| Day one | 2,194 | 11 | 1.00 | $2.13M |
| Glut: 4 new sellers | 2,900 | 15 | 0.74 | $1.58M |
| Russia stops selling (572 units (m)) | 1,622 | 10 | 1.22 | $2.59M |
| Saudi, Libya, Algeria gone (548 units (m)) | 1,646 | 8 | 1.35 | $2.88M |
| One seller left with 500 | 500 | 1 | 6.95 → 3.2 | $6.80M |

In "Russia stops selling", a player listing at +15% asks $2.98M.

## 6. Who buys what (matching)
For each resource:
1. Buyers in order of **fewest turns of cover**, ties by id.
2. Pass 1: buy from **trade bloc partners**. Pass 2: the whole market.
3. Within a pass take the **lowest delivered price**, then the nearest, then by id.
4. Stop when the need is met, the money limit is hit, or every price left is above the top price.

No randomness, so a reloaded game trades the same way.

**Delivered price** = listing price × (1 + 0.04 × distance) (pick) × 1.25 if either side sanctions the other (pick).
Distance = `sim/war.reachBetween`; 0 across a land border (`store/tradeViews.borderNations`). Median pair 1.05, 99th percentile 3.25 (m), so freight is about 4% to 13%. Freight and surcharge are paid by the buyer and go to nobody.

## 7. Who may trade with whom
| Between the two | Market | Contracts |
|---|---|---|
| War (either side, allies included: `mapSides`) | No | End at once |
| Embargo, **either direction** | No | End at once |
| Ties cut | No | End at once (question 4) |
| Sanctions | Yes, +25% | Continue at the signed price; new ones priced +25% |
| Blockade, no land border | Only the open share arrives: `(1 − blockadeShareOf(buyer)) × (1 − blockadeShareOf(seller))` | Same; you pay for what arrives; the deal does not end |
| Distance | Never blocks, only costs freight | Never blocks; the partner asks more (section 9) |
| Cool or hostile opinion | Market: no effect | Higher premium or refusal (section 9) |

## 8. AI nations
AI has **no treasury**. AI-to-AI trade moves goods only. Money moves only when the player is one side.

**Listing** (each turn): all spare goods. Price step, first match:
| Situation | Step |
|---|---|
| N ≤ N0 ÷ 2 | +30% |
| N < N0 | +15% |
| offered > 1.25 × wanted | −15% |
| otherwise | standard |

**Buying**: it wants what section 1 says (the player's buy orders want the same). Top price by how urgent it is:
| Turns of cover | Pays up to |
|---|---|
| 8 or more | standard |
| 4 to 8 | +15% |
| 1 to 4 | +30% |
| under 1 | +50% |

Above that it **refuses** and does without. What counts is the listing's step plus any sanction surcharge; freight only affects which seller is picked. The player's buy order top price works the same way.
**Money limit on what it pays the player** per turn, market and contracts together: its gap valued at P0 + 5% of its weekly revenue (`sim/nationLedger`) (pick). It saves nothing between turns, and it **pays money only for goods it is short of**, so it cannot be milked.
AI nations do not sign contracts with each other; the market is enough.

## 9. Contracts (specialised trades)
`give` = what we hand over each turn, `get` = what we receive. Money, goods (barter) or both, on either side.
- Length 4 · 13 · 26 · 52 turns. Length 1 is a one-off swap, done at once.
- Price is **fixed at signing** for the whole term. Goods and payment move in the same turn: nothing is ever paid ahead.
- A supplier may only promise goods it **makes spare** each turn (mined − used − already promised). A one-off may also come from stock above the reserve.

### How the partner answers (`tradeQuote`)
1. Allowed at all (section 7)?
2. Does it have the goods (rule above)?
3. Is `value(give) ≥ value(get) × (1 + premium)`? Value = money + goods at today's standard price. Goods it is short of count 100%, others 75% (pick). Goods it has no room for count 0. Distance and sanctions raise what it asks: multiply the right side by `(1 + 0.04 × distance)`, and by 1.25 under sanctions.
4. If **it** pays money: only for goods it is short of, no more than the gap, within its money limit (section 8).

| Its opinion of us (`STANCE_BANDS`) | Premium (pick) |
|---|---|
| 60 and up | −5% |
| 30 to 59 | 0 |
| −10 to 29 | +10% |
| −30 to −11 | +25% |
| below −30 | refuses |

**Counter**: if it refuses only on amount or price, it returns `counter`: the amount cut to what it has spare, and the money raised to what it needs (rounded up to $1M). The player may accept (sends those terms) or drop it.
It does not counter when trade is not allowed or it has nothing spare; it says why in plain words.

### What ends a contract
| Cause | When | Extra |
|---|---|---|
| **Embargo, either side** | the moment it is imposed | nothing more moves; notice names who did it |
| War | the moment it is declared or joined | |
| Ties cut | at once | |
| Non-payment (money or goods) | that turn | nothing delivered that turn; partner opinion −6 (pick) |
| Supplier cannot deliver in full | that turn | pay only for what arrived |
| A side stops being a sovereign state | at once | |
| Player cancels | at once | partner opinion −6 (pick) |
| Term over | after the last turn | notice 2 turns before, with "renew" |

"At once" means the sim listens to `useDiplomacyStore` changes and also re-checks at step 1.

## 10. Trade blocs
A trade bloc is any club with the `FREE_TRADE` programme (`store/orgStore.allOrgs`): **EU (27), GCC (6), ASEAN (10), BRICS (9)** (from `blocs.json`) and any the player founds ($50M, invitees need opinion ≥ 10; already built). NATO, CSTO, Five Eyes and the Arab League are not trade blocs.

| Members get, among themselves | |
|---|---|
| First claim | Pass 1 of matching. |
| No freight | Freight 0. |
| Friendlier contracts | Premium from one band higher. |
| No embargo | A member cannot embargo a member ("Leave the EU first"). Applies to AI too. |

- Sanctions among members (a UN vote can do this) still add 25%.
- An outsider's embargo on one member stops that pair only, not the whole bloc.
- War between members ends trade between them; war beats bloc.
- A bloc vote to sanction an outsider uses the existing `COORDINATED_SANCTIONS` code: surcharge, not embargo.
- **Joining and leaving**: founded clubs work today. The four real ones cannot be joined or left (`ADMIT` returns early for seeded clubs; `leave` only reads founded ones). Fix: keep added and removed members in `orgStore`, joined by the existing vote; leaving costs the existing −12. Market rules read `allOrgs`, never `blocs.json` directly. (question 6)

## 11. AI offers to the player
- At most **one new offer per turn** and one open per country (pick). Lapses after 2 turns. Saying no costs nothing.
- From a country with opinion ≥ −10 and allowed to trade, either:
  - **to buy**: it is short of something we have spare (largest shortage first), or
  - **to sell**: we are short (under 8 turns of cover) and it has spare.
- Terms: 13 turns, amount = the smaller of the gap and the spare, money at today's price with the premium of section 9 (mirrored when it is the buyer).
- Shown in the Inbox.

## 12. Money
- Paid and received through `spendTreasury` (negative adds).
- **Imports are paid in full** (since 2026-12-24, in place of the import allowance). People and firms go on paying the state what the country's normal imports cost when the campaign began (grown with the economy), for as much of it as reaches them.
  - At the start the two cancel out, so day one breaks nobody.
  - Dearer goods hurt. A new well or farm shows in the treasury, because we buy less and are still paid the same.
  - Goods that do not arrive are not paid for by anyone.
- **Real amounts.** Units are real ones: thousands of barrels of oil, thousands of tonnes of food and metals, tonnes of rare materials. Prices open at real prices (oil $75 a barrel). `config/realGoods.ts`.
- **Others' budgets.** What a country earns and pays on the market counts in its budget. Its state gets half of what its sellers take. A country whose gap passes 6% of output saves; above 1.5% it gives nothing new away.
- Sales are new income. Royalties on extraction stay as they are.
### What the price level means per turn, buying or selling everything (m)
| | Weekly revenue | Import bill at 0.28 | at full value |
|---|---|---|---|
| Japan | $33.2B | 4% | 14% |
| USA | $139.7B | 2% | 9% |
| India | $12.2B | 20% | 70% |
| Pakistan | $1.26B | 26% | 94% |
Sales at 0.28: Russia +48% of revenue, Brazil +17%, Saudi Arabia +14%, Australia +13%.

## 13. Exploits and how each is closed
| Exploit | Closed by |
|---|---|
| Buy low, sell high | Bought or bartered goods are marked **imported**: never listed, never sent on a contract or barter. |
| Import for own use, sell what you dug instead | Own making is burned before imports; nothing is sold in a turn it is also wanted or contracted in. |
| Dumping unwanted goods on friendly AI | AI pays money only for what it is short of. |
| Money from goods that never arrived | People pay only for the share that reached them; imported goods cannot be sold. |
| Moving the price by asking silly prices | The standard ignores asked prices. |
| Faking many sellers | One listing per resource; under 1% of world making does not count. |
| Phantom volume | Only real spare counts, not the amount requested. |
| Changing the price, then buying in the same turn | Prices are fixed for the turn. |
| Contract, take delivery, embargo to skip payment | Same-turn settlement; nothing is paid ahead; embargo already costs opinion and has a cooldown. |
| Cancel and re-sign for a better price | Cancelling costs opinion. |
| Draining AI money | AI buys only what it lacks, with a per-turn limit. |
| Reload to reroll | No randomness; all state saved. |

**Allowed on purpose:** holding back supply to raise the price (you lose what overflows), hoarding to the cap, locking a cheap contract before a war.

## 14. Code and contract
- `config/stockpiles.ts`: add `MARKET_RULES` (every pick above).
- `sim/stockpiles.ts`: keep making and burning; delete the free `bought` pool; fold dependencies into sovereigns.
- `sim/stockMarket.ts` (new, pure): price, allowed-to-trade, matching, contract answer, AI choices.
- `store/stockTrade.ts` (new): listings, buy orders, contracts, offers, prices, N0, opening gaps, last-turn report. Persisted `aetherion-market`.
- `store/stockpiles.ts`: the only file screens call. **Nothing renamed or removed; additions only.**

```ts
// added fields
interface StockRow { /* ...existing */ imported: number; sold: number; listed: number }
type Result = { ok: boolean; reason?: string; counter?: { give: Offer; get: Offer } };
interface Deal { /* ...existing: id, partner, give, get, turnsLeft */ since: number; arrives: number /* 0..1 */ }

// existing functions, same names
tradeQuote(partner, give, get, turns = 1): Result   // turns is a new optional argument
trade(partner, give, get, turns = 1): Result        // 1 = swap now; >1 = contract
deals(): Deal[]                                     // the player's contracts
cancelDeal(id): void

// new
type Markup = -0.3 | -0.15 | 0 | 0.15 | 0.3 | 0.5;
type Amount = 1 | 0.5 | 0.25;
interface MarketRow { id: StockId; price: number | null; change: number /* vs last turn, 0.1 = +10% */;
  sellers: number; offered: number; wanted: number; says: string }
interface Listing { id: string; seller: string; res: StockId; units: number; markup: Markup;
  price: number; delivered: number; arrives: number; ok: boolean; reason?: string }
interface Sale { res: StockId; amount: Amount; markup: Markup; turnsLeft: number | null }
interface BuyOrder { res: StockId; on: boolean; maxMarkup: Markup }
interface DealOffer { id: string; partner: string; give: Offer; get: Offer; turns: number; expiresIn: number; says: string }
interface TradeReport { sold: { to: string; res: StockId; units: number; money: number }[];
  bought: { from: string; res: StockId; units: number; money: number }[];
  allowance: number; ended: { partner: string; why: string }[] }

marketView(nation): MarketRow[]
listingsFor(buyer, res): Listing[]                  // cheapest delivered first
myListing(res): Sale | null
setListing(res, amount, markup, turns: number | null): Result
cancelListing(res): void
buy(listingId, units): Result                       // spot purchase, now
buyOrder(res): BuyOrder
setBuyOrder(res, on, maxMarkup): Result
offers(): DealOffer[]
answerOffer(id, accept): Result
tradeReport(): TradeReport
```
Writers act for the player's nation. `Offer.money` stays dollars. Every `reason` and `says` is a plain sentence.

### Save and load
- `aetherion-market` is captured automatically (`SAVES.campaignKeyPrefixes`); reset on a new campaign.
- `aetherion-stockpiles` goes to version 2: add `imported` (empty on old saves). Stocks are kept.
- An old save with no market state: default listings and buy orders, N0 and opening gaps measured at load. `dataVersion` unchanged.

## 15. Screens (plain words, at most 7 choices per level)
Entry: click a resource in the top bar (darth/UI's `ResourceRow`). One Trade panel, **3 tabs**.

**Market** (6 resource icons across the top)
- One line: "Oil: $2.1M · 11 sellers · up 8% this turn".
- **Buy**: 5 cheapest sellers (name, price, amount) + "more"; amount; **Buy**. Below: "Buy what I'm short of, up to: Off · Standard · +15% · +30% · +50%".
- **Sell**: Amount (All spare · Half · Quarter), Price (6 steps), For (5 lengths); **Put on market** or **Take off**.

**Deals**: each contract as one line "Saudi Arabia: 100 oil for $230M a turn, 9 left" + Cancel. **New deal**: country, resource and amount, pay with money or goods, length; **Ask**. A counter shows as "They want $260M. Accept?".

**Offers**: AI offers with Accept and Decline (also in the Inbox).

Turn report line: "Sold 214 oil for $455M · bought 80 food for $28M · deal with Iran ended: embargo".

The current stub `TradePanel.tsx` offers an 8-turn term and sorts sellers by depot size; both change to the above.

## 16. Build order
Each slice: `tsc --noEmit` and the checks no worse, one new check (`node --expose-gc scripts/check.mjs --only "market: …"`), commit, pin.

| # | Who | Slice | Check |
|---|---|---|---|
| 1 | darth | Price and who-may-trade (`sim/stockMarket`) | day-one price = P0; the five examples; band holds; asked price has no effect |
| 2 | darth | AI listings + matching; remove the free pool; dependencies folded | peace, year 0 to 20: no resource's unmet world need above 2% (pick); units sent = units received |
| 3 | darth | Player listings, buying, buy orders, money, allowance, views | day-one importer balance unchanged apart from freight; treasury change = sales − purchases + allowance; imports never relisted |
| 4 | UI | Market tab, turn report | screenshot at 1280×720 and 1920×1080, buy and sell by clicking |
| 5 | darth | Embargo, war, ties, sanctions, blockade, freight | one test per row of section 7 |
| 6 | darth | Contracts and counters | one test per row of "what ends a contract"; counter terms are accepted |
| 7 | UI | Deals tab | screenshot; sign, counter, cancel |
| 8 | darth then UI | AI offers | at most one a turn; lapses; accept makes a deal |
| 9 | darth then UI | Trade blocs, joining the real ones | member embargo refused; pass-1 priority; join and leave survive a reload |
| 10 | darth | Exploit bots + save/load | a bot trying every row of section 13 ends no richer; reload gives the same next turn |

## 17. Where today's code disagrees with this spec
1. `computeFlows` fills shortfalls free; its comment says baseline money is already in the GDP model (section 2, 12).
2. `hostileNow` blocks only the **embargoed** side from buying from the embargoer, not the reverse.
3. Depots are per map entry, so dependencies (48 of 276 (m)) are outside the market.
4. `tickStockpiles` makes up several turns with one set of flows; the market must run turn by turn.
5. `store/turns.endTurn` can stop early; such a turn may pass no weekly boundary, so depots do not tick.
6. `sim/trade` (gravity model) separately creates food and goods shortages from sanctions and war. With stockpiles live this punishes twice: keep it for relations and manufactured goods, let stockpiles decide commodity shortages.
7. `sim/market.commodityPosition` already moves GDP with commodity prices; market money comes on top. Left as is.
8. Depot yields follow map deposit points, not real output: the USA is short 416 oil a turn, China 461, and Russia holds 26% of spare oil (m). `config/market PRODUCERS` has real shares (question 7).
9. Seeded clubs cannot be joined or left (section 10).

## Open questions for the owner
| # | Question | Recommendation |
|---|---|---|
| 1 | How dear is trade? Full world value would take 70% of India's and 94% of Pakistan's income. | *Replaced on 2026-12-24: imports are paid in full, and people and firms pay the state for them.* It was: the state's cut (0.28) plus the import allowance. Big sellers like Russia get a lot richer (+48%). |
| 2 | Do buying and selling start switched on? | **Yes, both.** You can change the price or switch them off. |
| 3 | What do sanctions (not embargo) do to trade? | 25% dearer; contracts carry on. |
| 4 | Does cutting diplomatic ties end a contract? | **Yes**, like an embargo. |
| 5 | Supplier cannot deliver one turn: end at once, or one warning? | **End at once** ("empty stock"). |
| 6 | May you join or leave the EU, Gulf, ASEAN, BRICS? And is BRICS a trade bloc? | **Yes**, by their vote; BRICS stays one. |
| 7 | Who is oil-rich: the map's deposits, or real life? | **Real life** for oil, gas, coal and uranium (table already in the code). Darth would need to recalibrate. |
| 8 | Should a bloc member be barred from embargoing a member? | **Yes**: leave first. |
| 9 | Contract lengths fixed (4/13/26/52) or open-ended? | **Fixed**, with renew. |
