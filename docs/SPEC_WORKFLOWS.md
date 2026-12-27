# Spec: a clear way to every weapon

Written 2026-12-27, on the owner's words of that day:

> "make workflows for all the stuff. like what do i need to do for constructing each air plane? and same for missiles and navals and then implement those. also if lets say i do not have nay factories of my own, i should be able to see countries that can get me that stuff and i will negotiate with them. need workflows for nukes as well. all this stuff needs to be working well so its all challenging but not all impossible or too easy"

The rules for making things already stood (docs/SPEC_ARMS.md). What was missing: nobody told the player what they are. This spec adds the telling, the buying, and fills the holes the telling shows.

### The owner's four choices (2026-12-27)

| Question | Answer |
|---|---|
| Must a bomb be tested? | **The test is optional.** Warheads may be built in secret. The world learns only through its spies, and a test makes others fear us more. |
| A country with no uranium in its ground? | **It may buy it.** The stations use bought uranium every turn. Only close friends sell it, and if the supply stops, the work stops. |
| Who sells weapons? | **As today, but shown.** Friends sell older ones, close friends modern ones, allies the newest, seven designs are sold to nobody. |
| How long from nothing to a first own squadron? | **About 72 turns, as it is.** |

## 1. The way to a weapon

One page, **"How to get it"** (Recruit), lists every aircraft, ship, missile, vehicle, kit and the nuclear weapon, with one line each: *ready to recruit*, *on its way, 6 turns*, *3 steps left*, *only by buying*. A click opens its card at the right: the picture, what it is for, and its steps, each one **done**, **now**, **under way** (with turns) or **later**.

| Step | Done when | The button |
|---|---|---|
| Factory | one of the right kind stands (large enough for the ship) | pick a province and build it, or add a line |
| Know-how | our engineers know it, or we hold the right to build it | put a factory (or the laboratories) on it; or learn it from a country that knows |
| Goods | the depot holds what one unit takes | buy what is short |
| Make | enough stand finished for one unit | set a factory to it; missiles: order a number |
| Base | one of the right kind has room | build one |
| Recruit | it stands on the map | recruit it |

- Missiles have no crew: their last step is **something that fires them** (a battery, a silo, a ship).
- What no factory makes (rifle brigades, air defence, support ships) has the short way: know-how, base, money and goods, recruit.
- The card gives the turns and the money still to go, in all, for one unit.
- **Follow it**: up to three weapons can be followed. When a step is finished, a notice names the next one.
- A step that can never be done says so and points to buying: no coast, a design whose year has not come.

## 2. Buying it

Under the steps of every weapon: **who would sell it to us**.
- Those who will: price, turns to the first, **Order** at their price, or **Negotiate**: the deal desk opens on that country with the weapon already in the deal, so money can be swapped for goods, a treaty or a vote.
- Those who will not, nearest to a yes first, with the reason and **what would change their mind** (how close they are, how close they must be, and a button to their card).
- The same for the **know-how** and the **right to build it**.
- Used ships and aircraft for sale stay under Trade, Arms; the card says how many are there.

## 3. The nuclear weapon

The same card, its own steps:

| Step | What it takes |
|---|---|
| Uranium | our own ground (a mine brings it up), or bought from a close friend: 30 t to start a station, 15 t to begin the work, then 3 t a turn for each station while the fuel is made |
| Nuclear power station | one works, three are three times as fast |
| Weapon fuel | two years with one station |
| Warhead | one year with one station |
| Missile factory at work on it | half a year with one |
| Warheads | each takes money, goods and about ten turns of one factory |
| Something to carry it | a battery, silo, bomber, strike squadron or missile submarine |
| **Test it, or keep it secret** | our choice, for as long as we like |

**Kept secret.** The best spies need about a year to find a finished bomb, the others longer. Those who find it out think worse of us (half as much as after a test), put sanctions on us if they like us little already, and fear it by 40% less than a tested one. They do not cut their trade. Everyone else acts as if we had none: they are not frightened, and they may attack us.
**Tested, or used.** The whole world knows the same day: the full anger, the trade cut, the full fear.
The other countries test at once, as before. They still need uranium in their own ground to begin.

Under the steps the card lists who knows what by now. A country that has the weapon already sees only how many it holds and what carries them.

## 4. Neither impossible nor easy

Measured over every country, not guessed (scripts/check/pathChecks.ts):
1. Every design has a way for a country with money, a coast where it needs one, and time; or its card says why there is none.
2. A country of the middle, starting without the factory, needs months, not a click: never under ten turns for an aircraft.
3. The plain designs of each kind can be bought by a friendly middle country; the newest by close friends or allies only; seven designs are sold to nobody.
4. The poor buy or use what is old; the rich make.
5. The nuclear way takes years, is seen, and costs friends.

**Measured** with a player who only presses the buttons of the card (scripts/check/pathFair.ts):

| Country, weapon | Turns | Clicks |
|---|---|---|
| Pakistan, 18 multirole fighters (the factory stands) | 20 | 2 |
| Saudi Arabia, the same | 24 | 2 |
| Kenya, the same, from nothing but the know-how | 34 | 5 |
| Belgium, the same | 41 | 4 |
| Mongolia, the same (poor) | 70 | many: it buys its metal week by week |
| Kenya, a frigate, from no shipyard | 23 | 5 |
| Vietnam, Kenya, Belgium, missiles from no factory | 13 to 17 | 2 |
| Belgium, the bomb (a station stands, uranium from Canada) | 181 | 4 |
| Vietnam, the bomb (its own mine and its own station first) | 283 | 5 |
| Kenya, the bomb | not without a friend who sells uranium | |
| Estonia, Mongolia, the bomb | not within 330 turns: a station costs more than they have | |

**What the measuring found, and what was mended:**
- 60 of 87 navies had nowhere to build a shipyard. A harbour town takes it now, on any ground: 80 of 87 can, and the rest are told to found a second base or to buy.
- A country that had never used uranium or rare materials could not buy any: its depot had no room. Every depot has room now.
- A mine could not be dug where the works a country starts with stood on the deposit. They move aside now.
- A base counted as having room when every zone round it was taken, so the squadron could never be recruited. The next base is taken now.
