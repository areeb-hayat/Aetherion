# Development specs — the dictionary

Source of truth: `codebase/src/config/developments.ts` (what each row does to its province), joined to `config/buildings.ts`, `config/infrastructure.ts`, `config/installations.ts` and `config/overseas.ts` (price, time, ground, national effects). **This file is generated** by `node scripts/dev-specs.mjs`; the check "developments: the document is the table" fails if it drifts.

99 developments, one row each: 87 buildings, 6 slots (per tier), 3 military bases (per level), 3 overseas bases (per tier).

## What the columns say

- **Price** at rich-world rates, before the nation's price level and the ground; **Upkeep** a year as a share of price; **Turns** weeks to build at full pace on neutral ground (a slot or base: its first tier, then its top).
- **Jobs** people it employs once running (slots and bases: per tier or level); while it is built a crew of about 2,000 job-years per $1bn of price works on it. A service (a hospital, a school, a market) is staffed for the people it really serves, not for its size.
- **Growth** points a year it adds to its province's own growth for 8 years after it opens (negative drains it). **Unrest** points on the province's unrest at full effect (negative calms). **Fade** years until the effect has settled to the share shown. **Anger** share of a calm that turns to anger while it is out of service.
- **Output** and **Trade**: share of the province's output and of its trade revenue it adds (config/buildings; a base brings its own local trade). **Stock to build** is materials at 40 per $1bn of price plus the row's own; **Stock a turn** is what it burns while it works.
- **Pays** the class the check holds it to; **Payback** years to earn its price back in treasury money at the reference economy (a province as big as what it serves, in a nation of $12,000 a head).

## The rules this table obeys (held by `scripts/check`: "developments: …")

1. **Scale.** An effect lands on the people the building serves: in its own province `covers` over the province's people (never more than all), in the national indices `covers` over the nation's people. A hospital for two million people moves a small province a lot and a big one little. Two buildings of one kind serve the same people: what they cover together is capped at everyone in the province ("limit by demand"), so a second market in a small town adds nothing, and its staff follow the people served.
2. **The start is not touched.** What a nation starts with (derived slot tiers, seeded bases and overseas postings) is already in its output, tax, growth and unrest; only what is built from now on counts. The world's totals at year zero are the same with and without this table (measured, report in `docs/PLAYTEST_LOG.md`).
3. **No free lunch.** Over its life (60 years) the money a row returns must match its class at the reference economy: years 1.5–15, decades 12–60, service 40+ (never in money). None pays back faster than 0.75 years in a rich nation ($50,000 a head). What a building returns follows what it cost, not how rich the people around it are (scale ×3.42 at $2,500 a head, ×1 at $12,000, ×0.3 at $50,000), so a market pays back in about the same years anywhere.
4. **No row runs away when stacked.** Everything one province can have is capped: jobs at 35% of its workforce, calm or grievance at ±14 points, growth at +3 / −2 points a year (its nation's trend with it stays inside -6..+12%), output and growth lift together at 30% of the province, people drawn in at 20%. Output counts the people a building serves up to 5M.
5. **Unrest and employment are mechanics.** Jobs fill the people out of work first (14% of the workforce in a poor nation, 5% in a rich one); each point of the workforce put into work takes 0.6 points off unrest (at most 6); jobs beyond that draw households in (2.4 people a job, 50% of them come), who join the nation's population. A development's calm fades as the row says and turns to anger when it is bombed, looted or put out of service; a grievance goes when the thing is gone.
6. **Time.** The table's days are realistic (a school about a year, a solar farm about a year, a dam 4–6 years, a nuclear unit 5–7). Buildings are built at `BUILD_PACE` 0.4 of them (at least two turns), and the first three years run at 0.5 rising to full (`EARLY`). `BUILD_PACE` is the one pace for everything built: the six slots and the bases take it too (150 table days for a first tier of infrastructure, scaled by the province's size and the ground, then times 0.4, whole turns, two at least); an overseas posting is a request and takes no building time. A slot's money return follows its price like a building's (`outputScale`), and the special economic zone's tax lift is treasury tax on the province's output. Research perks (config/research) take 10–20% off cost or time; repair costs 35% and takes 40% of building new, and a pillaged building gives 0% of its output.
7. **Military developments are the exception.** They give jobs and local trade (soldiers spend, contractors work) but drain growth or add unrest, and their main product is capacity and strength: a base is a worse neighbour for every level past the first (+25% of its unrest for each level after the first, on every level).

## Buildings

| Code | Name | Group | Price | Upkeep | Turns | Crew | Jobs | Growth | Unrest | Fade | Anger | Output | Trade | Stock to build | Stock a turn | Pays | Payback | Covers | Max | Where | National effects |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TRN-03 | Bridge | Transport | $300M | 2% | 14 | 900 | 15 | +0.1 | -0.2 | none | 50% | 2.1% | 3% | 12 materials | – | years | 3.0 | 1,000,000 | 2 | navigable river | defence -10% |
| TRN-04 | Tunnel | Transport | $1.5bn | 1.5% | 42 | 1,500 | 30 | +0.12 | -0.2 | none | 50% | 0.9% | 4% | 60 materials | – | decades | 24.7 | 1,000,000 | 2 | only mountains, alpine peaks, highlands, hills | – |
| TRN-06 | Supply depot | Transport | $150M | 3% | 7 | 900 | 250 | – | +0.2 | none | – | – | – | 6 materials | 0.5 oil | service | never | 1,000,000 | 2 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | defence +5% |
| RES-04 | Wheat farm | Resources | $300M | 3% | 14 | 900 | 900 | +0.03 | -0.3 | none | 50% | 1.2% | – | 12 materials | – | years | 6.2 | 1,000,000 | 1 | not mountains, alpine peaks, highlands, wetland, swamp, mangrove, tundra, polar ice, desert, rainforest, taiga; deposit: wheat | – |
| RES-05 | Rice paddies | Resources | $300M | 3% | 14 | 900 | 2,400 | +0.03 | -0.5 | none | 50% | 1.2% | – | 12 materials | – | years | 6.2 | 1,000,000 | 1 | not mountains, alpine peaks, highlands, tundra, polar ice, desert; deposit: rice | – |
| RES-13 | Maize farm | Resources | $300M | 3% | 14 | 900 | 900 | +0.03 | -0.3 | none | 50% | 1.2% | – | 12 materials | – | years | 6.2 | 1,000,000 | 1 | not mountains, alpine peaks, highlands, wetland, swamp, mangrove, tundra, polar ice, desert, rainforest, taiga; deposit: maize | – |
| RES-06 | Ranch | Resources | $300M | 3% | 14 | 900 | 400 | +0.03 | -0.3 | none | 50% | 1.8% | – | 12 materials | – | years | 4.1 | 1,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice, desert, rainforest; deposit: livestock | living +0.5 |
| RES-07 | Fishing harbour | Resources | $300M | 3% | 14 | 900 | 700 | +0.03 | -0.2 | none | 50% | 1.8% | – | 12 materials | – | years | 4.1 | 1,000,000 | 1 | coast; deposit: fish | – |
| RES-08 | Sugar plantation | Resources | $300M | 3% | 18 | 720 | 1,500 | +0.03 | +0.2 | none | – | 1.2% | – | 12 materials | – | years | 6.2 | 1,000,000 | 1 | not mountains, alpine peaks, tundra, polar ice, desert; deposit: sugar | – |
| RES-14 | Phosphate mine | Resources | $500M | 3% | 21 | 1,000 | 700 | +0.03 | +0.3 | none | – | 1.8% | – | 20 materials | 0.5 oil | years | 7.2 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: phosphate | – |
| RES-15 | Tea plantation | Resources | $300M | 3% | 18 | 720 | 1,200 | +0.03 | -1.2 | none | 50% | 2.6% | – | 12 materials | – | years | 2.8 | 1,000,000 | 1 | not mountains, alpine peaks, tundra, polar ice, desert; deposit: tea | – |
| RES-16 | Coffee plantation | Resources | $350M | 3% | 18 | 840 | 1,500 | +0.03 | +0.2 | none | – | 3.4% | 5% | 14 materials | – | years | 2.3 | 1,000,000 | 1 | not mountains, alpine peaks, tundra, polar ice, desert; deposit: coffee | – |
| RES-17 | Cocoa plantation | Resources | $300M | 3% | 18 | 720 | 1,500 | +0.03 | +0.2 | none | – | 2.6% | – | 12 materials | – | years | 2.8 | 1,000,000 | 1 | not mountains, alpine peaks, tundra, polar ice, desert; deposit: cocoa | – |
| RES-18 | Cotton farm | Resources | $300M | 3% | 14 | 900 | 1,900 | +0.03 | – | none | – | 2.6% | – | 12 materials | – | years | 2.8 | 1,000,000 | 1 | not mountains, alpine peaks, tundra, polar ice, desert; deposit: cotton | – |
| RES-10 | Iron mine | Resources | $800M | 3% | 24 | 1,371 | 1,100 | +0.03 | +0.4 | none | – | 1.8% | – | 32 materials | 0.5 oil | years | 12.7 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: iron | – |
| RES-19 | Copper mine | Resources | $900M | 3% | 24 | 1,543 | 1,100 | +0.03 | +0.4 | none | – | 3.4% | – | 36 materials | 0.5 oil | years | 7.0 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: copper | – |
| RES-20 | Bauxite mine | Resources | $700M | 3% | 24 | 1,200 | 1,100 | +0.03 | +0.4 | none | – | 1.2% | – | 28 materials | 0.5 oil | decades | 17.4 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: bauxite | – |
| RES-21 | Nickel mine | Resources | $900M | 3% | 24 | 1,543 | 900 | +0.03 | +0.4 | none | – | 2.6% | – | 36 materials | 0.5 oil | years | 9.5 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: nickel | – |
| RES-22 | Zinc mine | Resources | $700M | 3% | 24 | 1,200 | 900 | +0.03 | +0.4 | none | – | 1.8% | – | 28 materials | 0.5 oil | years | 10.7 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: zinc | – |
| RES-23 | Tin mine | Resources | $700M | 3% | 24 | 1,200 | 900 | +0.03 | +0.4 | none | – | 2.6% | – | 28 materials | 0.5 oil | years | 7.1 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: tin | – |
| RES-09 | Sawmill | Resources | $250M | 3% | 14 | 750 | 500 | +0.03 | – | none | – | 1.2% | – | 10 materials | – | years | 5.1 | 1,000,000 | 1 | not desert, polar ice, tundra; deposit: timber | – |
| RES-24 | Rubber plantation | Resources | $350M | 3% | 18 | 840 | 1,500 | +0.03 | +0.2 | none | – | 2.6% | – | 14 materials | – | years | 3.3 | 1,000,000 | 1 | not mountains, alpine peaks, tundra, polar ice, desert; deposit: rubber | – |
| RES-11 | Rare earths mine | Resources | $1.6bn | 3% | 31 | 2,133 | 800 | +0.03 | +0.4 | none | – | 3.4% | – | 64 materials | 0.5 oil | years | 14.5 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: rare_earths | – |
| RES-25 | Lithium mine | Resources | $1.4bn | 3% | 31 | 1,867 | 600 | +0.03 | +0.4 | none | – | 3.4% | – | 56 materials | 0.5 oil | years | 12.1 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: lithium | – |
| RES-26 | Cobalt mine | Resources | $1.4bn | 3% | 31 | 1,867 | 800 | +0.03 | +0.4 | none | – | 3.4% | – | 56 materials | 0.5 oil | years | 12.1 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: cobalt | – |
| RES-27 | Titanium mine | Resources | $1.2bn | 3% | 31 | 1,600 | 800 | +0.03 | +0.4 | none | – | 3.4% | – | 48 materials | 0.5 oil | years | 9.9 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: titanium | – |
| RES-01 | Oil field | Resources | $1.2bn | 3% | 28 | 1,800 | 700 | +0.03 | +0.3 | none | – | 3.4% | – | 48 materials | 0.5 oil | years | 9.9 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: oil | – |
| RES-02 | Gas works | Resources | $1.1bn | 3% | 24 | 1,886 | 500 | +0.03 | +0.3 | none | – | 3.4% | – | 44 materials | 0.5 oil | years | 8.9 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: gas | – |
| RES-03 | Coal mine | Resources | $450M | 3% | 21 | 900 | 1,400 | +0.03 | +0.6 | none | – | 1.2% | – | 18 materials | 0.5 oil | years | 9.8 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: coal | pollution +4 |
| RES-12 | Uranium mine | Resources | $1.5bn | 3% | 35 | 1,800 | 400 | +0.03 | +0.3 | none | – | 3.4% | – | 60 materials | 0.5 oil | years | 13.3 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: uranium | – |
| RES-28 | Gold mine | Resources | $1.3bn | 3% | 28 | 1,950 | 900 | +0.03 | +0.4 | none | – | 6% | – | 52 materials | 0.5 oil | years | 5.6 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: gold | – |
| RES-29 | Gem mine | Resources | $1bn | 3% | 24 | 1,714 | 700 | +0.03 | +1.6 | none | – | 6% | – | 40 materials | 0.5 oil | years | 4.2 | 1,000,000 | 1 | not wetland, swamp, mangrove; deposit: gems | – |
| SEA-01 | Offshore rig (sea) | Power | $3bn | 4% | 52 | 2,400 | 450 | – | +0.3 | none | – | 100% | 50% | 120 materials | – | years | 4.7 | 1,000,000 | 1 | at sea; deposit: oil/gas | pollution +4 |
| SEA-02 | Offshore wind farm (sea) | Power | $1.6bn | 3% | 29 | 2,304 | 120 | +0.02 | – | none | – | – | – | 64 materials | – | service | never | 1,000,000 | 1 | at sea | power +0.4 GW |
| SEA-03 | Sea fishery (sea) | Power | $350M | 3% | 14 | 1,050 | 900 | – | -0.1 | none | 50% | 12% | 5% | 14 materials | – | years | 4.4 | 1,000,000 | 1 | at sea; deposit: fish | – |
| PWR-01 | Coal power station | Power | $2bn | 3.5% | 52 | 1,600 | 650 | +0.05 | +0.5 | none | – | 0.5% | – | 80 materials | 40 gas+coal | service | 44.7 | 3,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | living -0.6, pollution +14, power +1 GW |
| PWR-07 | Gas power station | Power | $1.1bn | 4.5% | 24 | 1,886 | 300 | +0.05 | +0.2 | none | – | 0.2% | – | 44 materials | 28 gas+coal | service | 43.5 | 3,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | living -0.3, pollution +7, power +1 GW |
| PWR-02 | Nuclear power station | Power | $9bn | 3% | 115 | 3,240 | 1,400 | +0.12 | +0.3 | none | – | 1% | – | 360 materials, 30 uranium, 6 rare, 20 STEEL | 1 uranium | service | never | 1,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice; coast or river | security -0.3, pollution +1, power +1.2 GW |
| PWR-03 | Solar farm | Power | $600M | 2% | 19 | 1,309 | 140 | +0.08 | -0.1 | none | 50% | – | – | 24 materials, 1 rare | – | service | 43.7 | 1,000,000 | 1 | not polar ice, rainforest, mangrove, swamp, taiga | power +0.35 GW |
| PWR-04 | Wind farm | Power | $800M | 2.5% | 23 | 1,440 | 110 | +0.06 | +0.1 | none | – | – | – | 32 materials | – | service | never | 1,000,000 | 1 | not rainforest, mangrove, swamp | power +0.3 GW |
| PWR-05 | Dam | Power | $5bn | 1.5% | 103 | 2,000 | 450 | +0.15 | +0.8 | 6y → 40% | – | 1.5% | – | 200 materials, 12 STEEL | – | service | never | 1,000,000 | 1 | only hills, highlands, mountains, alpine peaks, forest, taiga; navigable river | living +0.3, power +0.8 GW, defence -10% |
| PWR-06 | Refinery | Power | $6bn | 4% | 63 | 3,927 | 1,500 | +0.1 | +0.4 | none | – | 10% | 4% | 240 materials | 15 gas+coal | decades | 25.0 | 1,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | pollution +12, power -0.15 GW |
| MIL-03 | Missile silo | Military | $500M | 5% | 31 | 667 | 160 | -0.03 | +0.3 | none | – | – | – | 20 materials, 3 rare, 6 STEEL | – | service | never | 1,000,000 | 3 | not wetland, swamp, mangrove, rainforest | security +0.2, defence +5% |
| MIL-04 | Air defence site | Military | $150M | 5% | 4 | 1,543 | 150 | -0.01 | +0.1 | none | – | – | – | 6 materials | – | service | never | 1,000,000 | 3 | not wetland, swamp, mangrove | defence +2% |
| MIL-09 | Trenches | Military | $40M | 3% | 2 | 823 | 20 | – | +0.05 | none | – | – | – | 2 materials | – | service | never | 1,000,000 | 4 | not wetland, swamp, mangrove | defence +2% |
| MIL-10 | Bunkers | Military | $250M | 3% | 7 | 1,607 | 60 | -0.01 | +0.1 | none | – | – | – | 10 materials, 2 STEEL | – | service | never | 1,000,000 | 4 | not wetland, swamp, mangrove | defence +5% |
| MIL-11 | Deep bunkers | Military | $1bn | 3% | 13 | 3,214 | 180 | -0.01 | +0.15 | none | – | – | – | 40 materials, 6 STEEL | – | service | never | 1,000,000 | 4 | not wetland, swamp, mangrove | power -0.01 GW, defence +10% |
| MIL-07 | Shield site | Military | $400M | 7% | 8 | 2,057 | 220 | -0.01 | +0.15 | none | – | – | – | 16 materials | – | service | never | 1,000,000 | 3 | not wetland, swamp, mangrove | power -0.01 GW, defence +4% |
| MIL-08 | Large shield site | Military | $1.6bn | 9% | 16 | 4,267 | 600 | -0.03 | +0.3 | none | – | – | – | 64 materials, 5 STEEL | – | service | never | 1,000,000 | 3 | not wetland, swamp, mangrove | power -0.04 GW, defence +6% |
| MIL-06 | Ammunition factory | Military | $600M | 4% | 4 | 7,714 | 800 | +0.02 | +0.3 | none | – | – | – | 24 materials, 3 STEEL | 0.8 materials, 0.4 gas+coal | service | never | 1,000,000 | 3 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | power -0.03 GW |
| MIL-05 | Radar station | Military | $300M | 4% | 12 | 1,080 | 100 | – | +0.1 | none | – | – | – | 12 materials | – | service | never | 1,000,000 | 2 | not wetland, swamp, mangrove | security +0.3, power -0.01 GW |
| IND-01 | Steelworks | Industry | $1.4bn | 4% | 18 | 3,360 | 3,200 | +0.05 | +0.4 | none | – | 2% | 2% | 56 materials | 1.6 materials, 0.8 gas+coal | decades | 27.1 | 1,000,000 | 3 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | pollution +9, power -0.12 GW |
| IND-02 | Smelter | Industry | $1.6bn | 4% | 18 | 3,840 | 1,600 | +0.04 | +0.4 | none | – | 2% | 2% | 64 materials, 4 STEEL | 0.35 materials, 0.5 gas+coal | decades | 38.8 | 1,000,000 | 3 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | pollution +7, power -0.3 GW |
| IND-03 | Electronics plant | Industry | $3bn | 4% | 24 | 5,143 | 2,600 | +0.1 | -0.1 | none | 50% | 4.5% | 5% | 120 materials, 3 STEEL | 4 rare, 0.2 gas+coal | decades | 25.2 | 1,000,000 | 3 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | pollution +2, power -0.1 GW |
| IND-04 | Explosives works | Industry | $1.2bn | 4% | 16 | 3,200 | 1,400 | +0.03 | +0.5 | none | – | 1.8% | 2% | 48 materials, 4 STEEL | 0.1 oil, 0.05 gas+coal | decades | 26.9 | 1,000,000 | 3 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | pollution +10, power -0.06 GW |
| IND-05 | Missile factory | Industry | $2.2bn | 4% | 21 | 4,400 | 1,800 | +0.05 | +0.3 | none | – | 2% | 1% | 88 materials, 6 STEEL | – | service | never | 1,000,000 | 2 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | pollution +4, power -0.08 GW |
| IND-06 | Aircraft factory | Industry | $3bn | 5% | 31 | 4,000 | 3,000 | +0.05 | -0.1 | none | 50% | 2.5% | 1.5% | 120 materials, 8 STEEL | – | service | never | 1,000,000 | 2 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | pollution +3, power -0.1 GW |
| IND-07 | Naval shipyard | Industry | $3.5bn | 5% | 35 | 4,200 | 4,500 | +0.03 | -0.1 | none | 50% | 3% | 2% | 140 materials, 15 STEEL | – | service | never | 1,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice; coast | pollution +5, power -0.1 GW |
| IND-08 | Tank and gun factory | Industry | $2.2bn | 4% | 24 | 3,771 | 2,800 | +0.04 | +0.2 | none | – | 2.5% | 1.5% | 88 materials, 8 STEEL | – | service | 56.7 | 1,000,000 | 2 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | pollution +5, power -0.09 GW |
| CIV-01 | Hospital | Society | $400M | 6% | 31 | 533 | 2,400 * | +0.08 | -2 | none | 60% | – | – | 16 materials | – | decades | 19.2 | 2,000,000 | 4 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | living +1.6, power -0.02 GW |
| CIV-02 | University | Society | $500M | 5% | 42 | 500 | 4,000 * | +0.03 | -0.8 | none | 50% | – | – | 20 materials | – | decades | 25.3 | 5,000,000 | 3 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | living +0.8, power -0.03 GW, research +72 |
| CIV-03 | Refugee camp | Society | $50M | 12% | 4 | 600 | 150 * | -0.03 | -1.5 | 3y → 30% | 50% | – | – | 2 materials | – | service | never | 1,000,000 | 3 | not mountains, alpine peaks, polar ice, swamp | living -0.2, pollution +2 |
| SOC-01 | Village | Settlement | $20M | 4% | 6 | 160 | 120 | +0.02 | -0.2 | none | 50% | – | – | 1 materials | – | service | 41.6 | 200,000 | 4 | not polar ice | living +0.2 |
| SOC-02 | Suburb | Settlement | $250M | 3% | 21 | 500 | 900 * | +0.1 | -0.5 | none | 50% | 1.9% | – | 10 materials | – | years | 3.0 | 1,000,000 | 3 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice; 100,000+ people | living +1, pollution +2, power -0.1 GW |
| SOC-03 | Informal settlement | Settlement | $10M | 2% | 3 | 160 | 250 | – | +1 | none | – | 0.08% | – | 1 materials | – | years | 3.0 | 1,000,000 | 4 | not mountains, alpine peaks, polar ice; 200,000+ people | living -0.5, pollution +3 |
| SOC-04 | City skyline | Settlement | $1.2bn | 3% | 52 | 960 | 9,000 * | +0.25 | -0.5 | none | 50% | 2.7% | 5% | 48 materials | – | years | 3.0 | 3,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice; 1,000,000+ people | living +0.9, pollution +5, power -0.4 GW |
| GOV-01 | Parliament | State | $400M | 3% | 42 | 400 | 900 | +0.012 | -2 (nation) | 5y → 60% | 50% | – | – | 16 materials | – | service | 52.4 | 50,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | legitimacy +2.5, power -0.02 GW |
| GOV-02 | Presidential palace | State | $300M | 3% | 31 | 400 | 500 | – | – (nation) | none | – | – | – | 12 materials | – | service | never | 50,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | legitimacy +1, security +0.3, power -0.01 GW |
| GOV-03 | Police station | State | $50M | 10% | 7 | 300 | 450 * | +0.03 | -2.5 | none | 40% | – | – | 2 materials | – | service | never | 500,000 | 6 | not mountains, alpine peaks | security +0.8, power -0.01 GW |
| GOV-04 | Prison | State | $200M | 8% | 21 | 400 | 700 * | -0.02 | -1 | 8y → 50% | 50% | – | – | 8 materials | – | service | never | 2,000,000 | 3 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | legitimacy -0.4, security +0.5, power -0.03 GW |
| GOV-05 | Central bank | State | $350M | 3% | 31 | 467 | 1,500 | +0.016 | – (nation) | none | – | – | – | 14 materials | – | decades | 26.0 | 50,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice | legitimacy +0.8, power -0.02 GW |
| GOV-06 | Cyber command | State | $450M | 6% | 21 | 900 | 1,800 | +0.02 | +0.3 (nation) | none | – | – | – | 18 materials | – | service | never | 50,000,000 | 1 | not mountains, alpine peaks; research: Cyber warfare | security +1.2, power -0.08 GW, research +24 |
| LIF-01 | School | Public life | $40M | 7% | 16 | 107 | 600 * | +0.06 | -1 | none | 50% | – | – | 2 materials | – | decades | 18.3 | 300,000 | 8 | not mountains, alpine peaks | living +0.7, research +12 |
| LIF-02 | Market | Public life | $30M | 5% | 7 | 180 | 500 * | +0.1 | -0.4 | none | 50% | 0.75% | 3% | 1 materials | – | years | 1.9 | 400,000 | 6 | not mountains, alpine peaks | living +0.3 |
| LIF-03 | Stadium | Public life | $350M | 4% | 35 | 420 | 300 * | +0.02 | -2.5 | 4y → 50% | 50% | – | – | 14 materials | – | service | 60.0 | 3,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice; 300,000+ people | living +0.4, legitimacy +0.3, power -0.02 GW |
| LIF-04 | Place of worship | Public life | $30M | 4% | 14 | 90 | 40 * | – | -1.5 | none | 80% | – | – | 1 materials | – | service | never | 400,000 | 6 | anywhere | legitimacy +0.1 |
| LIF-05 | Civil airport | Public life | $900M | 5% | 31 | 1,200 | 3,000 * | +0.15 | +0.2 | none | – | 7.3% | 6% | 36 materials | 25 oil | years | 3.0 | 1,000,000 | 1 | not mountains, alpine peaks, highlands, wetland, swamp, mangrove, rainforest, polar ice, hills; 300,000+ people | pollution +3, power -0.05 GW |
| NXT-01 | Fusion power station | Future | $18bn | 3% | 138 | 5,400 | 1,000 | +0.2 | – | none | – | 2% | – | 720 materials | – | service | never | 1,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice; coast or river; research: Fusion power | power +2 GW |
| NXT-02 | Arcology | Future | $12bn | 3% | 115 | 4,320 | 15,000 * | +0.4 | -0.5 | none | 50% | 1.1% | – | 480 materials | 0.2 rare | decades | 25.1 | 8,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice; 2,000,000+ people; research: Arcologies | living +2.5, pollution -6, power -1.2 GW |
| NXT-03 | Maglev line | Future | $3bn | 3% | 63 | 1,964 | 600 | +0.3 | -0.3 | none | 50% | 2.3% | 10% | 120 materials | – | decades | 24.9 | 1,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice; research: Magnetic levitation | power -0.3 GW |
| NXT-04 | Vertical farm | Future | $800M | 5% | 23 | 1,440 | 800 * | +0.05 | -0.6 | none | 50% | – | – | 32 materials | – | service | never | 2,000,000 | 1 | not mountains, alpine peaks, polar ice; 500,000+ people; research: Vertical farming | living +0.8, pollution -1, power -0.2 GW |
| NXT-05 | Spaceport | Future | $6bn | 4% | 86 | 2,880 | 3,000 | +0.1 | +0.2 | none | – | – | 2% | 240 materials, 8 rare | 20 oil, 0.5 rare | service | never | 1,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice, hills, highlands, rainforest; coast; research: Reusable spaceflight | legitimacy +1.2, pollution +3, power -0.1 GW, research +150 |
| NXT-06 | Data centre | Future | $1.4bn | 6% | 21 | 2,800 | 300 | +0.2 | – | none | – | 1.8% | – | 56 materials | 0.2 rare | decades | 25.3 | 1,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice; research: Hyperscale computing | pollution +1, power -0.5 GW, research +60 |
| NXT-07 | Drone port | Future | $700M | 5% | 18 | 1,680 | 400 | -0.02 | +0.3 | none | – | – | 2% | 28 materials | – | service | never | 1,000,000 | 2 | not mountains, alpine peaks, highlands, wetland, swamp, mangrove; research: Autonomous drones | power -0.08 GW, defence +6% |
| NXT-08 | Hydrogen plant | Future | $2.5bn | 4% | 40 | 2,571 | 500 | +0.08 | – | none | – | 1.5% | – | 100 materials | – | service | never | 1,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice; research: Hydrogen economy | power +0.6 GW |
| NXT-09 | Carbon capture | Future | $1.8bn | 6% | 35 | 2,160 | 400 | – | -0.2 | none | 50% | – | – | 72 materials | – | service | never | 1,000,000 | 3 | not mountains, alpine peaks, polar ice; research: Carbon capture | legitimacy +0.3, pollution -9, power -0.3 GW |
| NXT-10 | Satellite ground station | Future | $500M | 5% | 18 | 1,200 | 150 | +0.05 | – | none | – | – | – | 20 materials | – | service | never | 1,000,000 | 1 | not mountains, alpine peaks, wetland, swamp, mangrove, polar ice; research: Satellite networks | security +0.6, power -0.05 GW, research +30 |

\* staffed for the people it really serves. Table days: School 270 days (0.8 years), Solar farm 330 days (0.9 years), Dam 1800 days (5.0 years), Nuclear power station 2000 days (5.6 years); at `BUILD_PACE` 0.4 they take 16 turns, 19 turns, 103 turns, 115 turns. A resource works adds 50% of its deposit's stock on top (`WORKS_BONUS`); that stock is not counted in its money payback.

Notes on the rows:

- **Bridge** (TRN-03): A bridge is a few hundred crew while it is built and almost nobody once it stands.
- **Supply depot** (TRN-06): Lorries and fuel in the yard: a little noise, a few hundred jobs.
- **Offshore rig** (SEA-01): A rig employs a few hundred and is out of sight of the people it enriches.
- **Sea fishery** (SEA-03): Crews, boats and cages: honest work on the water.
- **Coal power station** (PWR-01): It burns its Energy only as far as its Power is used.
- **Gas power station** (PWR-07): It burns its Energy only as far as its Power is used.
- **Nuclear power station** (PWR-02): The first fuel load is bought with the plant; after that it needs a little every turn.
- **Dam** (PWR-05): A valley is flooded and its people moved: the anger is real and wears off in about six years.
- **Air defence site** (MIL-04): Air defence, level 1: gun crews. Materials only to build, so a destroyed one can always be rebuilt.
- **Trenches** (MIL-09): Bunkers, level 1: spades and timber.
- **Bunkers** (MIL-10): Bunkers, level 2: concrete, and a small crew to look after it.
- **Deep bunkers** (MIL-11): Bunkers, level 3: a town under ground, with its own power and stores.
- **Shield site** (MIL-07): The small shield site (the air-defence development): a crew of guns and radar, a few hundred jobs and a little noise. Materials only to build, so a destroyed one can always be rebuilt.
- **Large shield site** (MIL-08): The large shield site covers a region with missiles and radar: more staff, a bigger neighbour. Materials only to build.
- **Ammunition factory** (MIL-06): Steel, brass and powder go in, and 400 tonnes of shells a turn come out.
- **Steelworks** (IND-01): Smoke and shift work: thousands of jobs and a dirty sky.
- **Smelter** (IND-02): A smelter is a power bill with a roof.
- **Electronics plant** (IND-03): Clean, well-paid work, and the costliest of the four to build.
- **Explosives works** (IND-04): Nobody wants to live next to it.
- **Missile factory** (IND-05): Guarded gates and steady work. It eats steel, aluminium, electronics and explosives as it builds.
- **Aircraft factory** (IND-06): A long hall and a runway. Skilled work for a whole town, and a target in a war.
- **Naval shipyard** (IND-07): The biggest employer on the coast. A hull takes months of steady work.
- **Tank and gun factory** (IND-08): Presses, welders and a test track: loud, steady work.
- **Hospital** (CIV-01): Bombing a hospital angers the province more than it grieves it: the calm turns into 0.6 of itself in anger.
- **Refugee camp** (CIV-03): A camp calms a crisis, then becomes a town of its own: after three years it keeps a third of its calm.
- **Informal settlement** (SOC-03): A settlement thrown up by need: people housed at once, with no water or sewers, and angry about it.
- **Parliament** (GOV-01): A voice in government calms every province of the country, and the novelty fades by two fifths in five years.
- **Police station** (GOV-03): Police are the strongest calm in the table; they cost the most to run.
- **Prison** (GOV-04): Fear keeps order; resentment wears the effect down by half in eight years.
- **Cyber command** (GOV-06): Surveillance is not popular.
- **Stadium** (LIF-03): Cheers instead of riots: the novelty wears off, half the calm stays.
- **Place of worship** (LIF-04): Harming a place of worship angers the faithful more than any other building.
- **Data centre** (NXT-06): A data centre is a few hundred jobs and a lot of power.
- **Infrastructure** (SLOT-INF): Rail, highways and grids: crews, then maintainers; every tier delivered calms the province for good.
- **Fortifications** (SLOT-FORT): Garrisons and works: some jobs, a drain on the town, and it must be fed and kept up.
- **Civil airfield** (SLOT-AIR): Noise and land taken: the neighbours do not thank you.
- **Special Economic Zone** (SLOT-SEZ): The zone draws workers from far beyond its own province.
- **Army base** (BASE-ACADEMY): Soldiers spend their pay in town and contractors work; each level takes more land and more young men, and past the first it is a worse neighbour.
- **Air base** (BASE-AIR): A runway takes land and makes noise; the town gets ground crew, caterers and a few hundred contractors.
- **Naval base** (BASE-NAVAL): A yard is the one base the town is glad of: shipbuilding jobs and a harbour that grows.
- **Air base abroad** (OS-AIR): Host jobs and trade; a foreign flag over the airfield, and the neighbours notice.
- **Garrison and logistics hub abroad** (OS-GARRISON): Foreign soldiers in the streets are the sorest of the three.

## The six development slots (per tier)

A slot is built a tier at a time in a province; price and time are for a province of a million people on neutral ground at tier 1 and grow per tier. Output, trade, tax, movement and capacity per tier stay in `config/infrastructure.ts`; jobs, growth and unrest are scaled per tier here. Jobs scale with the province's size (the curve that prices it). The calm of an economic slot is the one province unrest already takes off for each tier delivered (`POLITICS.unrest.devReliefPerTier`).

| Code | Slot | Tiers | Price tier 1 → top | Upkeep | Turns tier 1 → top | Crew (tier 1) | Jobs a tier | Growth a tier | Unrest a tier | Anger | Output a tier | Trade a tier | Stock to build (tier 1) | Stock a turn a tier | Pays | Payback | Effect on the nation |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| SLOT-INF | Infrastructure | 5 | $1.2bn → $14.06bn | 5% | 9 → 24 | 6,032 | 1,200 | +0.25 | -2 | 50% | 6% | 8% | 48 materials | – | years | 3.8 | army speed +10%, pollution +0.5 |
| SLOT-IND | Industry | 5 | $1.6bn → $20.85bn | 6% | 10 → 29 | 6,703 | 3,500 | +0.15 | -2 | 50% | 8% | 3% | 64 materials | – | years | 4.3 | pollution +3 |
| SLOT-SEZ | Special Economic Zone | 3 | $3bn → $13.23bn | 3% | 17 → 30 | 7,540 | 6,000 | +0.4 | -2 | 50% | 12% | 5% | 120 materials | – | years | 3.4 | pollution +1 |
| SLOT-PORT | Trading port | 5 | $1.4bn → $14.7bn | 5% | 14 → 32 | 4,399 | 2,000 | +0.15 | -2 | 50% | 2% | 12% | 56 materials | – | years | 12.3 | a naval wing, pollution +1.5 |
| SLOT-FORT | Fortifications | 5 | $900M → $7.52bn | 4% | 7 → 16 | 5,655 | 400 | -0.05 | +0.3 | – | – | – | 36 materials | 0.1 materials, 0.05 food | service | never | defence +25% |
| SLOT-AIR | Civil airfield | 5 | $1.1bn → $10.32bn | 5% | 8 → 19 | 5,925 | 500 | -0.03 | +0.4 | – | – | – | 44 materials | – | service | never | army speed +2%, an air wing, pollution +1 |

Build time per tier grows by Infrastructure ×1.3, Industry ×1.3, Special Economic Zone ×1.35, Trading port ×1.25, Fortifications ×1.25, Civil airfield ×1.25; price per tier by ×1.85, ×1.9, ×2.1, ×1.8, ×1.7, ×1.75. An effect phases in over 90 days after a tier is finished. The special economic zone's `taxPerTier` is in the table but nothing reads it yet (reported).

## Military bases (per level)

A base is priced and timed as the slot it is built as (army base: fortification; air base: airfield; naval base: port). Only what is built from now on counts; the bases a nation starts with are inside its figures. An air base and a naval base are one to a province and hold 3 units whatever their level; an army base takes levels up to 5 and trains 1 brigade a level at once. Units heal 3× as fast on a base of their own kind.

| Code | Base | Levels | Price level 1 → top | Upkeep | Turns level 1 → top | Crew | Jobs a level | Growth a level | Unrest a level | Local trade a level | Stock to build | Stock a turn a level | National effects | What it gives |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| BASE-ACADEMY | Army base | 5 | $900M → $7.52bn | 4% | 7 → 16 | 5,655 | 1,500 | -0.05 | +0.6 | 1% | 36 materials, 2 STEEL | 0.1 food | pollution +1 | trains 1 brigade a level at once; units heal 3× as fast here |
| BASE-AIR | Air base | 1 | $1.1bn → $1.1bn | 5% | 8 → 8 | 5,925 | 1,100 | -0.03 | +0.5 | 1% | 44 materials, 5 STEEL | 6 oil | pollution +1.5 | 3 squadron berths; squadrons heal 3× as fast; raises air units and drones |
| BASE-NAVAL | Naval base | 1 | $1.4bn → $1.4bn | 5% | 14 → 14 | 4,399 | 2,400 | +0.04 | +0.2 | 0.8% | 56 materials, 10 STEEL | 6 oil, 0.3 materials | pollution +1.5 | 3 hull berths; ships heal 3× as fast; raises ships; a harbour that grows |

Notes: **Army base**: Soldiers spend their pay in town and contractors work; each level takes more land and more young men, and past the first it is a worse neighbour. **Air base**: A runway takes land and makes noise; the town gets ground crew, caterers and a few hundred contractors. **Naval base**: A yard is the one base the town is glad of: shipbuilding jobs and a harbour that grows.

## Overseas bases (per tier)

Leased through the deal desk (S7b): we pay to build it, then rent and upkeep. A host minds it less the better it likes us (nothing at `consentAt` 25 opinion, +30 if allied, 8 more for each size past the first) and asks more rent for minding; the terms are in DEALS_DICTIONARY.md. Tiers: 1 post, 2 base, 3 large base; price and upkeep rise ×1.6 … by 0.6 a tier. The host feels the grievance in its capital province (the postings we ask for; the opening ones are in its figures); the opinion it holds of us falls by 3 a tier and 0.5 a brigade stationed (allies feel half), and below -35 it tells us to leave within 3 turns.

| Code | Base | Price tier 1 → 3 | Upkeep tier 1 → 3 a year | Jobs in the host a tier | Growth a tier | Unrest in the host a tier | Local trade a tier | Gives |
|---|---|---|---|---|---|---|---|---|
| OS-AIR | Air base | $400M → $880M | $60M → $132M | 400 | +0.02 | +1.5 | 1% | an air base our aircraft or ships can rebase to |
| OS-NAVAL | Naval base | $600M → $1.32bn | $90M → $198M | 600 | +0.04 | +1.5 | 1.5% | an naval base our aircraft or ships can rebase to |
| OS-GARRISON | Garrison and logistics hub | $250M → $550M | $40M → $88M | 300 | -0.02 | +2 | 0.5% | an naval base our aircraft or ships can rebase to |

## What the player reads (plain words, from `effectLines`)

- **Bridge**: Gives work to about 15 people (0% of the workforce of 1,000,000 people). Calms the province by about 0.2 points. Quickens the province's growth by 0.1 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Tunnel**: Gives work to about 30 people (0% of the workforce of 1,000,000 people). Calms the province by about 0.2 points. Quickens the province's growth by 0.1 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Supply depot**: Gives work to about 250 people (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 0.2 points. Uses 500 barrels of oil a turn.
- **Wheat farm**: Gives work to about 900 people (0.2% of the workforce of 1,000,000 people). Calms the province by about 0.3 points. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Rice paddies**: Gives work to about 2,400 people (0.6% of the workforce of 1,000,000 people). Calms the province by about 0.5 points. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Maize farm**: Gives work to about 900 people (0.2% of the workforce of 1,000,000 people). Calms the province by about 0.3 points. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Ranch**: Gives work to about 400 people (0.1% of the workforce of 1,000,000 people). Calms the province by about 0.3 points. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Fishing harbour**: Gives work to about 700 people (0.2% of the workforce of 1,000,000 people). Calms the province by about 0.2 points. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Sugar plantation**: Gives work to about 1,500 people (0.4% of the workforce of 1,000,000 people). Stirs up the province by about 0.2 points. Quickens the province's growth by 0 points a year, for 8 years.
- **Phosphate mine**: Gives work to about 700 people (0.2% of the workforce of 1,000,000 people). Stirs up the province by about 0.3 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Tea plantation**: Gives work to about 1,200 people (0.3% of the workforce of 1,000,000 people). Calms the province by about 1.2 points. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Coffee plantation**: Gives work to about 1,500 people (0.4% of the workforce of 1,000,000 people). Stirs up the province by about 0.2 points. Quickens the province's growth by 0 points a year, for 8 years.
- **Cocoa plantation**: Gives work to about 1,500 people (0.4% of the workforce of 1,000,000 people). Stirs up the province by about 0.2 points. Quickens the province's growth by 0 points a year, for 8 years.
- **Cotton farm**: Gives work to about 1,900 people (0.5% of the workforce of 1,000,000 people). Quickens the province's growth by 0 points a year, for 8 years.
- **Iron mine**: Gives work to about 1,100 people (0.3% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Copper mine**: Gives work to about 1,100 people (0.3% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Bauxite mine**: Gives work to about 1,100 people (0.3% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Nickel mine**: Gives work to about 900 people (0.2% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Zinc mine**: Gives work to about 900 people (0.2% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Tin mine**: Gives work to about 900 people (0.2% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Sawmill**: Gives work to about 500 people (0.1% of the workforce of 1,000,000 people). Quickens the province's growth by 0 points a year, for 8 years.
- **Rubber plantation**: Gives work to about 1,500 people (0.4% of the workforce of 1,000,000 people). Stirs up the province by about 0.2 points. Quickens the province's growth by 0 points a year, for 8 years.
- **Rare earths mine**: Gives work to about 800 people (0.2% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Lithium mine**: Gives work to about 600 people (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Cobalt mine**: Gives work to about 800 people (0.2% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Titanium mine**: Gives work to about 800 people (0.2% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Oil field**: Gives work to about 700 people (0.2% of the workforce of 1,000,000 people). Stirs up the province by about 0.3 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Gas works**: Gives work to about 500 people (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 0.3 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Coal mine**: Gives work to about 1,400 people (0.3% of the workforce of 1,000,000 people). Stirs up the province by about 0.6 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Uranium mine**: Gives work to about 400 people (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 0.3 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Gold mine**: Gives work to about 900 people (0.2% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Gem mine**: Gives work to about 700 people (0.2% of the workforce of 1,000,000 people). Stirs up the province by about 1.6 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 500 barrels of oil a turn.
- **Offshore rig**: Gives work to about 450 people (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 0.3 points.
- **Offshore wind farm**: Gives work to about 120 people (0% of the workforce of 1,000,000 people). Quickens the province's growth by 0 points a year, for 8 years.
- **Sea fishery**: Gives work to about 900 people (0.2% of the workforce of 1,000,000 people). Calms the province by about 0.1 points. If it is bombed or closed the district turns angry.
- **Coal power station**: Gives work to about 650 people (0.2% of the workforce of 1,000,000 people). Stirs up the province by about 0.5 points. Quickens the province's growth by 0.1 points a year, for 8 years. Uses 40.0K t of energy a turn.
- **Gas power station**: Gives work to about 300 people (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 0.2 points. Quickens the province's growth by 0.1 points a year, for 8 years. Uses 28.0K t of energy a turn.
- **Nuclear power station**: Gives work to about 1,400 people (0.3% of the workforce of 1,000,000 people). Stirs up the province by about 0.3 points. Quickens the province's growth by 0.1 points a year, for 8 years. Uses 1 t of uranium a turn.
- **Solar farm**: Gives work to about 140 people (0% of the workforce of 1,000,000 people). Calms the province by about 0.1 points. Quickens the province's growth by 0.1 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Wind farm**: Gives work to about 110 people (0% of the workforce of 1,000,000 people). Stirs up the province by about 0.1 points. Quickens the province's growth by 0.1 points a year, for 8 years.
- **Dam**: Gives work to about 450 people (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 0.8 points. The anger fades to 40% over 6 years. Quickens the province's growth by 0.2 points a year, for 8 years.
- **Refinery**: Gives work to about 1,500 people (0.4% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0.1 points a year, for 8 years. Uses 15.0K t of energy a turn.
- **Missile silo**: Gives work to about 160 people (0% of the workforce of 1,000,000 people). Stirs up the province by about 0.3 points. Slows the province's growth by 0 points a year, for 8 years.
- **Air defence site**: Gives work to about 150 people (0% of the workforce of 1,000,000 people). Stirs up the province by about 0.1 points. Slows the province's growth by 0 points a year, for 8 years.
- **Trenches**: Gives work to about 20 people (0% of the workforce of 1,000,000 people). Stirs up the province by about 0.1 points.
- **Bunkers**: Gives work to about 60 people (0% of the workforce of 1,000,000 people). Stirs up the province by about 0.1 points. Slows the province's growth by 0 points a year, for 8 years.
- **Deep bunkers**: Gives work to about 180 people (0% of the workforce of 1,000,000 people). Stirs up the province by about 0.2 points. Slows the province's growth by 0 points a year, for 8 years.
- **Shield site**: Gives work to about 220 people (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 0.2 points. Slows the province's growth by 0 points a year, for 8 years.
- **Large shield site**: Gives work to about 600 people (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 0.3 points. Slows the province's growth by 0 points a year, for 8 years.
- **Ammunition factory**: Gives work to about 800 people (0.2% of the workforce of 1,000,000 people). Stirs up the province by about 0.3 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 800 t of materials and 400 t of energy a turn.
- **Radar station**: Gives work to about 100 people (0% of the workforce of 1,000,000 people). Stirs up the province by about 0.1 points.
- **Steelworks**: Gives work to about 3,200 people (0.8% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0.1 points a year, for 8 years. Uses 1.6K t of materials and 800 t of energy a turn.
- **Smelter**: Gives work to about 1,600 people (0.4% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 350 t of materials and 500 t of energy a turn.
- **Electronics plant**: Gives work to about 2,600 people (0.6% of the workforce of 1,000,000 people). Calms the province by about 0.1 points. Quickens the province's growth by 0.1 points a year, for 8 years. If it is bombed or closed the district turns angry. Uses 4 t of rare materials and 200 t of energy a turn.
- **Explosives works**: Gives work to about 1,400 people (0.3% of the workforce of 1,000,000 people). Stirs up the province by about 0.5 points. Quickens the province's growth by 0 points a year, for 8 years. Uses 100 barrels of oil and 50 t of energy a turn.
- **Missile factory**: Gives work to about 1,800 people (0.4% of the workforce of 1,000,000 people). Stirs up the province by about 0.3 points. Quickens the province's growth by 0.1 points a year, for 8 years.
- **Aircraft factory**: Gives work to about 3,000 people (0.7% of the workforce of 1,000,000 people). Calms the province by about 0.1 points. Quickens the province's growth by 0.1 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Naval shipyard**: Gives work to about 4,500 people (1.1% of the workforce of 1,000,000 people). Calms the province by about 0.1 points. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Tank and gun factory**: Gives work to about 2,800 people (0.7% of the workforce of 1,000,000 people). Stirs up the province by about 0.2 points. Quickens the province's growth by 0 points a year, for 8 years.
- **Hospital**: Gives work to about 2,400 people (0.6% of the workforce of 1,000,000 people). Calms the province by about 2 points. Quickens the province's growth by 0.1 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **University**: Gives work to about 4,000 people (1% of the workforce of 1,000,000 people). Calms the province by about 0.8 points. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Refugee camp**: Gives work to about 150 people (0% of the workforce of 1,000,000 people). Calms the province by about 1.5 points. The calm wears down to 30% over 3 years. Slows the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Village**: Gives work to about 120 people (0% of the workforce of 1,000,000 people). Calms the province by about 0 points. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Suburb**: Gives work to about 900 people (0.2% of the workforce of 1,000,000 people). Calms the province by about 0.5 points. Quickens the province's growth by 0.1 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Informal settlement**: Gives work to about 250 people (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 1 points.
- **City skyline**: Gives work to about 9,000 people (2.1% of the workforce of 1,000,000 people). Calms the province by about 0.5 points. Quickens the province's growth by 0.3 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Parliament**: Gives work to about 900 people (0.2% of the workforce of 1,000,000 people). Calms the province by about 2 points in every province. The calm wears down to 60% over 5 years. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Presidential palace**: Gives work to about 500 people (0.1% of the workforce of 1,000,000 people).
- **Police station**: Gives work to about 450 people (0.1% of the workforce of 1,000,000 people). Calms the province by about 1.3 points. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Prison**: Gives work to about 700 people (0.2% of the workforce of 1,000,000 people). Calms the province by about 1 points. The calm wears down to 50% over 8 years. Slows the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Central bank**: Gives work to about 1,500 people (0.4% of the workforce of 1,000,000 people). Quickens the province's growth by 0 points a year, for 8 years.
- **Cyber command**: Gives work to about 1,800 people (0.4% of the workforce of 1,000,000 people). Stirs up the province by about 0.3 points in every province. Quickens the province's growth by 0 points a year, for 8 years.
- **School**: Gives work to about 600 people (0.1% of the workforce of 1,000,000 people). Calms the province by about 0.3 points. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Market**: Gives work to about 500 people (0.1% of the workforce of 1,000,000 people). Calms the province by about 0.2 points. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Stadium**: Gives work to about 300 people (0.1% of the workforce of 1,000,000 people). Calms the province by about 2.5 points. The calm wears down to 50% over 4 years. Quickens the province's growth by 0 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Place of worship**: Gives work to about 40 people (0% of the workforce of 1,000,000 people). Calms the province by about 0.6 points. If it is bombed or closed the district turns angry.
- **Civil airport**: Gives work to about 3,000 people (0.7% of the workforce of 1,000,000 people). Stirs up the province by about 0.2 points. Quickens the province's growth by 0.2 points a year, for 8 years. Uses 25.0K barrels of oil a turn.
- **Fusion power station**: Gives work to about 1,000 people (0.2% of the workforce of 1,000,000 people). Quickens the province's growth by 0.2 points a year, for 8 years.
- **Arcology**: Gives work to about 15,000 people (3.6% of the workforce of 1,000,000 people). Calms the province by about 0.5 points. Quickens the province's growth by 0.4 points a year, for 8 years. If it is bombed or closed the district turns angry. Uses 0.2 t of rare materials a turn.
- **Maglev line**: Gives work to about 600 people (0.1% of the workforce of 1,000,000 people). Calms the province by about 0.3 points. Quickens the province's growth by 0.3 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Vertical farm**: Gives work to about 800 people (0.2% of the workforce of 1,000,000 people). Calms the province by about 0.6 points. Quickens the province's growth by 0.1 points a year, for 8 years. If it is bombed or closed the district turns angry.
- **Spaceport**: Gives work to about 3,000 people (0.7% of the workforce of 1,000,000 people). Stirs up the province by about 0.2 points. Quickens the province's growth by 0.1 points a year, for 8 years. Uses 20.0K barrels of oil and 0.5 t of rare materials a turn.
- **Data centre**: Gives work to about 300 people (0.1% of the workforce of 1,000,000 people). Quickens the province's growth by 0.2 points a year, for 8 years. Uses 0.2 t of rare materials a turn.
- **Drone port**: Gives work to about 400 people (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 0.3 points. Slows the province's growth by 0 points a year, for 8 years.
- **Hydrogen plant**: Gives work to about 500 people (0.1% of the workforce of 1,000,000 people). Quickens the province's growth by 0.1 points a year, for 8 years.
- **Carbon capture**: Gives work to about 400 people (0.1% of the workforce of 1,000,000 people). Calms the province by about 0.2 points. If it is bombed or closed the district turns angry.
- **Satellite ground station**: Gives work to about 150 people (0% of the workforce of 1,000,000 people). Quickens the province's growth by 0.1 points a year, for 8 years.
- **Infrastructure**: Gives work to about 1,200 people for each tier (0.3% of the workforce of 1,000,000 people). Calms the province by about 2 points for each tier. Quickens the province's growth by 0.3 points a year for each tier, for 8 years. If it is bombed or closed the district turns angry.
- **Industry**: Gives work to about 3,500 people for each tier (0.8% of the workforce of 1,000,000 people). Calms the province by about 2 points for each tier. Quickens the province's growth by 0.2 points a year for each tier, for 8 years. If it is bombed or closed the district turns angry.
- **Fortifications**: Gives work to about 400 people for each tier (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 0.3 points for each tier. Slows the province's growth by 0.1 points a year for each tier, for 8 years. Uses 100 t of materials and 50 t of food a turn.
- **Trading port**: Gives work to about 2,000 people for each tier (0.5% of the workforce of 1,000,000 people). Calms the province by about 2 points for each tier. Quickens the province's growth by 0.2 points a year for each tier, for 8 years. If it is bombed or closed the district turns angry.
- **Civil airfield**: Gives work to about 500 people for each tier (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 0.4 points for each tier. Slows the province's growth by 0 points a year for each tier, for 8 years.
- **Special Economic Zone**: Gives work to about 6,000 people for each tier (1.4% of the workforce of 1,000,000 people). Calms the province by about 2 points for each tier. Quickens the province's growth by 0.4 points a year for each tier, for 8 years. If it is bombed or closed the district turns angry.
- **Army base**: Gives work to about 1,500 people for each level (0.4% of the workforce of 1,000,000 people). Stirs up the province by about 0.6 points for each level. Slows the province's growth by 0.1 points a year for each level, for 8 years. Uses 100 t of food a turn.
- **Air base**: Gives work to about 1,100 people for each level (0.3% of the workforce of 1,000,000 people). Stirs up the province by about 0.5 points for each level. Slows the province's growth by 0 points a year for each level, for 8 years. Uses 6.0K barrels of oil a turn.
- **Naval base**: Gives work to about 2,400 people for each level (0.6% of the workforce of 1,000,000 people). Stirs up the province by about 0.2 points for each level. Quickens the province's growth by 0 points a year for each level, for 8 years. Uses 6.0K barrels of oil and 300 t of materials a turn.
- **Air base abroad**: Gives work to about 400 people for each tier (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 1.5 points for each tier. Quickens the province's growth by 0 points a year for each tier, for 8 years.
- **Naval base abroad**: Gives work to about 600 people for each tier (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 1.5 points for each tier. Quickens the province's growth by 0 points a year for each tier, for 8 years.
- **Garrison and logistics hub abroad**: Gives work to about 300 people for each tier (0.1% of the workforce of 1,000,000 people). Stirs up the province by about 2 points for each tier. Slows the province's growth by 0 points a year for each tier, for 8 years.

_Richest nation in the table: $114,700 a head. Generated; do not edit by hand._
