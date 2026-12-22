/** Front-of-house tunables: save slots, difficulty, campaign horizon, settings defaults. */

export const SAVES = {
  /** Manual slots the player names/overwrites. */
  manualSlots: 6,
  /** Rolling autosaves kept (oldest is overwritten). */
  autosaveSlots: 3,
  /** Real-time seconds between rolling autosave snapshots while playing. */
  autosaveEverySec: 180,
  /** Every localStorage key with this prefix belongs to the campaign and is captured in a save. */
  campaignKeyPrefixes: ['aetherion.', 'aetherion-'] as const,
  /** …except these, which are the saves/settings themselves. */
  excludedKeyPrefixes: ['aetherion.slot', 'aetherion.settings'] as const,
  indexKey: 'aetherion.slots.v1',
  /** The WORLD DATA a save was made against. Province ids are positions in the
   *  map the ETL built, so a save from another map is meaningless: bump this
   *  whenever the ETL changes the province set (5 = Koblenz-type holes in the land fill rebaked; 2 = districts merged into
   *  ~17k land provinces, scripts/etl/merge-provinces.md). The ETL writes the
   *  same number into world.json's meta and `pnpm check` fails if they drift. */
  dataVersion: 5,
  /** The RULES a save was made under. Run 6 (docs/BUILD_PLAN.md) rebuilds war, economy and diplomacy and carries no old save across: each slice that changes
   *  what a save holds bumps this by one, and a save from another number says so and offers a new campaign. 1 = E2 (one build pace, slots by their price), 2 = E1 (AI treasuries), 3 = D1 and S1 (unit state, competence, war ledger), 4 = D6 (difficulty knobs, reserves no longer scale), 5 = S3 (battle phases, flanks, pursuit), 6 = S1-S3 completed (luck, competence and morale in battle, supply reach in zones, out-of-supply attrition, withdraw stance), 7 = S4 (sieges, battles saved in progress), 8 = S5 (shots at missiles this turn, who holds each sky), 9 = S6 (blockade orders, sea battles in progress), 10 = S7 (reasons for war by kind, treaty terms, ultimatums, trust and goodwill, coalitions), 11 = S7c (the deal desk: loans both ways, orders for units, licences, promises, offers as bundles), 12 = S7b (leased bases: zone, rent, term, notice to leave; units moving between bases), 13 = S8 (sanctions by sector, export bans, closed borders, promised duties, smugglers' routes, what each country's trade still carries), 14 = S9 (doctrine, generals' wins, joint exercises on record, the skill an exercise drills), 15 = S10 (battle reports with their story, turn accounts), 16 = A1 (steel, aluminium, electronics and explosives, and the works that make them), 17 = A2 (missiles by type, plants, silos that fire), 18 = A3 (aircraft made one by one and recruited out of what was made). */
  rulesVersion: 18,
  /** Live marker (outside the campaign keys: never saved, never cleared) of the
   *  data version the running campaign was started under. */
  liveDataKey: 'aetherion.settings.dataVersion',
  slotKeyPrefix: 'aetherion.slot.',
} as const;

export type Difficulty = 'easy' | 'normal' | 'hard';

/** What a level is called and says. What it changes is only the four knobs of config/difficulty (D6). */
export const DIFFICULTY: Record<Difficulty, { label: string; blurb: string }> = {
  easy: { label: 'Gentle', blurb: 'Calmer neighbours, cheaper works and arms, a narrower swing of luck, and odds and previews shown.' },
  normal: { label: 'Standard', blurb: 'The world as calibrated.' },
  hard: { label: 'Grim', blurb: 'Bolder neighbours that fight better, dearer works, arms and loans, a wider swing of luck, and less shown before you act.' },
};
export const DEFAULT_DIFFICULTY: Difficulty = 'normal';


export type Graphics = 'auto' | 'high' | 'low';
/** Map art (trees, rocks and ground texture on the close-up map). 'auto' follows the graphics tier. */
export type MapArt = 'auto' | 'full' | 'light' | 'off';

export const SETTINGS_DEFAULTS = {
  masterVolume: 0.8,
  musicVolume: 0.6,
  sfxVolume: 0.8,
  graphics: 'auto' as Graphics,
  mapArt: 'auto' as MapArt,
  showTutorial: true,
};
