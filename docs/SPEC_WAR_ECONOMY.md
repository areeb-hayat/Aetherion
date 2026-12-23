# How war and the economy pull on each other

The joint spec the owner asked for before S12. It joins `SPEC_WAR_AND_DIPLOMACY.md` 18, 19, 22 and 24.6 to the economy that is already built. It adds no rule the owner did not give; the numbers are in `config/govern.ts`, and choices the specs left open are in `DECISIONS_WHILE_AWAY.md` under S12.

## 1. The one rule
A war is paid for three times: in money, in people and in goods. Each has a store that runs down, a way to fill it and a price for filling it. Nothing is free, and the same rules hold for the player and for every other country.

| Store | What a war takes | How it fills | The price |
|---|---|---|---|
| Money | Upkeep, shells, police and militia in held land | Taxes, trade, bonds, what is taken by force | Debt, anger, less standing |
| People | Every new unit; the dead | Slowly with the years; calling up more | Less output, unrest, fearful neighbours |
| Goods | Fuel, shells, weapons, materials | Fields, mines, plants, deals; factories turned to war work | Fewer goods at home, unrest that grows |

## 2. Order within a turn
Battles settle who holds the ground. Then occupation reads that: anger, revolts, the bill. Then people of service age: losses out, growth in. Then the economy reads all of it: what held land yields, what calling up costs, pensions and rebuilding. Ministers and standing orders act last, with the money that is there. A rule reads only what was settled before it, or last turn's figures, so there is no circle.

## 3. Land we take
1. Held land belongs to its old owner by law until a treaty gives it up, we annex it, or we hold it quietly for a year.
2. It is angry. Pride, a different way of life and trust in the old government make it angrier; police, militia and above all soldiers calm it.
3. Anger cuts what the place yields and, left alone, gives it back to rebels.
4. We may take money and goods there. The place, the world and our own streets remember it.
5. Annexing costs money and standing, and hands the old owner grounds for war. A capital changes hands only by treaty.
6. A people like ours settles under our flag sooner than a proud and different one.

## 4. People
1. A country has so many people of service age, by its population and by how it recruits. The army it starts with stands outside that number.
2. Raising a unit takes from them. The dead are gone; most of the wounded come back. Growth makes up losses over years.
3. Volunteers are few and good. A draft gives many, and greener.
4. Calling up goes in steps: peacetime, partial, full. More people and faster units, less output, unrest, and neighbours who grow afraid.
5. Factories can turn to war work: more arms and shells, fewer goods at home, and streets that tire of it month by month.
6. After a war come pensions and rebuilding, for the winner too, for a few years.

## 5. Running a country at war without running every street
1. Regions start from real states and provinces. We may join, split and rename them; none may be too large a share of a big country.
2. A minister runs a region on a yearly budget and an aim. They build, repair and keep order. They never touch the war.
3. A minister may steal, quietly. An audit finds out. Letting one go stirs the region, and their friends may hit back.
4. A general runs a front to our aim: hold it, push, or take one place. Units we keep for ourselves are never moved.
5. Standing orders keep so many units, or a stock above a line, at the same prices we pay. When stuck, they ask once.
6. Everything handed over can be taken back at any time, and what was done stands in the turn account.

## 6. Why play on
1. A goal may be picked at the start and changed later. The game ends when every province on earth is ours and quiet.
2. The first season is safe: nobody attacks us unless we began it, and fewer questions are put to us.
3. The advisor names one thing to do next, and why.
4. Every country starts with soldiers and a free place at its bases.

## 7. What the checks hold it to
`scripts/check/governChecks.ts`, "govern: 1" onward: each numbered line above has one. The world must also stay the world: output, growth, unrest and the number of wars stay near what they were before S12.
