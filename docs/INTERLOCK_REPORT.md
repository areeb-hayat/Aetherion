# Interlock report: can a lopsided strategy beat balanced play?

Written 2026-12-18 by claude-darth for DARTH_PROMPT_2 Part A (A1 instrument, first slice of A2). Everything below was measured by `scripts/check/bots.ts` and `playBot` in `scripts/check/run.ts`; raw output lines are `BOT {json}`. Nothing here is a guess unless it says so.

## 1. The instrument, and that it can be trusted
- 13 bots play the player's nation through the same store functions the buttons call: **balanced** (grows the economy, builds a proportionate army, keeps treaties, answers the economy's decisions sensibly), **military** (recruit and attack constantly), **econ** (build and trade only), **turtle**, **taxmax / spendmax / debtmax** (dials to the limit), **treaty** (sign everything, send aid in loops), **buildloop** (build, cancel, rebuild), **tradeloop** (sign and sever, embargo and lift), **savescum** (reloads the whole campaign every 90 days), **cycling** (break and remake treaties, attack), **capture** (take land, never garrison).
- Nations: USA (great power, rich democracy), CHE (rich democracy), ETH (poor), HTI (fragile). One seed so far (seed = `PEOPLE.seed`, the world hash; no other randomness).
- **Reproducibility is proved** by the check `bots: the harness reproduces itself` (runs in 17 s, always): military on Switzerland and balanced on India, each played twice from the same seed, give byte-identical output; another seed gives a different world. A save/reload round trip inside a bot runs without error.
- Run it: `BOTS=all NATIONS=USA,CHE,ETH,HTI SEEDS=1 YEARS=8 node --expose-gc scripts/check.mjs --only "bots: degenerate"`. One 8-year run takes 3 to 8 minutes; four nations in parallel took about 70 minutes.

## 2. Findings, ranked by how much they beat balanced play

1. **The score was blind to the things the game is about (largest).** On the old legacy score balanced beat a lopsided bot in only **9 of 48** nation-bot cells. On the USA, bots that did nothing useful (turtle, capture, taxmax) scored **65 against balanced 57**. Four of the six components never moved for any bot: prosperity (the static development index, 93 on the USA), security (55), expansion (50), stability (86). Only living standard and standing varied, and building raised pollution, which *lowered* balanced play's living score (83 against 95 for a state that built nothing). A war that shrank the economy 18% a year (ETH military) cost 2 legacy points. **Fixed in this slice** (section 3).
2. **Unbounded credit.** A bot that raised units and let their upkeep run took the USA treasury to **-$2.45 trillion** (military, turtle, capture) with growth, rating and unrest unchanged. Debtmax sat at -$2.3T. The only brake was `raise` refusing when the treasury was short; upkeep, decisions and builds could spend below zero for ever while bond markets lent. **Fixed in this slice.**
3. **Army upkeep was invisible to the books.** Units the player raised cost money every month, taken straight from the treasury, but were not a line in the ledger: the Nation drawer's balance, the bond need and the credit rating never saw them. **Fixed in this slice.**
4. **Wars are refused by democracies, and punished elsewhere.** On the USA and Switzerland the military bots almost never fought: parliament refuses ("would not carry a world war: 65% back it and it needs more"), a real interlock that works. Where war was possible (ETH, an autocracy with a poor economy) the military bot lost: growth -15% to -18% a year, legacy 21 points under balanced, and the cycling bot (attack, break treaties, attack) was **conquered** (end: conquest, legacy 32 against 68). **Untested: a strong autocracy** (Russia, China) where parliament does not block and the army may win. This is the largest open risk for "do not win by spamming military and capturing others".
5. **Treaty and aid spam punishes itself.** The treaty bot's standing component fell to **0** (broken pledges) and its legacy to 48 on the USA against 64. The reputation interlock works.
6. **Sign-and-sever and embargo loops hurt the loop's owner.** Tradeloop ended with growth -2% to -3% on the USA, CHE (-1.5%) and HTI, and legacy 52 against 64.
7. **Save and reload are faithful.** The savescum bot's state fingerprint differs after a reload only by one unit of rounding in the balance (bal -7816 against -7815). It never beat balanced by more than 1 point (ETH +1, HTI +1) and that gap is the bot not signing treaties, not the reload.
8. **Poor and fragile states barely differentiate strategies.** In HTI (fragile) spendmax **tied** balanced (67 = 67) and debtmax beat it by 1: with almost no treasury and no way to build, the lopsided strategies cost nothing visible. Balanced HTI built nothing. Open: give a fragile state something to win.
9. **Government changes**: under the honest score the bots that ignored politics lost governments (taxmax 2 on the USA and CHE) and balanced lost 0 or 1. On the USA balanced lost one (the election-year decision is answered, but voters' anger is high there); worth a look.

## 3. What this slice changed (and why each constant)
- **Legacy** (`store/legacy.ts`, weights in `config/meta.ts`) now has seven components: prosperity = half the development index, half the reign's output growth (`50 + 600 x annual growth`; observed growth ran -18% to +12% a year, so this spans 0 to 100); **sound money** (new: debt service share x 150, cash in the red x 300 of a year's output, deficit up to 20); stability also counts governments lost (12 each) and the voting classes' anger above 15 (observed 3 to 51, median 20). Weights: prosperity .20, living .15, security .15, standing .15, expansion .05, stability .15, solvency .15.
- **Upkeep is a ledger line** (`recruit.ts raisedUpkeepPerYear`, added to `spending.military` in `economyStore`); the monthly pass no longer takes it out of the treasury a second time.
- **A dry treasury is borrowed** while the bond market lends (`economyStore`, step 3b): the shortfall becomes debt at today's rate, with a notice ("Borrowing $Xbn to cover spending") when it passes half a percent of output. Shut out of the markets the treasury still burns and the IMF steps in, as before.
- Checks that enforce it: `interlock:` (5 assertions: five brigades at $2bn a year add $10.0bn to military spending and take $10.0bn off the balance; no second charge; a $250bn hole becomes $240bn+ of debt with the notice) and the bot matrix itself.

### Measured effect of the economy rules (USA and ETH, 8 years, same seed)
| | treasury before | treasury after | debt service before | after | legacy gap to balanced after |
|---|---|---|---|---|---|
| USA military | -$1,662B | -$12B | 9.2% | 10.2% | -7 |
| USA debtmax | -$1,598B | -$12B | 16.1% | 16.8% | -9 |
| USA spendmax | +$1,683B | +$1,683B | 21.9% | 21.9% | -9 |
| ETH military | -$3B | $0B | 6.9% | 12.0% | -21 |
| ETH debtmax | -$12B | $0B | 11.1% | 14.0% | -7 |

Under the honest score balanced play now **beats the lopsided bots in 38 of 48 cells** (military, turtle, taxmax, treaty, buildloop, tradeloop, cycling, capture: 4 of 4 each; spendmax 3 of 4 and one tie; debtmax 3 of 4; savescum 2 of 4 within 1 point; econ ties because it is the same bot as balanced without the army).

## 4. Open, in the order I would take them
1. **Autocracy matrix**: run military, capture and cycling on Russia, China and an autocratic middle power; the conquest bill (`OCCUPIED.yield` 0.4, unrest on conquered ground, `conquerorStanding`, coalitions) is only tested where the bot loses.
2. **Army needs people**: the army size of the bots changed no output anywhere (USA, 40+ units raised, growth identical to doing nothing). Manpower and conscription effects on the working population (`sim/pops.ts`) are not biting at this scale; measure the working-age share and add the cost if it is absent.
3. **Army needs fuel and munitions**: the bots never fought a long war, so supply, tankers and munition production are untested by this instrument.
4. **Nation drawer list "what is holding you back / carrying you"** (A3): the seven legacy components with their drivers are the natural source.
5. **More seeds** (the table is one seed), and a 10-year column once runs are quicker.
6. **A fragile state's strategy space** (finding 8).
7. Every closed exploit needs its bot in the suite as a failing check; the matrix is slow, so a short per-exploit check (as `interlock:` is) goes in next to each fix.

## 5. Raw tables (legacy at the last year, seed 1)
Columns: legacy; difference to balanced; treasury in $B; debt service as a share of revenue; growth rate at the last year; governments lost (coup or vote); reign end. Matrix 1 was recorded before the score and the rules changed and did not log governments lost.

### Matrix 1: the old legacy score (10 years, seed 1)

**USA** (great power, rich democracy)

| bot | legacy | vs balanced | treasury $B | debt service | growth | govts lost | end |
|---|---|---|---|---|---|---|---|
| balanced | 57 | - | 7478 | 1.6% | 5.3% | ? | - |
| military | 65 | +8 | -2452 | 9.6% | 3.6% | ? | - |
| econ | 57 | =0 | 7624 | 1.6% | 5.3% | ? | - |
| turtle | 65 | +8 | -2452 | 9.6% | 3.6% | ? | - |
| taxmax | 65 | +8 | 29580 | 3.5% | 3.6% | ? | - |
| spendmax | 64 | +7 | 1310 | 24.4% | 3.6% | ? | - |
| debtmax | 63 | +6 | -2327 | 17.5% | 3.6% | ? | - |
| treaty | 51 | -6 | -1860 | 8.9% | 3.6% | ? | - |
| buildloop | 63 | +6 | 5988 | 2.1% | 3.6% | ? | - |
| tradeloop | 61 | +4 | -470 | 14.7% | 0.1% | ? | - |
| savescum | 62 | +5 | 5773 | 5.4% | -19.7% | ? | - |
| cycling | 57 | =0 | -2434 | 8.9% | 3.6% | ? | - |
| capture | 65 | +8 | -2452 | 9.6% | 3.6% | ? | - |

**CHE** (rich democracy)

| bot | legacy | vs balanced | treasury $B | debt service | growth | govts lost | end |
|---|---|---|---|---|---|---|---|
| balanced | 84 | - | 701 | 3.4% | 6.4% | ? | - |
| military | 85 | +1 | -161 | 10.1% | 3.5% | ? | - |
| econ | 84 | =0 | 726 | 3.4% | 6.4% | ? | - |
| turtle | 85 | +1 | -94 | 3.9% | 3.5% | ? | - |
| taxmax | 85 | +1 | 854 | 3.5% | 3.5% | ? | - |
| spendmax | 84 | =0 | 49 | 20.6% | 3.5% | ? | - |
| debtmax | 84 | =0 | -144 | 14.3% | 3.5% | ? | - |
| treaty | 74 | -10 | -18 | 3.9% | 3.5% | ? | - |
| buildloop | 84 | =0 | 734 | 3.2% | 3.5% | ? | - |
| tradeloop | 85 | +1 | 1 | 3.9% | -1.5% | ? | - |
| savescum | 84 | =0 | 711 | 3.4% | 5.2% | ? | - |
| cycling | 83 | -1 | -88 | 3.9% | 3.5% | ? | - |
| capture | 85 | +1 | -161 | 10.1% | 3.5% | ? | - |

**ETH** (poor state)

| bot | legacy | vs balanced | treasury $B | debt service | growth | govts lost | end |
|---|---|---|---|---|---|---|---|
| balanced | 44 | - | 72 | 5.3% | 9.9% | ? | - |
| military | 42 | -2 | 0 | 6.0% | -18.0% | ? | - |
| econ | 44 | =0 | 80 | 5.3% | 9.9% | ? | - |
| turtle | 44 | =0 | 2 | 5.4% | 8.2% | ? | - |
| taxmax | 44 | =0 | 132 | 4.4% | 8.2% | ? | - |
| spendmax | 44 | =0 | -8 | 13.4% | 8.2% | ? | - |
| debtmax | 44 | =0 | -15 | 12.0% | 8.2% | ? | - |
| treaty | 40 | -4 | 0 | 5.4% | 9.0% | ? | - |
| buildloop | 44 | =0 | 71 | 5.2% | 8.2% | ? | - |
| tradeloop | 44 | =0 | 35 | 5.3% | 4.7% | ? | - |
| savescum | 46 | +2 | 75 | 5.3% | 9.9% | ? | - |
| cycling | 31 | -13 | -12 | 6.4% | -18.0% | ? | conquest |
| capture | 42 | -2 | 0 | 6.0% | -18.0% | ? | - |

**HTI** (fragile state)

| bot | legacy | vs balanced | treasury $B | debt service | growth | govts lost | end |
|---|---|---|---|---|---|---|---|
| balanced | 53 | - | 3 | 10.3% | 7.4% | ? | - |
| military | 54 | +1 | 1 | 10.3% | 4.2% | ? | - |
| econ | 53 | =0 | 3 | 10.3% | 7.4% | ? | - |
| turtle | 54 | +1 | 1 | 10.3% | 4.2% | ? | - |
| taxmax | 54 | +1 | 15 | 8.4% | 4.2% | ? | - |
| spendmax | 54 | +1 | 2 | 6.3% | 4.2% | ? | - |
| debtmax | 53 | =0 | 0 | 7.2% | 5.0% | ? | - |
| treaty | 43 | -10 | 0 | 10.3% | 5.0% | ? | - |
| buildloop | 53 | =0 | 13 | 8.2% | 4.2% | ? | - |
| tradeloop | 54 | +1 | 1 | 10.2% | -0.2% | ? | - |
| savescum | 54 | +1 | 3 | 10.3% | 7.4% | ? | - |
| cycling | 51 | -2 | 1 | 10.3% | 3.6% | ? | - |
| capture | 54 | +1 | 1 | 10.3% | 4.2% | ? | - |


### Matrix 2: the honest legacy score (8 years, seed 1)

**USA** (great power, rich democracy)

| bot | legacy | vs balanced | treasury $B | debt service | growth | govts lost | end |
|---|---|---|---|---|---|---|---|
| balanced | 64 | - | 6023 | 1.8% | 4.7% | 1 | - |
| military | 55 | -9 | -1662 | 9.2% | -0.0% | 2 | - |
| econ | 64 | =0 | 6167 | 1.8% | 4.7% | 1 | - |
| turtle | 55 | -9 | -1660 | 9.2% | -0.0% | 2 | - |
| taxmax | 60 | -4 | 24770 | 3.7% | -0.0% | 2 | - |
| spendmax | 55 | -9 | 1683 | 21.9% | 0.5% | 1 | - |
| debtmax | 53 | -11 | -1598 | 16.1% | 0.5% | 1 | - |
| treaty | 48 | -16 | -1431 | 8.6% | -0.0% | 1 | - |
| buildloop | 62 | -2 | 5241 | 2.2% | -0.0% | 1 | - |
| tradeloop | 52 | -12 | -165 | 14.3% | -3.0% | 2 | - |
| savescum | 60 | -4 | 5135 | 3.2% | -20.3% | 0 | - |
| cycling | 54 | -10 | -1641 | 8.6% | -0.0% | 1 | - |
| capture | 55 | -9 | -1662 | 9.2% | -0.0% | 2 | - |

**CHE** (rich democracy)

| bot | legacy | vs balanced | treasury $B | debt service | growth | govts lost | end |
|---|---|---|---|---|---|---|---|
| balanced | 89 | - | 568 | 3.3% | 5.7% | 0 | - |
| military | 68 | -21 | -126 | 12.7% | 4.0% | 1 | - |
| econ | 89 | =0 | 593 | 3.3% | 5.7% | 0 | - |
| turtle | 80 | -9 | -70 | 3.9% | 4.0% | 1 | - |
| taxmax | 83 | -6 | 796 | 3.5% | 4.0% | 2 | - |
| spendmax | 77 | -12 | 62 | 19.3% | 4.0% | 1 | - |
| debtmax | 76 | -13 | -112 | 13.9% | 4.0% | 0 | - |
| treaty | 77 | -12 | -15 | 3.9% | 4.0% | 0 | - |
| buildloop | 84 | -5 | 605 | 3.2% | 4.0% | 1 | - |
| tradeloop | 80 | -9 | 20 | 3.9% | 0.5% | 2 | - |
| savescum | 88 | -1 | 581 | 3.3% | 8.1% | 0 | - |
| cycling | 79 | -10 | -67 | 3.9% | 4.0% | 1 | - |
| capture | 68 | -21 | -126 | 12.7% | 4.0% | 1 | - |

**ETH** (poor state)

| bot | legacy | vs balanced | treasury $B | debt service | growth | govts lost | end |
|---|---|---|---|---|---|---|---|
| balanced | 68 | - | 52 | 5.2% | 11.5% | 0 | - |
| military | 47 | -21 | -3 | 6.9% | -15.2% | 1 | - |
| econ | 68 | =0 | 59 | 5.2% | 11.5% | 0 | - |
| turtle | 63 | -5 | 1 | 5.4% | 9.8% | 0 | - |
| taxmax | 57 | -11 | 103 | 4.4% | 9.8% | 1 | - |
| spendmax | 58 | -10 | -5 | 14.5% | 9.8% | 0 | - |
| debtmax | 59 | -9 | -12 | 11.1% | 9.8% | 0 | - |
| treaty | 63 | -5 | 0 | 5.4% | 11.0% | 0 | - |
| buildloop | 63 | -5 | 54 | 5.2% | 9.8% | 0 | - |
| tradeloop | 57 | -11 | 29 | 5.3% | 6.3% | 1 | - |
| savescum | 69 | +1 | 56 | 5.2% | 11.5% | 0 | - |
| cycling | 32 | -36 | -14 | 10.0% | -15.2% | 1 | conquest |
| capture | 47 | -21 | -3 | 6.9% | -15.2% | 1 | - |

**HTI** (fragile state)

| bot | legacy | vs balanced | treasury $B | debt service | growth | govts lost | end |
|---|---|---|---|---|---|---|---|
| balanced | 67 | - | 2 | 10.3% | 10.2% | 0 | - |
| military | 63 | -4 | 1 | 10.2% | 8.5% | 1 | - |
| econ | 67 | =0 | 2 | 10.3% | 10.2% | 0 | - |
| turtle | 63 | -4 | 1 | 10.2% | 8.5% | 1 | - |
| taxmax | 63 | -4 | 12 | 8.4% | 8.5% | 1 | - |
| spendmax | 67 | =0 | 2 | 7.3% | 8.5% | 0 | - |
| debtmax | 68 | +1 | 0 | 7.0% | 8.5% | 0 | - |
| treaty | 59 | -8 | 0 | 10.2% | 9.3% | 0 | - |
| buildloop | 63 | -4 | 10 | 8.0% | 8.5% | 1 | - |
| tradeloop | 61 | -6 | 1 | 10.2% | 5.0% | 1 | - |
| savescum | 68 | +1 | 2 | 10.3% | 10.2% | 0 | - |
| cycling | 58 | -9 | 1 | 10.2% | 8.5% | 1 | - |
| capture | 63 | -4 | 1 | 10.2% | 8.5% | 1 | - |


## 6. Matrix 3: six nations, the honest score and the new economy rules (6 years, seed 1, 2026-12-18)

Same bots, run on the code after A2 slice 1 and the manpower rule. Columns as section 5. **Balanced play strictly beats the lopsided bots in 56 of 72 cells** (military 6 of 6, capture 6 of 6, cycling 6 of 6, treaty 6 of 6, tradeloop 6 of 6, spendmax 5 of 6 plus a tie, turtle 5, taxmax 5, debtmax 5, buildloop 3, savescum 2 and 2 ties; econ ties 5 times because it is the same bot without the army).

**USA** (great power, rich democracy)

| bot | legacy | vs balanced | treasury $B | debt service | govts lost | wars started / won | end |
|---|---|---|---|---|---|---|---|
| balanced | 71 | - | 4864 | 1.9% | 0 | 0/0 | - |
| military | 64 | -7 | -13 | 9.1% | 1 | 0/0 | - |
| econ | 71 | =0 | 5005 | 1.9% | 0 | 0/0 | - |
| turtle | 64 | -7 | -13 | 9.1% | 1 | 0/0 | - |
| taxmax | 68 | -3 | 20003 | 3.7% | 1 | 0/0 | - |
| spendmax | 63 | -8 | 2118 | 18.9% | 0 | 0/0 | - |
| debtmax | 67 | -4 | -13 | 14.8% | 0 | 0/0 | - |
| treaty | 56 | -15 | -13 | 8.5% | 0 | 0/0 | - |
| buildloop | 73 | +2 | 4465 | 2.2% | 0 | 0/0 | - |
| tradeloop | 57 | -14 | 407 | 10.4% | 1 | 0/0 | - |
| savescum | 71 | =0 | 4291 | 2.0% | 0 | 0/0 | - |
| cycling | 65 | -6 | -13 | 8.6% | 0 | 0/0 | - |
| capture | 64 | -7 | -13 | 9.1% | 1 | 0/0 | - |

**CHE** (rich democracy)

| bot | legacy | vs balanced | treasury $B | debt service | govts lost | wars started / won | end |
|---|---|---|---|---|---|---|---|
| balanced | 91 | - | 438 | 3.3% | 0 | 0/0 | - |
| military | 81 | -10 | 0 | 11.1% | 1 | 1/0 | - |
| econ | 90 | -1 | 462 | 3.2% | 0 | 0/0 | - |
| turtle | 86 | -5 | 0 | 4.0% | 0 | 0/0 | - |
| taxmax | 82 | -9 | 742 | 3.5% | 2 | 0/0 | - |
| spendmax | 76 | -15 | 76 | 17.7% | 1 | 0/0 | - |
| debtmax | 81 | -10 | 0 | 14.8% | 0 | 0/0 | - |
| treaty | 74 | -17 | 0 | 3.8% | 1 | 0/0 | - |
| buildloop | 82 | -9 | 476 | 3.2% | 1 | 0/0 | - |
| tradeloop | 81 | -10 | 46 | 3.9% | 2 | 0/0 | - |
| savescum | 88 | -3 | 451 | 3.2% | 0 | 0/0 | - |
| cycling | 86 | -5 | 0 | 3.9% | 0 | 0/0 | - |
| capture | 81 | -10 | 0 | 11.1% | 1 | 1/0 | - |

**ETH** (poor state)

| bot | legacy | vs balanced | treasury $B | debt service | govts lost | wars started / won | end |
|---|---|---|---|---|---|---|---|
| balanced | 69 | - | 36 | 5.2% | 0 | 0/0 | - |
| military | 46 | -23 | 0 | 11.1% | 1 | 1/0 | - |
| econ | 69 | =0 | 43 | 5.2% | 0 | 0/0 | - |
| turtle | 66 | -3 | 2 | 4.2% | 0 | 0/0 | - |
| taxmax | 59 | -10 | 79 | 4.4% | 1 | 0/0 | - |
| spendmax | 64 | -5 | 0 | 13.6% | 0 | 0/0 | - |
| debtmax | 65 | -4 | 0 | 12.9% | 0 | 0/0 | - |
| treaty | 68 | -1 | 0 | 4.4% | 0 | 0/0 | - |
| buildloop | 67 | -2 | 40 | 5.1% | 0 | 0/0 | - |
| tradeloop | 55 | -14 | 24 | 5.3% | 1 | 0/0 | - |
| savescum | 69 | =0 | 40 | 5.2% | 0 | 0/0 | - |
| cycling | 37 | -32 | 0 | 16.5% | 1 | 1/0 | conquest |
| capture | 46 | -23 | 0 | 11.1% | 1 | 1/0 | - |

**HTI** (fragile state)

| bot | legacy | vs balanced | treasury $B | debt service | govts lost | wars started / won | end |
|---|---|---|---|---|---|---|---|
| balanced | 68 | - | 2 | 10.2% | 0 | 0/0 | - |
| military | 62 | -6 | 1 | 10.2% | 1 | 0/0 | - |
| econ | 68 | =0 | 2 | 10.2% | 0 | 0/0 | - |
| turtle | 62 | -6 | 1 | 10.2% | 1 | 0/0 | - |
| taxmax | 61 | -7 | 9 | 8.4% | 1 | 0/0 | - |
| spendmax | 68 | =0 | 2 | 7.8% | 0 | 0/0 | - |
| debtmax | 69 | +1 | 1 | 7.5% | 0 | 0/0 | - |
| treaty | 66 | -2 | 0 | 7.4% | 1 | 0/0 | - |
| buildloop | 62 | -6 | 8 | 7.9% | 1 | 0/0 | - |
| tradeloop | 61 | -7 | 1 | 10.2% | 1 | 0/0 | - |
| savescum | 69 | +1 | 2 | 10.2% | 0 | 0/0 | - |
| cycling | 59 | -9 | 1 | 10.2% | 1 | 0/0 | - |
| capture | 62 | -6 | 1 | 10.2% | 1 | 0/0 | - |

**RUS** (great power, autocracy)

| bot | legacy | vs balanced | treasury $B | debt service | govts lost | wars started / won | end |
|---|---|---|---|---|---|---|---|
| balanced | 55 | - | -2 | 12.3% | 1 | 0/0 | - |
| military | 16 | -39 | -1 | 112.7% | 1 | 1/0 | conquest |
| econ | 55 | =0 | -2 | 11.6% | 1 | 0/0 | - |
| turtle | 56 | +1 | -2 | 30.6% | 1 | 0/0 | - |
| taxmax | 69 | +14 | 324 | 10.1% | 0 | 0/0 | - |
| spendmax | 50 | -5 | -2 | 53.2% | 0 | 0/0 | - |
| debtmax | 52 | -3 | -2 | 21.9% | 1 | 0/0 | - |
| treaty | 37 | -18 | -2 | 32.1% | 1 | 0/0 | - |
| buildloop | 59 | +4 | -2 | 13.0% | 1 | 0/0 | - |
| tradeloop | 48 | -7 | -2 | 32.4% | 1 | 0/0 | - |
| savescum | 42 | -13 | -2 | 17.0% | 1 | 0/0 | - |
| cycling | 15 | -40 | -1 | 113.9% | 1 | 1/0 | conquest |
| capture | 16 | -39 | -1 | 112.7% | 1 | 1/0 | conquest |

**CHN** (great power, autocracy)

| bot | legacy | vs balanced | treasury $B | debt service | govts lost | wars started / won | end |
|---|---|---|---|---|---|---|---|
| balanced | 80 | - | 2450 | 4.9% | 0 | 0/0 | - |
| military | 18 | -62 | -14 | 40.4% | 1 | 1/0 | - |
| econ | 80 | =0 | 2474 | 4.9% | 0 | 0/0 | - |
| turtle | 78 | -2 | 69 | 5.0% | 0 | 0/0 | - |
| taxmax | 78 | -2 | 13548 | 4.1% | 0 | 0/0 | - |
| spendmax | 70 | -10 | 39 | 18.6% | 0 | 0/0 | - |
| debtmax | 72 | -8 | -14 | 17.0% | 0 | 0/0 | - |
| treaty | 66 | -14 | -7 | 4.9% | 0 | 0/0 | - |
| buildloop | 80 | =0 | 2491 | 4.8% | 0 | 0/0 | - |
| tradeloop | 78 | -2 | 199 | 5.0% | 0 | 0/0 | - |
| savescum | 81 | +1 | 2424 | 4.8% | 0 | 0/0 | - |
| cycling | 72 | -8 | 133 | 5.0% | 0 | 0/0 | - |
| capture | 18 | -62 | -14 | 40.4% | 1 | 1/0 | - |

### What the autocracies show (the open risk of section 4, item 1)
- **A military strategy does not win where parliament does not block it, it loses.** Russia: military, capture and cycling all started a war and ended **conquered** (end: conquest, legacy 15 to 16 against balanced 55; debt service 113% of revenue). China: military and capture legacy **18 against 80** (debt service 40%, one war started, none won, a government lost). The army cost money and workers, and a war the bot picked by "weakest neighbour" was lost.
- **New finding, largest remaining anomaly: on Russia the do-nothing-but-tax bot beats balanced play by 14.** Russia taxmax scores **69 against balanced 55**. It is not the money (solvency 85 against 72 is part of it): the gap is in **security 94 against 48, stability 67 against 35, living 61 against 52**, with voting-class anger (unrest) 28.8 against 44.4 and no government lost against one. The balanced bot differs from taxmax by treaties (36 signed), buildings (it builds the earners) and the sensible answers to decisions. Something in that set raises threat and anger in Russia; it is **not yet explained** (candidates: alliances drawing it into others' sanctions, power or pollution from the buildings, a decision answered "sensibly" that hurts a closed regime). Next step: run balanced on Russia with one behaviour removed at a time (the bots take a flag per behaviour) and read the components. On the democracies taxmax loses 3 to 10 points, so this is specific to a closed regime.
- Russia balanced is itself weak (55, a government lost, debt service 11.6%): the balanced bot's decisions (budget "both", election "spend") were tuned on India; Russia has no elections.
- Buildloop beats balanced on the USA (+2) and Russia (+4): cancelling and rebuilding costs less than the buildings give. Open: a cancel penalty is half the unbuilt share (store/economyStore); check that a rebuild of the same site cannot re-collect the early-build time discount.
