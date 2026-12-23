# Trace S7c: the deal desk (war spec 21, 24.1 D4)
Table: `config/dealsDictionary.ts` (D4), generated page `docs/DEALS_DICTIONARY.md`. Rules: `sim/deals.ts` (pure). Engine: `store/dealDesk.ts` (the answer, counters, signing, the turn, offers to us), `store/dealItems.ts` (one handler for each kind of thing), `store/dealCase.ts` (what a deal is weighed against), `store/loans.ts` (debts after they are signed), `store/dealState.ts` (what is saved). Standing goods deals still settle in `store/stockTrade.ts`. Checks: `scripts/check/dealsChecks.ts` (`deals:`).

1. Bundles both ways, once or every turn; one answer for the whole. covered.
2. Five steps of closeness from the lower of regard and trust, helped by fear, bloc and sworn ties; size grows with the step; a refusal names what is missing. covered.
3. Four parts of the answer, in words: value, closeness, leader, position (and the mood of the season). covered: hungry buyer, greedy leader, floor of 95 for every 100.
4. Yes, more, time to ask at home, no. covered. A counter is a deal already agreed to. covered: every counter of 240 mixed deals is signed when sent.
5. Asking costs nothing and changes nothing; only a mean offer that is sent insults a proud leader. covered.
6. Loans to us: priced by our market rate, war, standing, friendship and pledge; payments each turn; missed, new terms, broken, pledge taken, sanctions. covered.
7. Loans by us: paid back each turn, may stop; new terms, forgive or make them pay. covered. They cannot be farmed. covered.
8. A creditor asks favours; refusing costs. Engine done, covered only through the offers check.
9. Units: the maker needs the design, a base of the kind, its materials and no shortage; queue and turns shown before; older designs from the ranks; late in its own war; a promise on their use. covered. A plant is a base of the right kind until the A slices build plants.
10. Units sold carry their strength from one army to the other. covered.
11. Technology: bought, learned over turns, not passed on; licences to build a design; joint work of allies; theft. covered.
12. Treaties, bases, votes, sanctions on a third country as part of a price. covered (a base only through the plain-words and counter checks). A promise broken costs trust, name and regard. covered.
13. Offers to us through the same scales, at most one a turn. covered. The advisor suggests one. covered.
14. Same save, same answers; state saved and cleared for a new campaign. covered. Save rules version 11.
15. Plain words. covered: answers, reasons, counters, everything that can be put in a deal, offers, the country card.
16. Other countries dealing with each other through the desk: closed since, S11. Tariffs, export controls: closed since, S8. Leased bases: closed since, S7b (one more handler). Exercises that make a seller more willing: closed since, S9. The older arms market in the Army drawer keeps its own rules until A4. Shared plants: ordering from an ally's plant and joint research; a plant has one owner (`docs/DECISIONS_WHILE_AWAY.md`).
17. Ways round the desk, each closed and covered: the same thing on two lines, all the money today for goods some day, keeping what was paid ahead, borrowing to lend, borrowing and repaying at once.
18. Screens: a bare form under Trade, Deals; debts and orders above it; what may be asked on the country card. Proper ones: covered in S13 #19.

Everything marked "closed since" was built in the slice it names, or in the final pass; its check stands in `ALL.md`.
