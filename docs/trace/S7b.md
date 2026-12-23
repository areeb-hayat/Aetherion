# Trace S7b: leased bases and moving to a base (war spec 14)
Numbers: `config/overseas.ts` (`BASES`, `BASES.lease`), `config/installations.ts` (`REBASE`); page `docs/DEALS_DICTIONARY.md`, "Bases on their land". Records: `store/overseas.ts`. Price and place: `store/leaseTerms.ts`. The turn: `store/leases.ts`. What every layer reads: `sim/leaseChannel.ts` (pure). The move order: `rebase` and `movesFor` in `store/unitStore.ts`. Checks: `scripts/check/leaseChecks.ts` (`leases:`).

1. A lease is one zone of a province, never the city; while it runs the host cannot build on it, station in it or earn from it (its output falls by the zone's part). The province stays the host's. covered.
2. What it holds follows its kind and size: brigades, aircraft or ships, in places; those on the way are counted in. Units are stationed there, not raised there. covered.
3. A garrison is a supply depot with a longer reach; an air base is a starting point for aircraft; a naval base is a port. covered: a brigade there stays supplied in a war elsewhere; aircraft and ships arrive. Blockades take the distance from any base we may use, so also a leased one: by code, not by a check of its own.
4. Setup cost, yearly rent and a term, through the deal desk: too little rent brings the rent they would sign for; closeness decides size and longest term. covered. Rent in goods or arms: the rest of the deal may hold any of them.
5. Renewal follows the old term; a warning four turns before the end; the ground goes back at the end. covered.
6. A host that has had enough gives notice and thinks again if mended; staying costs trust and regard, theirs and their allies', and is a reason for war. covered, their allies too.
7. Resentment and rival alarm grow with every unit there. covered.
8. War with the host ends it; so does a new owner of the land who does not care for us; a friendly one keeps it; ground we take ourselves is ours. covered.
9. Striking an enemy's base on neutral land is an attack on that country: noted on the day, felt next turn. covered with real strikes by aircraft and by missile.
10. No circle: leases are written once a turn, in the first phase; wars end them only then. covered by 8 and 9.
11. Move to a base: aircraft hop between our bases, ships sail, brigades march or are shipped; out of action on the way; every refusal says why. covered. A base gone meanwhile turns them back. covered.
12. When a base closes: ships put to sea, aircraft fly on, brigades are shipped home; in a war with the host brigades fight on. covered.
13. Exercises with the host at our base. covered.
14. Foreign bases on our land pay us rent and may be told to go. covered.
15. Same campaign twice, same end; saved and cleared. covered. Save rules version 12.
16. Plain words. covered: options, answers, refusals, notices, base names.
17. Screens: the Abroad tab, a row in the deal form, a list on the unit card, buttons on the notices. Proper ones: covered in S13 #18.
18. Other countries leasing, granting and refusing among themselves: closed since, S11. Reserves kept at a garrison: read as units held back there, which a garrison holds and keeps fully supplied ("leases: a garrison abroad"); it has no stockpile of its own. Tanker stops on the way: the spec leaves them for later.

Everything marked "closed since" was built in the slice it names, or in the final pass; its check stands in `ALL.md`.
