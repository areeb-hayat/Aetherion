# Deals dictionary (generated: `node scripts/combat-dict.mjs`; the table is `config/dealsDictionary.ts`)

Every number the deal desk reads (D4). Time is turns (a week). Prices of goods are the market's and prices of units the recruiting desk's; this table says how another country weighs them. The checks `deals:` hold the table to the rules below.

## Rules this table obeys

1. **Nobody signs below their floor.** A deal must bring them at least 95% of what they give, in their own eyes, however friendly they are.
2. **Counters are real.** Every counter is a deal they have already agreed to; bargaining ends within 3 rounds.
3. **Loans cannot be farmed.** Lending never brings more than 0.5% a year above the safe rate (3%) once defaults are counted, and nobody lends on borrowed money.
4. **Closeness gates hold.** What is refused for closeness names the regard or trust that is missing.
5. **Knowledge is cheaper bought than found, never a gift** (at least 5% of the cost of finding it out).
6. **The same save gives the same answer.**

## How close

The step is the lower of what regard and trust allow.

| Step | Regard from | Trust from | Share of their spare goods | Share of their reserves at once | Share of the largest loan | Units in one order | Turns a standing deal may run | Turns a loan may run |
|---|---|---|---|---|---|---|---|---|
| Hostile | below that |  | 0% | 0% | 0% | 0 | 0 | 0 |
| Neutral | -30 | 20 | 25% | 5% | 0% | 0 | 13 | 0 |
| Friendly | 30 | 40 | 50% | 15% | 40% | 2 | 26 | 208 |
| Close | 50 | 50 | 100% | 30% | 75% | 4 | 52 | 416 |
| Ally | 62 | 55 | 100% | 40% | 100% | 8 | 104 | 520 |

Sharing a bloc counts as 8 regard, a pact to fight for each other 12; their fear of us above 40 counts 0.25 a point, up to 12.

| What | Needs |
|---|---|
| Oil | Friendly |
| Gas and coal | Neutral |
| Food | Neutral |
| Materials | Friendly |
| Rare materials | Friendly |
| Uranium | Close |
| Ammunition | Friendly |
| Steel | Neutral |
| Aluminium | Friendly |
| Electronics | Friendly |
| Explosives | Friendly |
| Money | Neutral |
| A loan, either way | Friendly |
| A vote | Friendly |
| Sanctions on a third country | Friendly |
| A debt forgiven | Friendly |
| A duty dropped (S8) | Neutral |
| Sanctions, a sales ban or a closed border lifted (S8) | Neutral |
| A technology | Close |
| The right to build a design | Close |
| Working on a technology together | Ally |
| Non-aggression pact | Neutral |
| Trade treaty | Neutral |
| Transit treaty | Friendly |
| Defence pact | Close |
| Alliance | Close |
| A leased base (S7b) | Close |
| Weapons up to generation 3 | Friendly |
| Weapons up to generation 4 | Close |
| Weapons of a newer generation | Ally |
| A technology of 1200 points or more, or from 2028 on | Ally |

## What they ask on top

Added to an even trade, never below the floor and never above 80%. The premium for regard is the market's own.

| Why | Adds |
|---|---|
| Only just close enough | up to 10%, gone 15 points above the line |
| A greedy leader | up to 10% |
| A clean leader and a close friend | -5% |
| A cautious leader: more than 26 turns, or a far-off alliance | 8% |
| A believer in our kind of rule / the opposite kind | -3% / 5% |
| A rival | 15% |
| Sanctions between us | 25% |
| The same enemy | -5% |
| They are at war | 10% |
| They depend on us, or we on them | up to 5% either way |
| A friend of theirs objects | 5% |
| The mood of the season (13 turns) | up to 3% either way |

## What things are worth to them

Cash is worth 105% to a treasury with under 8% of a year's income in it and 95% to one with over 50%. Oil, Materials, Ammunition are worth 20% more to a country at war. A point of goodwill is 0.1% of a year of their income; money can buy up to 15 points towards a treaty, 40 towards a vote and 15 towards a base. A favour of ours is worth 30% of the points at stake.

Governments ask at home about large deals: 1 turn from 0.4% of a year's output, 2 turns from 1% of a year's output, 4 turns from 3% of a year's output; a cautious leader 1 more.

## Word given

An offer worth under 60% costs 3 regard with a proud leader, once in 8 turns. Breaking a standing deal costs up to 10 trust and 4 of our name. A promise lasts 52 turns; broken, it costs 15 trust, 8 regard and 6 of our name. Refusing a creditor a favour costs 4 regard and 3 trust.

## Loans

The rate is the borrower's market rate, 2% more in a war, 1.5% more when its government stands below 40, up to 3% less for a friend; a pledge takes 40% off the part above 3%. Paid off inside 52 turns it costs a fee of 1%. Repaid in full: up to 4 regard. A missed turn costs 2 trust, 1 regard and 0.5 prestige; after 3 they offer new terms (1.5 times as long, 2% dearer), after 13 the debt is broken. A creditor may ask a favour every 26 turns.

A borrower of ours that stops paying: new terms keep 40% of the debt; making it pay takes 30% in goods and costs 10 regard; forgiving it earns 6 regard for each hundredth of its yearly output, 25 at most.

## Bases on their land (S7b)

A lease gives us one zone of a province: the host may not build on it, earn from it or station in it, and only we use the base. One base of each kind in a country. Up to 208 turns from a Close country, 520 from an Ally; never under 26. The least rent is what the ground earns them (25% of the province's output, by the zone's share of its area) plus what they mind, 50% of a point of goodwill for each point of regard short of 25 (30 fewer for an ally, 8 more a size), and never under $20M a size a year, with what they ask on top.

| Base | To build: post / base / large | To run a year | Units it holds |
|---|---|---|---|
| Air base | $400M / $640M / $880M | $60M / $96M / $132M | 1 / 2 / 3 air units |
| Naval base | $600M / $960M / $1320M | $90M / $144M / $198M | 1 / 2 / 3 ships |
| Garrison and logistics hub | $250M / $400M / $550M | $40M / $64M / $88M | 2 / 4 / 6 brigades |

Resentment grows with the size and with every unit of ours in the country, whichever kind. Below -35 regard without a pact they tell us to leave within 3 turns; 10 points better and they think again. 3 turns of unpaid rent end the same way. Staying past that costs 20 regard and 15 trust with them, 6 regard with each of their allies, and gives them a reason for war. Leaving early costs up to 13 turns of rent. A new owner of the land keeps the lease from 25 regard. Striking an enemy's base on neutral land costs 15 regard and 5 trust with the host and gives it a reason for war.

Moving to a base: aircraft fly up to 2 times their combat range in one hop and hop between our own bases, 1 day to pack and 1 a hop; ships and brigades take the time their route takes.

## Units and knowledge

A unit costs the maker's own price plus 10% / 20% / 35% by the closeness its design needs, 15% more when we are at war. 6 are built at once; delivery adds 2 turns, their own war 4. Older designs come out of their ranks at 65% of the price if they have 8 for each one asked. With no base free for 26 turns, the order is lost.

A technology costs 10% of what finding it out costs ($400M a point) and takes 25% of the time to learn, between 8 and 104 turns. A design costs 4 units' price and 26 turns. Partners share all their research on a joint technology. A theft works 70% of the time at full reach, and takes 1.5 times as long to learn; caught, it costs 10 trust and 2 prestige besides what any exposed operation costs.

They make us an offer when they have one we would sign: each stands 3 turns, 4 at most at a time; a country that asked does not ask again for 13; every 6 turns it is about something other than goods.

## For the owner to rule on

Set by calibration, not by a spec line; change any of them in the table and the checks still hold the rules above.

- **Oil, metal and ammunition need Friendly** (regard 30, trust 40). The open market still sells them to anybody; only a fixed deal is gated.
- **What a debt broken costs the lender**: 60% of what is owed.
- **What knowledge costs**: 10% of finding it out.
- **The markup on weapons**: 10%, 20%, 35%.
- **What a point of goodwill is worth**: 0.1% of a year of their state income.
- **How long a promise binds**: 52 turns.
- **What a host's land is worth**: 25% of the province's output for its share of the area, and at least $20M a year.
- **How many units a leased base holds**, in the table above.
- **A lender will not lend to somebody who is lending** and the other way round: the plainest way to stop loans being farmed.
