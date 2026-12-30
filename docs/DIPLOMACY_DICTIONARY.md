# Diplomacy dictionary (generated: `node scripts/combat-dict.mjs`; the table is `config/diplomacyDictionary.ts`)

Every number diplomacy reads (D2). Time is turns (a week). Regard runs -100 to 100, trust, fear and standing 0 to 100. The checks `statecraft:` hold the table to the rules below and fail if this file has drifted.

## Rules this table obeys

1. **No single act moves regard more than 25.**
2. **Friendship cannot be bought.** Goodwill from friendly acts stops at 30; an act repeated within 12 turns counts for 50% of the last one. 5 years of every friendly act on a country that feels nothing for us never buys an alliance.
3. **A betrayal is remembered.** 3 years after a broken pact, trust is still at least 20 below where it was.
4. **Gifts fade fast, fear slowly.** A year later 50% of a gift's warmth is left, 85% of a change in trust, 92% of fear.
5. **A good reason is cheap.** The best reason for war costs at most 40% of what no reason costs, and every cost scales with the size of the war.

## What each act does

Money is a share of a year of state income. "Rest" is the turns before it can be done again.

| Act | Their regard | Our regard | Their trust | Their fear | Standing | Influence | Money | Rest |
|---|---|---|---|---|---|---|---|---|
| Improve relations | +6 | +2 | +1 |  |  | 3 |  | 8 |
| Send an envoy | +12 |  | +2 |  |  | 4 | 0% | 21 |
| Send a gift | +10 |  | +3 |  | +0.5 | 1 | 1% | 4 |
| Send crisis aid | +18 |  | +8 |  | +2 | 1 | 1.5% | 12 |
| Cultural exchange | +3 |  | +2 | -5 |  | 4 | 0% | 26 |
| Hold a summit | +14 | +8 | +8 |  | +1 | 6 | 0% | 26 |
| Hold an exercise together | +8 | +4 | +5 |  | +1 | 3 |  | 12 |
| Seen exercising with their rival | -2 |  |  | +4 |  | – |  | 12 |
| Offer asylum | -10 |  | -3 |  | +1.5 | 4 | 0% | 13 |
| Hand back those who fled | +12 |  | +5 |  |  | 3 |  | 13 |
| Share intelligence | +5 |  | +12 |  |  | 3 |  | 16 |
| Send prisoners home | +8 |  | +5 |  |  | – |  |  |
| Ask for help | -3 |  |  |  |  | 4 |  | 26 |
| Offer a trade agreement | +8 | +4 | +3 |  |  | 5 |  | 4 |
| Offer a non-aggression pact | +6 | +4 | +4 |  |  | 5 |  | 4 |
| Offer a defence pact | +8 | +6 | +6 |  |  | 10 |  | 4 |
| Propose an alliance | +12 | +8 | +8 |  |  | 15 |  | 4 |
| Ask for passage | +4 | +2 | +2 |  |  | 5 |  | 4 |
| Denounce them | -12 | -4 |  |  |  | 3 |  | 6 |
| Impose sanctions | -15 | -8 | -4 |  |  | 6 |  | 8 |
| Lift the sanctions | +8 |  | +2 |  |  | – |  | 4 |
| Stop all trade | -20 | -10 | -6 |  |  | 8 |  | 13 |
| Trade with them again | +10 |  | +2 |  |  | – |  | 4 |
| Stop arms sales | -8 | -3 | -2 |  |  | 6 |  | 8 |
| Allow arms sales | +4 |  | +1 |  |  | – |  | 4 |
| Close the border | -14 | -6 | -4 |  |  | 3 |  | 8 |
| Open the border | +6 |  | +2 |  |  | 3 |  | 4 |
| Close our sky | -6 | -2 | -2 |  |  | 3 |  | 4 |
| Open our sky | +3 |  | +1 |  |  | 3 |  | 4 |
| Stop their smugglers | -4 |  | -1 |  |  | 3 |  | 8 |
| Expel diplomats | -10 | -4 | -3 |  |  | 3 |  | 13 |
| Recognise their breakaways | -22 | -4 | -12 |  |  | 6 |  | 26 |
| Withdraw recognition | +14 |  | +4 |  |  | 3 |  | 26 |
| Break off relations | -18 | -10 | -6 |  |  | 8 |  | 8 |
| Restore relations | +12 | +6 | +3 |  |  | 4 | 0% | 8 |
| Show of force | -8 |  | -3 | +12 |  | 6 | 0% | 10 |
| Declare war | -25 | -20 |  | +8 |  | – |  |  |
| Attack without a warning | -25 | -20 | -25 | +12 |  | – |  |  |

Trust starts at 50, plus 0.2 for each point of old friendship or enmity, plus 0.25 of our name with everyone. Deeds alone can leave at most 40 fear.

## Treaties

| Treaty | Runs | Notice | Needs regard / trust | Torn up: trust / name / regard / standing | Obliges |
|---|---|---|---|---|---|
| Non-aggression pact | 100 turns | 10 turns | -8 / 25 | -35 / -16 / -15 / -6 | Neither side attacks the other while it runs. |
| Trade agreement | 200 turns | 8 turns | 18 / 30 | -12 / -4 / -8 / -2 | No duties either way, and steady supply. |
| Defence pact | 150 turns | 12 turns | 52 / 50 | -35 / -16 / -18 / -6 | If either is attacked, the other joins the war on its side. It does not cover wars either one starts. |
| Alliance | until ended | 20 turns | 62 / 55 | -40 / -20 / -22 / -8 | If either is attacked, the other joins the war. Armies may cross and supply through each other’s land. |
| Right of passage | 100 turns | 4 turns | 20 / 40 | -8 / -2 / -6 / -1 | Armies and aircraft of each may cross the other’s land and sky. |
| Vassalage | until ended | none | only after a won war or a very large gap | -30 / -8 / -20 / -5 | The weaker pays tribute, starts no wars, and joins the stronger’s side when it is attacked. |

Giving notice costs 4 regard and no trust. Another term is asked about 8 turns before the end, and is 15 points easier than a first signing. A vassal pays 1% of its output a year, holds back 10 regard, and breaks loose when its fear falls below 25.

## Reasons for war

| Reason | Family | How good |
|---|---|---|
| They attacked us | hostile acts | 100% |
| The Security Council authorised it | protection | 100% |
| They are attacking a country we are sworn to | protection | 90% |
| They refused our ultimatum | treaties and ultimatums | 80% |
| They broke a treaty with us | treaties and ultimatums | 80% |
| They hold land they took from us | border and sovereignty | 75% |
| They blockade our ports | hostile acts | 80% |
| They sank our ships | hostile acts | 70% |
| They will not leave a base on our land | border and sovereignty | 75% |
| They struck a base on our land | hostile acts | 80% |
| Their troops stand on our land | border and sovereignty | 70% |
| They are building nuclear weapons within reach of us | hostile acts | 55% |
| Their agents were caught at work here | hostile acts | 55% |
| They arm our enemy | hostile acts | 55% |
| A coalition formed to stop them | protection | 70% |
| They do not pay what they owe | treaties and ultimatums | 40% |
| They put down people of ours by force | protection | 50% |
| They cut off our trade and our money | hostile acts | 45% |
| They cut off what we cannot do without | hostile acts | 40% |
| They closed the border to us | border and sovereignty | 20% |
| An incident they caused | border and sovereignty | 35% |
| They tore themselves away from us | border and sovereignty | 50% |
| They shelter our enemy | treaties and ultimatums | 40% |
| A border dispute | border and sovereignty | 30% |
| An old claim to their land | border and sovereignty | 30% |
| Years of open hatred | hostile acts | 25% |
| No reason at all | no reason | 0% |

A war costs 10 standing with the best reason and 35 with none, times its size (the square root of their output over ours, 0.5 at least and 1 at most). Up to 9 stability is lost at home for 26 turns when there is no reason. The reason also moves who the world sides with by up to 20 points either way, and a reason of 60% or better is never called aggression at the Security Council. Going back to war within 104 turns of a settlement that bound nobody costs 8 prestige, 20 trust and 4 regard with everyone.

## Influence

What acts are paid with: at most 100 can be held, a campaign begins with 30, and it is never less than 1 a turn. Asking for something in private, an ultimatum or an end to a programme costs 3, a joint exercise 3, lobbying a vote 5.

| Source | Each | At most |
|---|---|---|
| Every country has | +2 | +2 |
| Our standing | +0.05 | +5 |
| Countries that like us | +0.5 | +5 |
| Allies | +1 | +4 |
| Treaties in force | +0.25 | +3 |
| Joint exercises | +1 | +2 |
| Landmarks and wonders | +0.25 | +2 |
| Institutes abroad and monuments | +1 | +6 |
| First among those who make it | +1 | +5 |
| A seat on the Security Council | +1 | +1 |
| Countries that sanction us | -0.5 | -4 |
| A war with no good reason | -2 | -2 |
| Missed payments on our debts | -1 | -1 |

## Ultimatums

A deadline of 2 to 12 turns; they answer after 1. Given in to: +4 standing, -10 regard, +8 fear, and they lose 6 of their name and 6 regard with everyone. Refused: we have 8 turns to act on it (reason: 80%), or the bluff costs 10 prestige, 14 of our name, 15 of their trust, 10 of their fear and 5 regard with everyone. One ultimatum to a country every 26 turns. Asked in private there is no threat: it works 12% less often and a refusal costs 6 regard.

## War score and the peace table

The score is the combat dictionary's (battles, ground, losses, sieges, blockades, strikes) plus 20 for holding everything a limited war was declared for. Ground weighs its city, 0.25 more with a coast, and up to 1 more for what it earns. Losing as many brigades as are left adds 12.5% exhaustion.

| Term | Price in points |
|---|---|
| A province the other side already holds | 4 times its weight, more for a large part of a small country |
| A province it does not hold | 9 times its weight |
| Reparations, full | 12 |
| A province kept free of troops | 6 |
| A smaller army | 10 |
| A new government | 40 |
| Vassalage | 60 |
| Prisoners | 3 |
| Accepting the border | 5 |

A side signs when what it gives, less 80% of what it gets, is no more than it has lost by: the other side's lead in score, plus 45 for being completely worn out, less half of what the other side is worn, plus 5 when somebody hosts. Within 18 points it answers with terms of its own. Nobody listens for 2 turns, and a refusal closes the table for 4. Land without troops and limits on arms last 200 turns; a limited army keeps 60% of its units.

## Friends, hosts and the world

Hosting other people's talks costs 6 Influence to offer, gains 6 if they sign and loses 3 if they do not. An ally sworn to us joins above 55 points and sends supplies above 25; being sworn is worth 30. Refusing a call we were sworn to costs 25 trust and 10 of our name.

Infamy: a war 6 times its size, up to 14 more with no reason, 1.5 a province taken (14 at most), 8 a broken pact, 40 a nuclear strike, 3 a bluff; 70% is left after a year. A coalition forms at 25 infamy when the world's opinion is below 47 of 100 and at least 3 countries both fear and dislike the aggressor; it lasts 78 turns.

Leaders bend an act by at most 30%, and a new one keeps 70% of what the last one felt.

## For the owner to rule on

Set by calibration, not by a spec line; change any of them in the table and the checks still hold the rules above.

- **How dear reparations are**: 12 points for 3% of a year's output over ten years.
- **How long limits on arms and troop-free land last**: 200 turns.
- **How long before a coalition forms**: 25 infamy is about one war with no reason against an equal, plus land taken.
- **What sanctions do to growth**: each tenth of the world's output refusing to trade takes 1.5% a year (config/economy GROWTH), set from Russia in 2022.
- **A country breaks up one province a turn at most**: the spec's words, read as one per country per turn.
