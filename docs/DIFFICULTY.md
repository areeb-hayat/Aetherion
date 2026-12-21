# Difficulty (generated: `node scripts/combat-dict.mjs`; the table is `config/difficulty.ts`)

Easy, Normal and Hard change only four knobs. Normal is the calibrated baseline (every multiplier 1). Reserves, income and the wealth of the world do not change with the level.

1. **AI aggression and skill**: how readily an AI nation goes to war, and how well it fights.
2. **Costs and prices**: what the player pays to build, raise and keep up, and to borrow. An AI nation always pays the calibrated price.
3. **Luck spread**: how wide a day's swing is. An upset stays one in a hundred.
4. **Warnings and help**: how much is shown before and after an order.

| Level | Aggression | AI skill | Costs | Loan interest | Luck spread | Help |
|---|---|---|---|---|---|---|
| Gentle | ×0.7 | ×0.9 | ×0.85 | ×0.8 | ×0.75 | odds, previews and the advisor |
| Standard | ×1 | ×1 | ×1 | ×1 | ×1 | the standard amount |
| Grim | ×1.3 | ×1.1 | ×1.2 | ×1.3 | ×1.25 | less shown before you act |
